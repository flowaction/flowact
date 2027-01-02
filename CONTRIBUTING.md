# Contributing to flowact

## Ways to help

- **Ask or answer** in [Discussions](https://github.com/flowaction/flowact/discussions). A question that comes up twice is a gap in the documentation, so a pull request that fills it is welcome.
- **Report a bug** with the [bug form](https://github.com/flowaction/flowact/issues/new/choose). The smallest records and options that show it help most.
- **Try it with a screen reader, a keyboard, or a right-to-left page**, and say where it stops working.
- **Pick an issue** labeled [good first issue](https://github.com/flowaction/flowact/labels/good%20first%20issue) or [help wanted](https://github.com/flowaction/flowact/labels/help%20wanted). Leave a comment first, so two people do not do the same work.

## Your first pull request

1. Fork the repository, clone your fork, and follow [Setup](#setup).
2. Make a branch from `main`, such as `fix/date-picker-focus`.
3. Change one thing, and add or change a test that fails without it.
4. Commit, then run `pnpm check:changed`.
5. Open the pull request and say what a user of the component sees. A draft is fine when you want an early opinion.

A typo or a small fix needs no issue. For a new component, a new option, or a change to the public API, start in [Ideas](https://github.com/flowaction/flowact/discussions/categories/ideas), so the shape is agreed before you write it.

## How changes are decided

The maintainers of [myflowaction](https://github.com/flowaction) review and merge. They decide in the open, in the issue, discussion, or pull request, and give the reason when the answer is no. Two questions settle most requests:

- Does a screen of a business app need it?
- Can someone use it without knowing one particular business or service?

No reply time is promised. If a week passes in silence, a comment to ask again is welcome. People who keep sending good changes and reviews are asked to join as maintainers.

## Setup

You need Node.js 26 (CI uses 26.13.0) and pnpm 12.30.1 (the version in `package.json` `packageManager`; `corepack enable` installs it).

```sh
pnpm install --frozen-lockfile
(cd tools && npm ci)
(cd tools && npx -y node@24 node_modules/playwright-core/cli.js install firefox webkit)
```

The browser install runs on Node 24 because the installer of the pinned `playwright-core` hangs after the download on Node 26.

The browser tests run in Chrome, Firefox, and WebKit. Chrome is the installed Google Chrome stable, read from `CHROME_PATH`, or from the default macOS install path when it is unset; the tests expect current Chrome stable, and the older Chromium build that Playwright pins writes some dates differently. Firefox and WebKit are the Playwright builds installed above. On Linux, add `--with-deps` to the install command to install the browsers' system libraries.

## Checks

`pnpm check` runs every gate: the tool tests, type checks, unit tests, browser tests in the three browsers, the docs check, the dependency check, and the demo build checks. You do not need to run all of it for a pull request. Commit your change, then run `pnpm check:changed`: it type checks and unit tests the packages that differ from `origin/main` and the packages that depend on them. If the change affects a page, also run the browser test files that open it, for example `FLOWACT_BROWSERS=chromium node test/run.mjs test/grid.test.mjs` in `apps/demo`, and list what you ran in the pull request. Maintainers run `pnpm check` at the end of each milestone and before a release. `pnpm check:fast` runs the gates that need no browser. CI has two workflows. For pull requests to `main`, `.github/workflows/ci.yml` runs `pnpm check:fast` on Ubuntu and the tests of the two sites in Chrome on macOS. `.github/workflows/browser.yml` runs the browser suite on macOS in the America/Chicago time zone, where the browser tests are verified, and splits the work to fit the runner time: one job runs `pnpm check` with the demo browser tests in Chrome only, and the demo browser tests in Firefox and in WebKit run in shards of their own.

- `FLOWACT_TIMING=report` turns timing assertions (first-render budgets, frame times, long tasks) into log lines that start with `timing report:`, and every other assertion still fails. CI sets it because shared runners give timings that say nothing about the code. Run without it on your own machine when a change can affect speed.
- `FLOWACT_BROWSERS=chromium` limits the browser tests to the browsers listed.
- `FLOWACT_REACT=18.3.1` runs the browser tests of the React pages and `pnpm check:one` on that version of React instead of the pinned one. It is fetched from npm once. For example, `FLOWACT_REACT=18.3.1 FLOWACT_BROWSERS=chromium node test/run.mjs test/wrapper-contract.test.mjs` in `apps/demo`.
- `FLOWACT_SKIP_BROWSER=1` skips the browser tests. Use it only on a machine that cannot run a browser; a pass without browsers is not a full pass.

## Repository layout

The library installs as one package, `flowact`. This repository keeps its parts apart so a check can hold the direction of their dependencies (`tools/check-deps.mjs`). `pnpm one:pack` builds them into one tarball in `pkgs/`, and `pnpm check:one` installs that tarball in a new app of each framework.

| Package | Role |
|---|---|
| [`data`](packages/data/README.md) | record store, transactions, undo, rows, periods, pivot, server data |
| [`time`](packages/time/README.md) | reads dates and times as one value and writes them back in their own format |
| [`recurrence`](packages/recurrence/README.md) | recurrence rules and their dates |
| [`scheduling`](packages/scheduling/README.md) | working calendars, dependencies, constraints, critical path, leveling |
| [`timeline`](packages/timeline/README.md) | the time axis the Gantt and the Scheduler share |
| [`virtual`](packages/virtual/README.md) | which rows and columns to draw, and keyboard movement between them |
| [`dom`](packages/dom/README.md) | virtual list, PNG, and print |
| [`export`](packages/export/README.md) | CSV and XLSX, pages, SVG, PDF, fonts |
| [`grid`](packages/grid/README.md), [`gantt`](packages/gantt/README.md), [`scheduler`](packages/scheduler/README.md), [`kanban`](packages/kanban/README.md), [`timeline-view`](packages/timeline-view/README.md), [`chart`](packages/chart/README.md), [`graph`](packages/graph/README.md), [`time-editor`](packages/time-editor/README.md) | the views |
| [`first-view`](packages/first-view/README.md) | the rows of the views as a table in a page a server sends |
| [`theme`](packages/theme/README.md), [`ui-css`](packages/ui-css/README.md) | presets and tokens, and the CSS of buttons, fields, menus, and calendars |
| [`locales`](packages/locales/README.md) | language packs: every text of the views and the basic UI in one language |
| [`mspdi`](packages/mspdi/README.md), [`icalendar`](packages/icalendar/README.md) | Microsoft Project XML and iCalendar files |
| [`react`](packages/react/README.md), [`vue`](packages/vue/README.md), [`svelte`](packages/svelte/README.md), [`angular`](packages/angular/README.md) | the views as components of a framework |
| [`ui`](packages/ui/README.md) and `ui-react`, `ui-vue`, `ui-svelte`, `ui-angular` | the basic UI: buttons, forms, dates, dialogs, menus, navigation, layout, and chat |

`apps/demo` holds one page per component. `pnpm --filter @flowact/demo exec vite` serves it.

`examples` holds a starter for each framework. They install the published package, so they are not part of the workspace; `pnpm check:one` builds and uses them with the packed one. `tools/mcp` holds the server that `npx flowact mcp` runs and what writes its documentation from the READMEs and `api/`.

`skills` holds the agent skills. The same folder is the Claude Code plugin that `.claude-plugin/marketplace.json` lists, so the skills exist once. `node --test tools/skills.test.mjs` compiles their code and looks up every name in them. `server.json` describes the server for the MCP Registry.

Out of scope: cell formulas, maps, animation effects, and anything that needs a server or belongs to one project management service. Those stay in the app.

## Pictures

The pictures in the documents are shot from the demo by a script, never by hand. Retake those your change alters, and look at them.

```sh
node tools/readme-showcase.mjs        # the root README and the social preview
node tools/component-screenshots.mjs  # docs/gallery.md
node tools/readme-screenshots.mjs     # editors, output, and right-to-left pages in docs/gallery.md
node tools/theme-screenshots.mjs      # docs/presets.md; needs a demo build
node tools/shot-diff.mjs              # compares demo pages with a build of origin/main
```

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `<type>(<scope>): <subject>`, with a type such as `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `chore`, `build`, or `ci`, an imperative subject in lowercase, and no trailing period. Keep each commit to one logical change.

## Code from other projects

Code and data from another project may come in under these licenses: MIT, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD, Apache-2.0, Unicode-3.0, CC0-1.0, and the public domain. Copyleft code (GPL, LGPL, AGPL, MPL, EPL), code with no license, and code under commercial or source-available terms may not, in tests and fixtures too.

1. Put one line at the head of the file that holds it, or next to the part that was copied:

   ```ts
   // Source: <name>@<version> <path of the file> (<license>)
   ```

2. Add the project, its copyright line, and its license to [NOTICE](NOTICE) in the same pull request.

A new package dependency must have a license listed in `tools/license-allowlist.txt`; `node tools/check-deps.mjs . --release` fails otherwise. Code you wrote yourself after seeing how something behaves needs no line.

## License of contributions

flowact is licensed under the [Apache License 2.0](LICENSE). By submitting a contribution you agree that it is licensed under the same license, as section 5 of the license states. There is no contributor license agreement.

## Releasing

A release is one package, `flowact`, in one tarball. Every package under `packages/` stays private and shares one version.

To release, run `node tools/set-version.mjs <version>`, take what ships out of `docs/roadmap.md`, and merge to `main`. Then publish from a clean `main`:

```sh
pnpm check
node tools/check-deps.mjs . --release
pnpm release:rehearse
pnpm one:pack
npm publish ./pkgs/flowact-<version>.tgz --access public
```

When npm lists the version, tag the commit it was built from and push the tag: `git tag v<version> && git push origin v<version>`. A tag cannot be moved or deleted, and it publishes nothing. Then set the new version of `flowact` in `examples/*/package.json`.

The MCP Registry reads `server.json` and compares its name with `mcpName` of the package on npm, so it comes after npm: `mcp-publisher publish` in the root of the repository. `io.github.flowaction/` belongs to the organization. An owner signs in with `mcp-publisher login github --token <token>`, where the token may read the members of the organization, because the sign-in without a token gives a personal name only.

GitHub Actions can publish instead (`.github/workflows/release.yml`). One-time setup:

1. Make the repository public. npm writes no provenance statement for a private one.
2. Create the environment `npm-publish` (Settings, Environments) and add the maintainers who approve releases as required reviewers.
3. In the package settings on npmjs.com, add a trusted publisher: organization `flowaction`, repository `flowact`, workflow `release.yml`, environment `npm-publish`, and allow `npm publish`. The first release this way has to follow within two days, or the entry expires.

Then push the tag first and start the workflow on it: `gh workflow run release.yml --ref v<version>`. The run fails if the tag is not the version of the package.
