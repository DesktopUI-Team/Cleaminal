import { expect, test } from "bun:test";

import { asksForSecret, opensFullScreen } from "@/programs";

test("recognises editors however they are written", () => {
    for (const line of ["nano", "> nano notes.txt", "  vim.exe a", "& 'C:/Program Files/x/nano.exe' f", "more file", "> C:\\tools\\nano.exe a"]) {
        expect(opensFullScreen(line)).toBe(true);
    }
});

test("leaves other commands in the box", () => {
    for (const line of ["", ">", "echo nano", "nanoserver", "dir | more", "cd vim"]) {
        expect(opensFullScreen(line)).toBe(false);
    }
});

test("hides what is typed at password, PIN and token prompts", () => {
    for (const line of ["Password:", "Enter PIN: ", "Access token:", "API key: ", "Verification code:", "[sudo] password for sam:"]) {
        expect(asksForSecret(line)).toBe(true);
    }
    for (const line of ["Name:", "Spinning up: ", "Tokens used: 40", "> "]) {
        expect(asksForSecret(line)).toBe(false);
    }
});
