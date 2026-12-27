// Builds the setup window. By default it wraps the installer from `tauri build`,
// under the same name. With "uninstaller" it is built empty, to ship with the app.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const uninstaller = process.argv[2] === "uninstaller";
const { version } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const name = `Cleaminal_${version}_x64-setup.exe`;

const built = process.env.CARGO_TARGET_DIR;
const app = built ?? "src-tauri/target";
const payload = resolve(app, "release/bundle/nsis", name);
const target = built ? join(built, "setup") : "setup/target";

const env = { ...process.env, CARGO_TARGET_DIR: resolve(target) };
delete env.CLEAMINAL_PAYLOAD;
if (!uninstaller) {
    env.CLEAMINAL_PAYLOAD = payload;
}
execFileSync("cargo", ["build", "--release", "--manifest-path", "setup/Cargo.toml"], { stdio: "inherit", env });

const result = uninstaller
    ? "src-tauri/binaries/cleaminal-uninstall-x86_64-pc-windows-msvc.exe"
    : join(target, "release", name);
mkdirSync(dirname(result), { recursive: true });
copyFileSync(join(target, "release/cleaminal-setup.exe"), result);
console.log(`${uninstaller ? "Uninstaller" : "Setup program"}: ${resolve(result)}`);
