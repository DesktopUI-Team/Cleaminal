// Replacement mode belongs to the small helper next to Cleaminal, which keeps
// the choice in the list of programs Windows starts at sign in.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

const helper = join(dirname(process.execPath), "cleaminal-startup.exe");

const run = (option: string) =>
    Bun.spawnSync([helper, option], { stdin: "ignore", stdout: "ignore", stderr: "ignore", windowsHide: true });

export const replacement = {
    available: existsSync(helper),
    isOn: () => existsSync(helper) && run("--status").success,
    set(on: boolean) {
        if (existsSync(helper)) {
            run(on ? "--on" : "--off");
        }
    },
};
