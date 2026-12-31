// The running examples of the component pages: the first example of every component, as its README has it, in each
// framework. The READMEs are the only source. They become modules under apps/demo/.parts, where the frameworks are,
// and apps/demo/parts.config.ts builds them into the site.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { base } from '../site.config.mjs';

const site = new URL('..', import.meta.url).pathname;
const repo = new URL('../../../', import.meta.url).pathname;

export const LANGUAGES = { react: 'tsx', vue: 'vue', svelte: 'svelte', angular: 'ts' };

/** `[component, code]` of every component of a framework's README. */
export function examples(framework) {
  const text = readFileSync(join(repo, `packages/ui-${framework}/README.md`), 'utf8');
  return text.split(/^## /m).slice(1).flatMap((section) => {
    const name = section.slice(0, section.indexOf('\n'));
    const code = new RegExp(`\`\`\`${LANGUAGES[framework]}\\n([\\s\\S]*?)\`\`\``).exec(section)?.[1];
    return /^[A-Z][A-Za-z]+$/.test(name) && code ? [[name, code]] : [];
  });
}

function build() {
  const start = performance.now();
  const parts = join(repo, 'apps/demo/.parts');
  rmSync(parts, { recursive: true, force: true });
  // Here the kit is a package of the workspace, and the pictures the examples name are not on this site.
  const picture = `data:image/svg+xml,${encodeURIComponent(readFileSync(join(repo, 'apps/showcase/public/sample.svg'), 'utf8')).replaceAll("'", '%27')}`;
  let count = 0;
  for (const [framework, extension] of Object.entries(LANGUAGES)) {
    mkdirSync(join(parts, framework), { recursive: true });
    for (const [name, code] of examples(framework)) {
      const text = code.replaceAll(`'flowact/${framework}'`, `'@flowact/ui-${framework}'`).replace(/(["'])\/[\w/-]+\.(?:jpg|png|svg)\1/g, (_, quote) => `${quote}${picture}${quote}`);
      writeFileSync(join(parts, framework, `${name}.${extension}`), text);
      count++;
    }
  }
  execFileSync('pnpm', ['exec', 'vite', 'build', '--config', 'parts.config.ts', '--base', `${base.replace(/\/$/, '')}/parts/`, '--outDir', join(site, 'public/parts'), '--emptyOutDir', '--logLevel', 'warn'], { cwd: join(repo, 'apps/demo'), stdio: 'inherit', timeout: 900_000, killSignal: 'SIGKILL' });
  console.log(`parts: ${count} examples built in ${Math.round(performance.now() - start)} ms`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) build();
