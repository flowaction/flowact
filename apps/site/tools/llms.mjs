// Runs after the build: the pages as text for AI tools, made from the pages the build wrote.
//
//   dist/<page>.md    each page as markdown, at the page's address with `.md` for the last slash
//   dist/llms.txt     every one of them with its description, in the order of the sidebar (https://llmstxt.org)
//
// The built page is the source, not the .mdx: a guide holds its examples as components that read another file, and a
// component added later comes out as what the reader sees, with nothing to add here.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import domino from '@mixmark-io/domino';
import Turndown from 'turndown';
import { walk } from '../../../tools/check-external-urls.mjs';
import { href } from '../site.config.mjs';

/** The built pages, as paths under the site: `/`, `/start/`, `/reference/gantt/api/`. Not the demo copied in, nor the 404. */
export const pages = (dist) =>
  walk(dist)
    .map((file) => relative(dist, file).split(sep).join('/'))
    .filter((file) => /(^|\/)index\.html$/.test(file) && !file.startsWith('examples/'))
    .map((file) => `/${file.slice(0, -'index.html'.length)}`)
    .sort();

/** Where a page's text is: `/start/` is at `/start.md`, the home page at `/index.md`. */
export const textPath = (page) => (page === '/' ? '/index.md' : `${page.slice(0, -1)}.md`);

const turndown = new Turndown({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*' });
turndown.remove(['script', 'style', 'button', 'iframe', 'svg', 'label', 'select']);
/** The nodes as an array: the list itself has no iterator here. */
const all = (node, selector) => Array.from(node.querySelectorAll(selector));
const attribute = (node, name) => node.getAttribute(name) ?? '';
const has = (node, name) => attribute(node, 'class').split(/\s+/).includes(name);
/** One more backtick than the longest run inside, so a block that shows markdown stays one block. */
const fence = (code, language) => {
  const ticks = '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map(([run]) => run.length + 1)));
  return `\n\n${ticks}${language}\n${code.replace(/\n+$/, '')}\n${ticks}\n\n`;
};
turndown.addRule('code', {
  filter: 'pre',
  // Expressive Code puts each line in a box of its own, with no line break between them.
  replacement: (_, node) => {
    const lines = all(node, '.ec-line').map((line) => line.textContent.replace(/\n$/, ''));
    return fence(lines.length ? lines.join('\n') : node.textContent, attribute(node, 'data-language'));
  },
});
turndown.addRule('codeTitle', { filter: (node) => node.nodeName === 'FIGCAPTION' && has(node, 'header'), replacement: (text) => (text.trim() ? `\n\n${text.trim()}:\n\n` : '') });
turndown.addRule('anchor', { filter: (node) => node.nodeName === 'A' && has(node, 'sl-anchor-link'), replacement: () => '' });
turndown.addRule('tabs', { filter: (node) => attribute(node, 'role') === 'tablist', replacement: () => '' });
turndown.addRule('tab', {
  filter: (node) => attribute(node, 'role') === 'tabpanel',
  replacement: (text, node) => `\n\n**${attribute(node, 'data-label')}**\n\n${text.trim()}\n\n`,
});
turndown.addRule('summary', { filter: 'summary', replacement: (text) => `\n\n${text.trim()}\n\n` });
turndown.addRule('aside', { filter: (node) => has(node, 'starlight-aside'), replacement: (text) => `\n\n${text.trim().replace(/^(?=.)/gm, '> ').replace(/^$/gm, '>')}\n\n` });
turndown.addRule('asideTitle', { filter: (node) => has(node, 'starlight-aside__title'), replacement: (text) => `**${text.trim()}**\n\n` });
const cell = (node) => turndown.turndown(node.innerHTML).replace(/\s*\n\s*/g, ' ').replace(/(?<!\\)\|/g, '\\|');
turndown.addRule('table', {
  filter: 'table',
  replacement: (_, node) => {
    const [head, ...rows] = all(node, 'tr').map((row) => Array.from(row.children).map(cell));
    return `\n\n${[head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n')}\n\n`;
  },
});

/** A page as `{ title, description, text }`. `known` holds every page, so a link to one leads to its text. */
export function read(html, known, plain) {
  const document = domino.createDocument(html);
  const content = document.querySelector('.sl-markdown-content');
  if (!content) throw new Error('a page without .sl-markdown-content');
  const title = document.querySelector('h1').textContent.trim();
  const description = document.querySelector('meta[name=description]')?.getAttribute('content')?.trim().replace(plain, '') ?? '';
  // The panel's name is in the list above it, out of reach once the panel is on its own.
  for (const panel of all(content, '[role=tabpanel]')) panel.setAttribute('data-label', document.getElementById(attribute(panel, 'aria-labelledby')).textContent.trim());
  for (const link of all(content, 'a[href]')) {
    const [path, anchor] = attribute(link, 'href').split('#');
    const page = known.get(path);
    if (page) link.setAttribute('href', `${href(textPath(page))}${anchor ? `#${anchor}` : ''}`);
  }
  const body = turndown.turndown(content).replace(/\n{3,}/g, '\n\n');
  return { title, description, text: `# ${title}\n\n${description ? `> ${description}\n\n` : ''}${body}\n` };
}

export function write(dist) {
  const paths = pages(dist);
  const known = new Map(paths.map((page) => [href(page), page]));
  const html = (page) => readFileSync(join(dist, page, 'index.html'), 'utf8');
  // A page without a description of its own carries the site's, as the 404 does.
  const plain = /<meta name="description" content="([^"]*)"/.exec(readFileSync(join(dist, '404.html'), 'utf8'))?.[1] ?? '';
  const texts = new Map(paths.map((page) => [page, read(html(page), known, plain)]));
  for (const [page, { text }] of texts) writeFileSync(join(dist, textPath(page)), text);

  const sidebar = all(domino.createDocument(html('/start/')), 'nav.sidebar a[href]');
  const order = new Set(['/', ...sidebar.map((link) => known.get(attribute(link, 'href'))).filter(Boolean), ...paths]);
  const groups = Map.groupBy(order, (page) => {
    const [part, name] = page.split('/').filter(Boolean);
    return part === 'reference' ? `Reference: ${name}` : part === 'guides' ? 'Guides' : 'Start';
  });
  const home = texts.get('/');
  const line = (page) => {
    const { title, description } = texts.get(page);
    return `- [${title.replace(/[[\]]/g, '\\$&')}](${href(textPath(page))})${description ? `: ${description}` : ''}`;
  };
  writeFileSync(join(dist, 'llms.txt'), `# flowact\n\n> ${home.description}\n\n${[...groups].map(([name, of]) => `## ${name}\n\n${of.map(line).join('\n')}`).join('\n\n')}\n`);
  return paths.length;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const start = performance.now();
  const count = write(process.argv[2] ?? join(import.meta.dirname, '../dist'));
  console.log(`llms.txt: ${count} pages in ${Math.round(performance.now() - start)} ms`);
}
