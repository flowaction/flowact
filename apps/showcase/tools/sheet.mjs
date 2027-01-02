// Writes the rules of the basic UI as one stylesheet, what an app gets as `flowact/ui.css`, so the pages are styled
// before any script runs, and the example of every component. Made from the sources at every build; git does not hold it.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { catalogue, nest, plan, sections, slug } from '../../site/tools/reference.mjs';

// The README film. GitHub plays no video file of a repository, so the README links to this copy.
cpSync(new URL('../../../docs/video/flowact.mp4', import.meta.url), new URL('../public/video/flowact.mp4', import.meta.url));

const root = new URL('../../../', import.meta.url).pathname;
const out = new URL('../.generated/', import.meta.url);
mkdirSync(out, { recursive: true });
/** Leaves a file that is right already alone, so a running dev server does not build it again. */
const write = (name, content) => {
  const file = new URL(name, out);
  if (!existsSync(file) || readFileSync(file, 'utf8') !== content) writeFileSync(file, content);
};
writeFileSync(new URL('ui.css', out), execFileSync(process.execPath, [`${root}tools/ui-sheet.mjs`, `${root}packages/ui/src/internal.ts`], { maxBuffer: 1 << 24 }));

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

// The pages of the docs site, for the search: its guides, and the reference of each package. The components are in the
// search as pages of this site, which lead to their docs.
const pages = `${root}apps/site/src/content/docs/`;
const guides = readdirSync(pages, { recursive: true }).filter((file) => file.endsWith('.mdx') && !file.startsWith('reference') && file !== 'index.mdx').map((file) => {
  const said = (key) => new RegExp(`^${key}: (.*)$`, 'm').exec(readFileSync(pages + file, 'utf8'))[1];
  return { path: `/${file.slice(0, -4)}/`, title: said('title'), text: said('description') };
});
const reference = readdirSync(`${root}packages`).filter((name) => !name.startsWith('.')).flatMap((name) => {
  const { markdown, categories } = catalogue(readFileSync(`${root}packages/${name}/README.md`, 'utf8'));
  const parts = new Set(categories.flatMap(({ anchors }) => anchors));
  const readme = nest(sections(markdown));
  return plan(name, readme).filter(({ title }) => !parts.has(slug(title))).map(({ path, title }, i) => ({ path: `/reference/${path.replace(/\/index$/, '')}/`, title: title.replaceAll('`', ''), text: i ? readme.title : 'Reference' }));
});
write('docs.json', JSON.stringify([...guides, ...reference]));
