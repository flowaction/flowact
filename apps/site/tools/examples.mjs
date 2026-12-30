// The live examples: the demo's own pages, built into the site so that it serves them itself. The demo is the only
// place examples are written, and src/components/Example.astro points at this copy.
//
// It is the demo's own build with one change, Vite's base, so that a page served from /examples/ asks for its
// scripts and styles there and not at the site root. That is why apps/demo/dist is not reused: it is built for the
// root. The pages read their preset and brightness from the query, which is what the site passes them.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { base } from '../site.config.mjs';

const site = new URL('..', import.meta.url).pathname;
const repo = new URL('../../../', import.meta.url).pathname;

const start = performance.now();
execFileSync('pnpm', [
  'exec', 'vite', 'build',
  '--base', `${base.replace(/\/$/, '')}/examples/`,
  '--outDir', join(site, 'public/examples'),
  '--emptyOutDir',
  '--logLevel', 'warn',
], { cwd: join(repo, 'apps/demo'), stdio: 'inherit', timeout: 900_000, killSignal: 'SIGKILL' });
console.log(`examples: the demo built in ${Math.round(performance.now() - start)} ms`);
