// Runs after tsc in `pnpm build`: copies src/*.svelte to dist with relative `.ts` imports rewritten to `.js`,
// then fails if any dist file still imports a relative `.ts` path.
import { globSync, readFileSync, writeFileSync } from 'node:fs';

const TS_IMPORT = /(['"]\.\.?\/[^'"\n]*)\.ts(?=['"])/g;
for (const f of globSync('src/*.svelte')) writeFileSync(f.replace('src/', 'dist/'), readFileSync(f, 'utf8').replace(TS_IMPORT, '$1.js'));

const left = globSync('dist/*.{svelte,js}').filter((f) => readFileSync(f, 'utf8').match(TS_IMPORT));
if (left.length) {
  console.error(`dist files still import a .ts path: ${left.join(', ')}`);
  process.exit(1);
}
