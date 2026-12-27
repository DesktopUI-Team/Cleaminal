// Wraps the installer from `tauri build` in the setup window, under the same name.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const { version } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const name = `Cleaminal_${version}_x64-setup.exe`;

const built = process.env.CARGO_TARGET_DIR;
const app = built ?? "src-tauri/target";
const payload = resolve(app, "release/bundle/nsis", name);

const target = built ? join(built, "setup") : "setup/target";
execFileSync("cargo", ["build", "--release", "--manifest-path", "setup/Cargo.toml"], {
    stdio: "inherit",
    env: { ...process.env, CARGO_TARGET_DIR: resolve(target), CLEAMINAL_PAYLOAD: payload },
});

const result = join(target, "release", name);
copyFileSync(join(target, "release/cleaminal-setup.exe"), result);
console.log(`Setup program: ${resolve(result)}`);
