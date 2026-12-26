# AGENTS.md — Cleaminal

Instructions for AI coding agents (Claude Code, OpenAI Codex and any other tool that reads
`AGENTS.md`). Humans: this is also a quick orientation.

## Ground rules

1. **Do not invent.** No made-up APIs, settings, versions, URLs, file paths or test results. If you
   are unsure, read the source, check the official documentation, or say you are unsure.
2. **Verify before you claim.** Never say something works or tests pass unless you ran the command
   and saw it succeed.
3. **No copyrighted or third-party material.** No Microsoft, Apple or other companies' logos, icons,
   fonts that are not freely licensed, screenshots or trademarks, and no code copied from other
   projects without a compatible, stated license.
4. **Smallest correct change.** Do not refactor, rename or reformat code the task does not need.
   Do not add dependencies unless required and justified.
5. **Ask when blocked.** If a request is ambiguous or touches something below, ask the maintainer.

## License

`LICENSE` is the custom "Cleaminal Open Source Code License": source code is reusable, UI and assets
are excluded, whole-project redistribution is restricted, and contributors may fork on GitHub to
submit pull requests. It is **not** MIT, Apache or GPL. Never add SPDX identifiers, a license field
or per-file headers, and never edit `LICENSE` unless the maintainer explicitly asks. Re-read it
before answering licensing questions.

## Do not do this

- Do not add telemetry, analytics, crash uploaders, ads or new network destinations.
- Do not log, store or transmit what users type or the output of their programs.
- Do not commit secrets, `.env` files, keys, certificates or build output.
- Do not publish releases, create tags or push to `main`, and do not rewrite git history or
  force-push, unless the maintainer explicitly says so.
- Do not claim the project builds or runs until a build system exists and you have run it.

## Project status

The repository is new and has no source code yet. When code lands, update this file with the
repository map, build and test commands, and coding conventions, written from the real files.
