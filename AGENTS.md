# Notes for coding agents

[CONTRIBUTING](CONTRIBUTING.md) is the source for setup, checks, and the package table. This page holds what is easy to get wrong.

- The packages under `packages/` build into one npm package, `flowact`. Write `flowact/...` in documentation and examples; `@flowact/...` names exist only inside this repository.
- The core packages use no framework. React, Vue, Svelte, and Angular belong in the wrapper packages, and a component has the same name and behavior in all four.
- No component calls the network, and local data is always enough. A server connects through a data provider.
- Names and fields of one service, such as Jira or Asana, stay in adapters and `fixtures/`.
- A change to the public API changes `api/`. Run `node tools/check-api.mjs --update` and read the difference.
- After a change, commit and run `pnpm check:changed`. For one page in one browser, run `FLOWACT_BROWSER=chromium node --test test/<file>.test.mjs` in `apps/demo`. Run several browser test files only through `node test/run.mjs`.
- Code from another project needs a `Source:` line and an entry in `NOTICE`, and its license has to be on the list in CONTRIBUTING.
- Documentation is in English, with no emoji and no em dash. `node tools/check-docs.mjs .` checks it.
- `skills/` is for apps that use the library, not for work on it. When an option or a component it names changes, change the skill too. `node --test tools/skills.test.mjs` finds the names that are gone.
- Pictures are made by scripts. Do not edit them by hand.
