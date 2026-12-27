// Looks on GitHub for a newer release and fetches its setup program. The request
// carries nothing about this PC or what is done in it.
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { version as installed } from "../src-tauri/tauri.conf.json";

const latest = "https://api.github.com/repos/DesktopUI-Team/Cleaminal/releases/latest";
const downloads = "https://github.com/DesktopUI-Team/Cleaminal/releases/download/";
const headers = { "User-Agent": "Cleaminal" };
const folderPrefix = "cleaminal-update-";

export interface Update {
    version: string;
    url: string;
    sha256: string;
    size: number;
}

export function isNewer(found: string, current: string) {
    const parts = (text: string) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(text)?.slice(1).map(Number);
    const [a, b] = [parts(found), parts(current)];
    if (!a || !b) {
        return false;
    }
    const at = a.findIndex((part, i) => part !== b[i]);
    return at >= 0 && a[at]! > b[at]!;
}

// Takes a release from GitHub's API. Only a newer one with a setup program from
// this repository, and a checksum for it, counts.
export function parseRelease(release: any, current: string = installed): Update | undefined {
    const tag = String(release?.tag_name ?? "");
    if (!isNewer(tag, current) || !Array.isArray(release.assets)) {
        return;
    }
    for (const asset of release.assets) {
        const url = String(asset?.browser_download_url ?? "");
        const sha256 = /^sha256:([0-9a-f]{64})$/.exec(String(asset?.digest ?? ""))?.[1];
        if (/^Cleaminal_[\d.]+_x64-setup\.exe$/.test(asset?.name) && url.startsWith(downloads) && sha256) {
            return { version: tag.replace(/^v/, ""), url, sha256, size: Number(asset.size) || 0 };
        }
    }
}

// Quiet on purpose: offline, or with nothing released, there is nothing to say.
export async function findUpdate(): Promise<Update | undefined> {
    try {
        const response = await fetch(latest, { headers, signal: AbortSignal.timeout(10_000) });
        return response.ok ? parseRelease(await response.json()) : undefined;
    } catch {
        return undefined;
    }
}

// Saves the setup program in a folder of its own and returns where it is.
export async function download(update: Update, progress: (percent: number) => void) {
    const response = await fetch(update.url, { headers });
    if (!response.ok || !response.body) {
        throw new Error(`download failed with status ${response.status}`);
    }
    const folder = mkdtempSync(join(tmpdir(), folderPrefix));
    const path = join(folder, "Cleaminal-setup.exe");
    const file = Bun.file(path).writer();
    const hash = new Bun.CryptoHasher("sha256");
    let received = 0;
    for await (const chunk of response.body) {
        hash.update(chunk);
        file.write(chunk);
        received += chunk.length;
        if (update.size) {
            progress(Math.min(100, Math.floor((received / update.size) * 100)));
        }
    }
    await file.end();
    if (hash.digest("hex") !== update.sha256) {
        rmSync(folder, { recursive: true, force: true });
        throw new Error("the download does not match its checksum");
    }
    return path;
}

// Reads the list tasklist prints in CSV form.
export const countWindows = (list: string) => list.split("\n").filter((line) => /^"cleaminal\.exe"/i.test(line)).length;

// An update can only go ahead once every window is closed, and only this one
// closes itself.
export function otherWindows() {
    const list = Bun.spawnSync(["tasklist.exe", "/FI", "IMAGENAME eq cleaminal.exe", "/NH", "/FO", "CSV"], {
        windowsHide: true,
    });
    return countWindows(list.stdout.toString()) > 1;
}

// The setup program waits for Cleaminal to close, so it has to outlive it.
export function startSetup(path: string) {
    return new Promise<void>((done, failed) => {
        const setup = spawn(path, ["--update"], { detached: true, stdio: "ignore" });
        setup.once("error", failed);
        setup.once("spawn", () => {
            setup.unref();
            done();
        });
    });
}

// Removes what earlier updates left behind. A recent folder may still be in use.
export function tidy() {
    try {
        for (const name of readdirSync(tmpdir())) {
            const folder = join(tmpdir(), name);
            if (name.startsWith(folderPrefix) && Date.now() - statSync(folder).mtimeMs > 86_400_000) {
                rmSync(folder, { recursive: true, force: true });
            }
        }
    } catch {
        // They are in the temporary folder, which Windows can clear too.
    }
}
