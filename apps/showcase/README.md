# Showcase site

The site that shows flowact at work: a plan to drag, whole screens, the basic components, and a maker of looks at `/create`. The documentation is another site, `apps/site`.

- `pnpm --filter @flowact/showcase dev` starts it, and `build` makes it. It reads the packages as TypeScript, so no package build comes first.
- `pnpm --filter @flowact/showcase test` builds it and opens it in Chrome.
- `node apps/showcase/tools/thumbs.mjs <address>` takes the small pictures in `public/thumbs` from a running site. Name a block or a component to take only that one. Restart the site afterwards: it reads the list of files when it starts.
- The example screens and the component groups are the ones of `apps/demo`. A fix there shows here.
- `node apps/showcase/tools/blocks/write.mjs` writes the blocks for Vue, Svelte, and Angular from the React ones, into `apps/demo/src/blocks`. Run it after a change to a block. `pnpm check:fast` says when a file is out of date, and `apps/demo/test/blocks.test.mjs` uses each block beside its React one.
- Every page is static, and no page asks another host for anything.

To host it on Vercel, import the repository, set the root directory to `apps/showcase`, and leave the rest as Vercel finds it. The build reads files above that directory, so keep "Include source files outside of the Root Directory" on. Node.js 24 or newer.
