# Security Policy

We take the security of Cleaminal and of the people who run it seriously. This policy explains
which versions get fixes, how to report a vulnerability privately, what we consider in scope,
and what you can expect from us.

## Supported versions

Only the **latest stable release** and the current `main` branch receive security fixes.
Older versions are not patched; please update first and check whether the problem still exists.

## How to report a vulnerability

**Do not open a public issue, pull request or discussion for a security problem, and do not post
details in a public chat.** Public reports let attackers see the problem before it is fixed.

Use GitHub's private vulnerability reporting:

1. Open this repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Fill in the form and submit it. Only the maintainers can see it.

(Maintainers: enable this under Settings, Code security, Private vulnerability reporting.)

Not a security problem, such as a normal bug or a feature idea?
[Create an issue](../../issues/new/choose) instead.

### What to include

- A clear description of the problem and why you think it is a security issue.
- The Cleaminal version or commit, and your operating system and version.
- Step-by-step instructions to reproduce it, or a proof of concept (a sample file or text that
  triggers it is ideal).
- The impact: what an attacker could do, and what they would need first.
- Whether you have shared the details with anyone else.

Please do not include real passwords, tokens or personal files in a report.

## What is in scope

A terminal handles untrusted text all the time, so examples of issues we want to hear about include:

- **Output and escape sequences:** program output or a file shown in the terminal that can run
  commands, change the title or window in a misleading way, read the clipboard or screen, or
  inject input.
- **Paste and clipboard handling:** pasted text that is run without the user's chance to review it,
  or clipboard access by program output without the user's consent.
- **Links and file paths:** clickable links or paths that open or run something unexpected.
- **Configuration and profiles:** settings, themes or profile files that can run code, or that
  can be changed by another user or program to run code.
- **Privilege problems:** any way to use Cleaminal to gain higher privileges than the user has.
- **Credential or data exposure:** Cleaminal should not record, store or send typed input,
  command output, environment variables or history anywhere the user did not choose.
- **Download and update integrity:** anything that lets a tampered build, update or installer be
  fetched or run without proper verification.
- **Memory safety or code-execution bugs** in the app or its dependencies, if exploitable.

## What is out of scope

- Problems that need an already-compromised machine, with no extra gain from Cleaminal.
- A user deliberately running a harmful command themselves. A terminal runs what it is told to.
- Bugs without a security impact (crashes, rendering glitches, compatibility). Use a normal issue.
- Findings from automated scanners with no demonstrated impact.
- Social engineering, phishing, or physical attacks.
- Vulnerabilities in third-party code, shells or the operating system; report those to their own
  maintainers. If Cleaminal uses a vulnerable dependency in an exploitable way, that is in scope.

## What you can expect from us

These are goals, not guarantees, because Cleaminal is maintained by a small team:

- **Acknowledgement** of your report within about 7 days.
- **An initial assessment** (confirmed, needs more information, or not a vulnerability) within
  about 14 days.
- **Regular updates** while we work on a fix, and a fix or mitigation as soon as we reasonably can,
  prioritised by severity.
- **Coordinated disclosure:** we will agree a disclosure date with you. We ask you to keep the
  details private until a fixed release is available, and we aim to publish within about 90 days
  of your report at the latest.
- **Credit** in the release notes or advisory if you want it, or anonymity if you prefer.

## Good-faith research

If you act in good faith, follow this policy, and avoid privacy violations, data destruction and
service disruption, we will not take action against you for your research. Test only on machines
and accounts you own. This is not a legal waiver, and it does not apply to third parties.

## Fixes and advisories

Confirmed vulnerabilities are fixed in a normal release, and may be published as a GitHub
security advisory. We do not announce fixes before a release is available.
