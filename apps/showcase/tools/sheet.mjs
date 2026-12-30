// Writes the rules of the basic UI as one stylesheet, what an app gets as `flowact/ui.css`, so the pages are styled
// before any script runs, and the example of every component. Made from the sources at every build; git does not hold it.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../../', import.meta.url).pathname;
const out = new URL('../.generated/', import.meta.url);
mkdirSync(out, { recursive: true });
/** Leaves a file that is right already alone, so a running dev server does not build it again. */
const write = (name, content) => {
  const file = new URL(name, out);
  if (!existsSync(file) || readFileSync(file, 'utf8') !== content) writeFileSync(file, content);
};
writeFileSync(new URL('ui.css', out), execFileSync(process.execPath, [`${root}tools/ui-sheet.mjs`, `${root}packages/ui/src/index.ts`], { maxBuffer: 1 << 24 }));

// The first example of every component, from the README of the React package, as a module each: the component pages run them.
const text = readFileSync(`${root}packages/ui-react/README.md`, 'utf8');
const names = text.split(/^## /m).slice(1).flatMap((section) => {
  const name = section.slice(0, section.indexOf('\n'));
  const code = /```tsx\n([\s\S]*?)```/.exec(section)?.[1];
  if (!/^[A-Z][A-Za-z]+$/.test(name) || !code) return [];
  mkdirSync(new URL('examples/', out), { recursive: true });
  // Here the kit is a package of the workspace, and the pictures the examples name are not on this site.
  write(`examples/${name}.tsx`, code.replaceAll("'flowact/react'", "'@flowact/ui-react'").replace(/(["'])\/[\w/-]+\.(?:jpg|png|svg)\1/g, '$1/sample.svg$1'));
  return [name];
});
write('examples/index.ts', `import { lazy } from 'react';\nexport const EXAMPLES = {\n${names.map((name) => `  ${name}: lazy(() => import('./${name}.tsx').then((m) => ({ default: m.Example }))),`).join('\n')}\n};\n`);
