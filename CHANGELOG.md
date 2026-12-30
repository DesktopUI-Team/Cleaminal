# Changelog

All notable changes to Cleaminal will be listed here. Only changes that really exist in the code
belong in this file.

## 0.1.1

- The replacement mode helper is now called `cleaminal-startup.exe`, so it is easier to tell what it is in startup lists and antivirus warnings.
- Updating waits until other Cleaminal windows are closed, and asks again if something started during the download.
- The setup program no longer installs over a newer version.
- A terminal handed to an open window opens its own window if that one does not answer, and only this user can receive it.
- Smaller fixes: tabs from replacement mode are not reopened, a question closes the shell list, and the ordinary installer's uninstall step leaves no files behind.

## 0.1.0

- An arrow beside + lists the shells, to open one new tab with any of them.
- In replacement mode, opening a terminal while Cleaminal is open adds a tab to it and brings it to the front.
- The pane header matches glassmorphism and color tints, and stays empty until a command runs.
- An Update button when a newer release is on GitHub, which downloads it, installs it and opens Cleaminal again.
- The setup program installs the latest release, or the version it carries when offline.
- An uninstaller in the same style as setup, with a choice to keep or delete settings.
- Pushing a version tag publishes a release.
- A header on each pane with a spinner while a command runs, then whether it worked and how long it took.
- A short animated welcome in a new shell, a blank line between commands and a coloured prompt mark.
- The shell prompt stays hidden until a command is typed.
- A setting to put the command box above the output.
- The title bar matches the app, glass included, and in replacement mode takes the name of what was opened.
- Glassmorphism, off by default: the window blurs what is behind it, in place of the color tint.
- Replacement mode: opening Terminal, Command Prompt or PowerShell can open Cleaminal instead.
- Installer artwork, and a question about replacement mode at the end of setup.
- A setup window of its own that asks for a theme first and can show glassmorphism.
- GitHub builds the installer on every push.
- The cursor no longer blinks, which cut the CPU used while idle by more than nine tenths.
- Basic terminal for Windows: a window with tabs for PowerShell, Windows PowerShell and Command Prompt.
- Command box at the bottom of each tab, with colours, completion and its own history.
- Status line showing the current directory, in place of the path in the shell prompt.
- The installer offers to install nano if it is missing.
- The shell follows the window size, so editors such as nano fit the screen.
- Command palette (Alt+P) with tab, screen and appearance commands, in dark and light.
- Suggestions from earlier commands, a list of Tab choices, and the time a slow command took.
- Tabs named after their folder, with close buttons and a sliding marker.
- Soft transitions for the palette, menus, tabs and the switch between dark and light.
- Settings screen with color tint, text size, default shell and mouse choices, saved between launches.
- Find in output (Ctrl+F), new tabs in the current folder, copy on select and right click paste.
- A warning before closing a tab or the window while something is running.
- Split panes, renaming and moving tabs, and reopening the last tabs (off by default).
- Git Bash and WSL tabs, and Open in Cleaminal in the menu of a folder.
- PIN, token and code prompts are hidden like passwords.
- Project set up: license, contributing guide, code of conduct, security policy and GitHub templates.
