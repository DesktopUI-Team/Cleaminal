// Builds the replacement mode helper and puts it where `tauri build` looks for it.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

execFileSync("cargo", ["build", "--release", "--manifest-path", "watch/Cargo.toml"], { stdio: "inherit" });

const target = process.env.CARGO_TARGET_DIR ?? "watch/target";
const result = "src-tauri/binaries/cleaminal-startup-x86_64-pc-windows-msvc.exe";
mkdirSync(dirname(result), { recursive: true });
copyFileSync(join(target, "release/cleaminal-startup.exe"), result);
