# Cleaminal

Cleaminal is an open source terminal that is easy to use and has a better UI than the built-in
Windows terminal.

- **Easy to use:** sensible defaults and clear settings, so you can start working right away.
- **Better UI:** a clean, modern look that is pleasant for long sessions.
- **Respectful:** no telemetry and no ads. The only thing it looks up online by itself is whether there
  is a [newer version](#updates).

## Contributing

- Found a bug or have an idea? [Open an issue](../../issues/new/choose).
- Want to change something? Read [CONTRIBUTING.md](CONTRIBUTING.md) first.
- Found a security problem? Follow [SECURITY.md](SECURITY.md). Do not open a public issue.
- Using an AI coding tool? Make sure your AI reads [AGENTS.md](AGENTS.md).

## Building from source

Cleaminal builds on Windows. You need Node.js, Rust (stable, MSVC toolchain), the Visual Studio C++
build tools and the WebView2 runtime. Bun is installed by npm.

```
npm install
npm run tauri dev      # run while developing
npm run tauri build    # make the installer
```

## Shells

New tabs open PowerShell 7 if it is installed, otherwise Windows PowerShell. Change that with Default
shell in Settings. For one tab with another shell, use the arrow beside + or the command palette.

Every push also builds the installer on GitHub. Download it from the run's page under Actions, as
`Cleaminal_<version>_x64-setup.exe`. It is not signed, so Windows may warn before running it.

## Updates

Cleaminal asks GitHub for the latest release of this repository when it starts, and every six hours
while open. The request says nothing about you or your PC. When there is a newer version an Update
button appears at the top, and nothing shows otherwise. Pressing it downloads the new setup program,
closes Cleaminal, installs and opens it again. Settings are kept.

The setup program does the same check, so an older download still installs the latest version. Offline,
it installs the version it carries. A download is only run if it matches the SHA-256 checksum GitHub
lists for it. Releases are not code signed.

A release is published by pushing a tag that matches the version, such as `v0.2.0`. Before that,
raise the version in `src-tauri/tauri.conf.json`, `package.json` and the `Cargo.toml` files.

## Removing it

Uninstall Cleaminal from Windows Settings, under Apps. This turns replacement mode off and removes the
folder menu entry, and asks whether to delete your settings too.

## Replacement mode

Off unless you turn it on, in Settings or when the installer asks. While it is on, opening Windows
Terminal, Command Prompt or PowerShell from the Start menu, Win+R or Explorer opens Cleaminal
instead, with that shell and folder. The original window may show for a moment first.

A small helper, `cleaminal-startup.exe`, does this. It has no window, starts when you sign in and
sleeps until a terminal window appears. To do its job it reads the command line and folder of a
shell that has just been opened, and keeps neither.

When Cleaminal is already open, opening one of them adds a tab to that window, named after what you
opened, and brings the window to the front. Right click Cleaminal on the taskbar and pick Cleaminal
for a separate window.

Left alone: shells started by editors, scripts and other programs, shells given something to run,
and shells run as administrator. Hold Shift while opening one to get the original.

## nano

If nano is not on your PATH, the installer asks whether to install GNU nano with winget, which
downloads it from nano-editor.org. Cleaminal does not include it.

## Typing commands

All typing goes through the box at the bottom. It colours what you type, Up and Down bring back
earlier commands, and a faded suggestion from them can be accepted with the Right arrow. Tab
completes command names and paths, with a list to pick from when there are several. Passwords are
hidden. While a program that needs every key is running, such as nano or ssh, it takes over the
window.

Tabs are named after the folder they are in, and show a dot while something is running.

## Panes, tabs and shells

A tab can be split into panes side by side. Tabs can be renamed (double click one) and moved.
PowerShell 7, Windows PowerShell 5.1 and Command Prompt are listed, plus Git Bash and your default
WSL distribution when they are installed. The installer adds Open in Cleaminal to the right click
menu of folders (on Windows 11 it is under Show more options).

## Settings

Open them with Alt+S, Ctrl+comma or the word Settings at the top. You can choose dark or light,
a color tint (including your own hex color), the text size, the default shell, whether new tabs
start in the current folder, whether closing a busy tab asks first, and how the mouse copies and
pastes. They are saved in `%APPDATA%\Cleaminal\settings.json`. Nothing you type is saved.

Reopen last tabs is off until you turn it on. It saves tab names, shells and folders in `tabs.json`
beside the settings, and turning it off deletes that file.

## Keys

| Keys | Action |
| --- | --- |
| Alt+P | Command palette |
| Alt+S or Ctrl+comma | Settings |
| Ctrl+F | Find in the output (Enter older, Shift+Enter newer) |
| Ctrl+plus, Ctrl+minus, Ctrl+0 | Text size |
| Drag, or right click | Copy the selection, or paste |
| Alt+T | New tab |
| Alt+W | Close the pane, or the tab if it is not split |
| Alt+D | Split the pane |
| Alt+Left, Alt+Right | Move between panes |
| Alt+R | Rename the tab |
| Alt+Shift+Left, Alt+Shift+Right | Move the tab |
| Alt+1 to Alt+9 | Switch tab |
| Tab | Complete, then move through the choices (Shift+Tab goes back) |
| Right arrow or End | Accept the faded suggestion |
| Ctrl+L | Clear the screen |
| Ctrl+V | Paste |

## License

Cleaminal uses the **Cleaminal Open Source Code License** (see [LICENSE](LICENSE)): the source code
may be reused, while the UI, themes, icons, branding and other assets are excluded and no rights to
them are granted. Only the Owner and the named person in the license may fork or redistribute the
whole project, and contributors may fork on GitHub to submit pull requests. Read the file itself
for the exact terms; this summary is not the license.
