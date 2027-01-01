# Security policy

## Reporting a vulnerability

Report vulnerabilities through GitHub private vulnerability reporting: open the repository's Security tab and choose "Report a vulnerability". Do not open a public issue or pull request for a vulnerability. There is no separate security email address. You get a first answer within 5 business days.

When a vulnerability is fixed, a GitHub security advisory is published on the same day as the release that fixes it. It names the affected versions and the version to move to.

## Supported versions

While flowact is at 0.x, only the latest published minor version receives security fixes.

From 1.0.0 on, the latest major version receives them, and the major version before it does too for 12 months from the day the new one is published.

## What the packages do not do

- No telemetry. The packages collect and send nothing.
- No license key and no seat check.
- No runtime external requests. The packages load no script, style, font, or data from the network. `pnpm check` scans the built demo for external URLs and opens every demo page with non-local requests blocked (`tools/check-external-urls.mjs`), and repeats both checks in consumer apps installed from the packed tarballs (`tools/check-pack.mjs`).
- No install scripts. No package declares `preinstall`, `install`, or `postinstall`.

A change that breaks one of these statements is a breaking change and is treated as a security issue.
