// Site gate. Builds the site once, then checks the build the way the demo gate checks the demo:
//  (a) every link and resource the pages name inside the site resolves to a file in the build;
//  (a2) every page is there as markdown for AI tools, and llms.txt lists it;
//  (b) no page fetches another host. A link the reader clicks is allowed, so `<a href>` is left out of the scan,
//      and the two allowlists say which remaining strings are known never to be fetched;
//  (c) in Chrome, Home, Get started, the live demo, the guide list, and a reference page open with no page error, no request to
//      another host, and every live example on them draws;
//  (d) axe finds nothing serious on those pages (tools/check-ui.mjs, the gate the demo pages run through).
// The demo build copied in under examples/ is the demo's own, checked by the demo gate, so it is not scanned again.
// Needs Chrome. Takes the machine-wide browser lock, so it waits for another agent's browser run instead of
// loading the host beside it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, extname, join, relative, sep } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch, suiteLock } from '../../../tools/browser-gate.mjs';
import { findUrls, loadAllowlist, serve, walk } from '../../../tools/check-external-urls.mjs';
import { base, href, origin } from '../site.config.mjs';
import { pages, textPath } from '../tools/llms.mjs';
import { examples, LANGUAGES } from '../tools/parts.mjs';
import { OPENS } from '../tools/reference.mjs';

const skip = browserSkip();
const site = new URL('..', import.meta.url).pathname;
const repo = new URL('../../../', import.meta.url).pathname;
const dist = join(site, 'dist');
const prefix = base.replace(/\/$/, '');

/** Pages the site writes itself. The reference page stands for the 287 the READMEs generate. */
const PAGES = [
  'index.html',
  'start/index.html',
  'demo/index.html',
  ...['dates', 'server-data', 'basic-ui', 'blocks', 'coding-agents', 'outside-controls', 'markdown', 'view-words', 'documents', 'import-file', 'theming', 'accessibility', 'kits', 'migrating', 'license', 'approval'].map((guide) => `guides/${guide}/index.html`),
  'reference/gantt/api/index.html',
];
/** The pages that must show a live example. The others are text, so an empty page would pass unnoticed. */
const WITH_EXAMPLES = new Set(['index.html', 'demo/index.html', 'guides/basic-ui/index.html', 'guides/outside-controls/index.html', 'guides/markdown/index.html', 'guides/view-words/index.html', 'guides/documents/index.html', 'guides/import-file/index.html']);

const SCANNED = new Set(['.js', '.mjs', '.cjs', '.css', '.html', '.svg', '.json']);
const ATTRIBUTE = /(?:href|src)="([^"]*)"/g;
const TAG = /<([a-z][a-z0-9-]*)\b([^>]*)>/gi;
const ATTRIBUTES = /([a-z-]+)\s*=\s*"([^"]*)"/gi;
const SCRIPT = /<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi;

/**
 * The part of a page a browser can fetch from: every attribute value, and the script and style it runs. An address
 * written as text and the address of a link the reader clicks are left out. That is what the brief excepts, and the
 * package READMEs cite a few hundred standards and vendor pages by address.
 */
export function fetched(html) {
  const parts = [];
  for (const [, name, attributes] of html.matchAll(TAG)) {
    for (const [, attribute, value] of attributes.matchAll(ATTRIBUTES)) {
      if (name.toLowerCase() === 'a' && attribute.toLowerCase() === 'href') continue;
      // Expressive Code keeps a copy of the block's own text here, for its copy button.
      if (attribute.toLowerCase() === 'data-code') continue;
      parts.push(value);
    }
  }
  for (const [, , body] of html.matchAll(SCRIPT)) parts.push(body);
  return parts.join('\n');
}

/** Files of the build, without the demo copied in under examples/. */
const ours = () => walk(dist).filter((f) => !relative(dist, f).startsWith(`examples${sep}`));

/** The site paths a page names, without the base, fragments and queries dropped. */
export function internalLinks(html) {
  // Tags only: a code block shows `href="/tasks"` as text, quotes and all.
  return [...html.matchAll(TAG)]
    .flatMap(([, , attributes]) => [...attributes.matchAll(ATTRIBUTE)])
    .map(([, value]) => value.split('#')[0].split('?')[0])
    .filter((value) => value && !/^[a-z][a-z0-9+.-]*:/i.test(value) && !value.startsWith('//'))
    .map((value) => (prefix && value.startsWith(`${prefix}/`) ? value.slice(prefix.length) : value));
}

before(() => {
  execFileSync('pnpm', ['build'], { cwd: site, stdio: 'inherit', timeout: 1_800_000, killSignal: 'SIGKILL' });
});

test('every link inside the site reaches a page of the site', () => {
  const dead = [];
  for (const file of ours().filter((f) => f.endsWith('.html'))) {
    const page = relative(dist, file);
    for (const link of internalLinks(readFileSync(file, 'utf8'))) {
      // A path of its own starts at the site root; anything else is read from the page's own folder.
      const target = link.startsWith('/') ? join(dist, link) : join(dist, page, '..', link);
      const there = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, 'index.html')));
      if (!there) dead.push(`${page}: ${link}`);
    }
  }
  assert.deepEqual(dead, [], `dead links:\n${dead.join('\n')}`);
});

test('llms.txt lists every page once, and each is there as markdown with its code and no component left', () => {
  const read = (path) => readFileSync(join(dist, path), 'utf8');
  const internal = (markdown) => [...markdown.matchAll(/\]\((\/[^)\s]*)\)/g)].map(([, link]) => link.slice(prefix.length).split(/[#?]/)[0]);
  const listed = internal(read('llms.txt'));
  const built = pages(dist);
  assert.ok(built.length > 100);
  assert.deepEqual(listed.toSorted(), built.map(textPath).sort());

  const wrong = [];
  for (const page of built) {
    const html = read(`${page}index.html`);
    const markdown = read(textPath(page));
    // Fenced blocks and inline code may show anything. The rest is prose, where a component or an expression is a leak.
    const fences = [...markdown.matchAll(/^( *(?:> )?)(`{3,})(.*)\n([\s\S]*?)^\1\2$/gm)];
    const prose = fences.reduce((text, [block]) => text.replace(block, ''), markdown).replace(/(`+)[^`][\s\S]*?\1/g, '');
    if (/^import .* from |<\/?[A-Z][A-Za-z]*[\s/>]|\bhref\(|\{[`'"(!]/m.test(prose)) wrong.push(`${page} holds source: ${/.*(?:^import .* from |<\/?[A-Z][A-Za-z]*[\s/>]|\bhref\(|\{[`'"(!]).*/m.exec(prose)[0].slice(0, 120)}`);
    const blocks = (html.match(/<pre\b/g) ?? []).length;
    if (fences.length !== blocks) wrong.push(`${page} has ${blocks} code blocks and ${fences.length} in its text`);
    if (fences.some(([, , , , code]) => !code.trim())) wrong.push(`${page} has an empty code block`);
    for (const link of internal(prose)) if (!existsSync(join(dist, decodeURI(link)))) wrong.push(`${page} links to ${link}`);
  }
  assert.deepEqual(wrong, []);
  // A guide's example is in a file of its own, and must be there as code.
  assert.match(read('start.md'), /```tsx\n[\s\S]*from 'flowact\/react\/gantt'/);
});

test('every page has a description of its own, its canonical address, and a place in the sitemap', () => {
  const wrong = [];
  const seen = new Map();
  const sitemap = readFileSync(join(dist, 'sitemap-0.xml'), 'utf8');
  for (const page of pages(dist)) {
    const html = readFileSync(join(dist, page, 'index.html'), 'utf8');
    const description = /<meta name="description" content="([^"]+)"/.exec(html)?.[1];
    if (!description || seen.has(description)) wrong.push(`${page} has the description of ${seen.get(description) ?? 'no page'}: ${description}`);
    seen.set(description, page);
    const address = `${origin}${href(page)}`;
    if (/<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] !== address) wrong.push(`${page} has another canonical address`);
    if (!sitemap.includes(`<loc>${address}</loc>`)) wrong.push(`${page} is not in the sitemap`);
  }
  assert.deepEqual(wrong, []);
  assert.ok(existsSync(join(dist, 'img/og.jpg')));
  assert.ok(readFileSync(join(dist, 'robots.txt'), 'utf8').includes(`${origin}${href('/sitemap-index.xml')}`));
});

test('no page shows a package name that only this repository has, in the source of a live example either', () => {
  const wrong = globSync('**/*.md', { cwd: dist }).flatMap((file) =>
    [...new Set(readFileSync(join(dist, file), 'utf8').match(/(?<!--filter )@flowact\/[a-z-]+/g))].map((name) => `${file}: ${name}`));
  assert.deepEqual(wrong, []);
});

test('no table row of a package README has more cells than its head, which would cut its text off', () => {
  const wrong = [];
  for (const file of globSync('packages/*/README.md', { cwd: repo })) {
    let [fenced, cells] = [false, 0];
    for (const [i, line] of readFileSync(join(repo, file), 'utf8').split('\n').entries()) {
      if (line.startsWith('```')) fenced = !fenced;
      const count = fenced || !line.startsWith('|') ? 0 : line.match(/(?<!\\)\|/g).length;
      if (cells && count > cells) wrong.push(`${file}:${i + 1}`);
      cells = count && (cells || count);
    }
  }
  assert.deepEqual(wrong, []);
});

test('no page fetches another host', () => {
  const allow = [
    ...loadAllowlist(join(repo, 'tools/external-url-allowlist.txt')),
    ...loadAllowlist(join(site, 'external-url-allowlist.txt')),
  ];
  const hits = [];
  for (const file of ours()) {
    if (!SCANNED.has(extname(file))) continue;
    const text = readFileSync(file, 'utf8');
    hits.push(...findUrls(file.endsWith('.html') ? fetched(text) : text, allow).map((hit) => `${relative(dist, file)}: ${hit.url}`));
  }
  assert.deepEqual(hits, [], `external URLs:\n${hits.slice(0, 40).join('\n')}`);
});

/** A folder that holds the site at its base, as the host of a sub path does. */
function under(dir) {
  const root = mkdtempSync(join(tmpdir(), 'fs-site-'));
  mkdirSync(dirname(join(root, prefix)), { recursive: true });
  symlinkSync(dir, join(root, prefix));
  return root;
}

let server, browser, address;
before(async () => {
  if (skip) return;
  await suiteLock();
  server = await serve(prefix ? under(dist) : dist);
  address = `http://127.0.0.1:${server.address().port}${prefix}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('the pages open with no error and every live example draws', { skip, timeout: 600_000 }, async () => {
  for (const page of PAGES) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const outside = [];
    const failures = [];
    await context.route('**/*', (route) => {
      const { hostname } = new URL(route.request().url());
      if (hostname === '127.0.0.1' || hostname === 'localhost') return route.continue();
      outside.push(route.request().url());
      return route.abort();
    });
    const tab = await context.newPage();
    tab.on('pageerror', (error) => failures.push(`${page}: ${error.message}`));
    tab.on('console', (message) => message.type() === 'error' && failures.push(`${page}: console ${message.text()}`));
    await tab.goto(`${address}/${page}`, { waitUntil: 'load' });

    // One example a reader sees is one frame; the frames of the other framework tabs stay unloaded until the tab
    // is opened, which is what keeps a page with eleven examples light.
    const frames = await tab.locator('iframe[data-fs-example]:visible').all();
    for (const frame of frames) {
      await frame.scrollIntoViewIfNeeded();
      const inside = await (await frame.elementHandle()).contentFrame();
      // A view times its first drawing. The screens of the basic UI may show none, and are there with their heading.
      await inside.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0 || document.querySelector('h1') !== null, null, { timeout: 120_000 });
      // A chart on a time axis draws its rules with no data too, so an example of one has to show a line, an area, or a bar.
      const empty = await inside.evaluate(() => document.querySelector('.fs-chart-base') !== null && !document.querySelector('svg :is(polyline, polygon, rect:not(.fs-chart-area))'));
      assert.equal(empty, false, `${page}: ${await frame.getAttribute('src')} shows a chart with nothing in it`);
    }
    if (WITH_EXAMPLES.has(page)) assert.ok(frames.length > 0, `${page} shows no live example`);
    assert.deepEqual(failures, [], failures.join('\n'));
    assert.deepEqual(outside, [], `${page} asked for ${outside.join(', ')}`);
    await context.close();
  }
});

test('the example of every component runs beside its code, in all four frameworks', { skip, timeout: 300_000 }, async () => {
  const names = Object.keys(LANGUAGES).flatMap((framework) => examples(framework).map(([name]) => [framework, name]));
  assert.deepEqual([...OPENS].filter((one) => !names.some(([, name]) => name === one)), []);
  const wrong = [];
  const rest = [...names];
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, async () => {
    const tab = await browser.newPage({ viewport: { width: 700, height: 400 } });
    let now = '';
    tab.on('pageerror', (error) => wrong.push(`${now}: ${error.message}`));
    tab.on('console', (message) => message.type() === 'error' && wrong.push(`${now}: console ${message.text()}`));
    tab.on('request', (request) => request.url().startsWith(address) || /^(data|blob):/.test(request.url()) || wrong.push(`${now}: asks ${request.url()}`));
    while (rest.length) {
      const [framework, name] = rest.shift();
      now = `${framework} ${name}`;
      const file = `reference/ui-${framework}/${name.toLowerCase()}/index.html`;
      const frames = existsSync(join(dist, file)) ? readFileSync(join(dist, file), 'utf8').match(/<iframe class="site-part"/g)?.length : 0;
      if (frames !== 1) wrong.push(`${now}: ${frames ?? 0} running examples on its page`);
      await tab.goto(`${address}/parts/${framework}.html?name=${name}&theme=default&mode=dark`);
      await tab.waitForFunction(() => [...document.querySelectorAll('#root *')].some((one) => one.getBoundingClientRect().height > 1), null, { timeout: 10_000 }).catch(() => wrong.push(`${now}: draws nothing`));
      // Rows drawn before they had a place all lay on the first one, in Angular only.
      const placed = () => {
        const rows = [...document.querySelectorAll('.fs-virtual-row')].map((row) => row.getBoundingClientRect().top);
        return new Set(rows).size === rows.length && rows.length !== 12;
      };
      if (name === 'VirtualScroller') await tab.waitForFunction(placed, null, { timeout: 5_000 }).catch(() => wrong.push(`${now}: rows on top of each other`));
      if (await tab.evaluate(() => document.documentElement.scrollWidth > innerWidth)) wrong.push(`${now}: wider than its frame`);
    }
    await tab.close();
  }));
  assert.deepEqual(wrong, []);

  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
  await tab.goto(`${address}/reference/ui-vue/button/index.html`);
  const inside = tab.frameLocator('iframe.site-part');
  await inside.getByRole('button', { name: 'Save' }).waitFor();
  await tab.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await tab.locator('iframe.site-part[src$="mode=dark"]').waitFor();
  await inside.getByRole('button', { name: 'Save' }).waitFor();
  assert.ok((await tab.locator('iframe.site-part').boundingBox()).height < 200, 'the frame is as high as its example');
  await tab.close();
});

test('search finds the page a reader means, and a component once', { skip, timeout: 60_000 }, async () => {
  const page = await browser.newPage();
  await page.goto(`${address}/index.html`);
  const find = (word) => page.evaluate(async ([from, word]) => {
    const search = await import(from);
    await search.options({ ranking: { termSaturation: 2, termFrequency: 0.1 } });
    const { results } = await search.search(word);
    return Promise.all(results.slice(0, 8).map(async (one) => (await one.data()).meta.title));
  }, [`${prefix}/pagefind/pagefind.js`, word]);
  assert.equal((await find('install'))[0], 'Get started');
  assert.equal((await find('time zone'))[0], 'Dates and time zones');
  assert.equal((await find('gantt'))[0], 'flowact/gantt');
  assert.deepEqual((await find('DatePicker')).filter((title) => title.startsWith('DatePicker')), ['DatePicker (React)']);
  await page.close();
});

test('Button is two presses away, from the home page on a phone and from the list of pages', { skip, timeout: 60_000 }, async () => {
  const tab = await browser.newPage({ viewport: { width: 320, height: 700 } });
  // The host of the site answers a folder with its index page. The server here does not.
  await tab.route('**/*/', (route) => route.continue({ url: `${route.request().url()}index.html` }));
  await tab.goto(`${address}/`);
  await tab.getByRole('main').getByRole('link', { name: 'React', exact: true }).click();
  await tab.getByRole('main').getByRole('link', { name: 'Button', exact: true }).click();
  await tab.getByRole('heading', { level: 1, name: 'Button (React)' }).waitFor();

  await tab.setViewportSize({ width: 1360, height: 850 });
  await tab.goto(`${address}/start/`);
  const list = tab.locator('nav.sidebar');
  await list.getByText('Vue', { exact: true }).click();
  await list.getByRole('link', { name: 'Button', exact: true }).click();
  await tab.getByRole('heading', { level: 1, name: 'Button (Vue)' }).waitFor();
  await tab.close();
});

// The claim of the accessibility guide a reader checks first: a table is one stop in the page's tab order, and the
// arrows move inside it. On the demo's own grid page, which the site serves under examples/.
test('a view is one tab stop, and the arrow keys move inside it', { skip, timeout: 300_000 }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await tab.goto(`${address}/examples/grid.html?theme=default&mode=light`, { waitUntil: 'load' });
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0, null, { timeout: 120_000 });

  const inGrid = () => tab.evaluate(() => Boolean(document.activeElement?.closest('.fs-grid')));
  let reached = false;
  for (let press = 0; press < 12 && !reached; press++) {
    await tab.keyboard.press('Tab');
    reached = await inGrid();
  }
  assert.ok(reached, 'Tab reaches the grid');

  const where = () =>
    tab.evaluate(() => ({
      row: Number(document.activeElement.parentElement?.getAttribute('aria-rowindex')),
      col: Number(document.activeElement.getAttribute('aria-colindex')),
      stops: document.querySelectorAll('.fs-grid [tabindex="0"]').length,
    }));
  const before = await where();
  assert.equal(before.stops, 1, 'the whole grid is one tab stop');
  await tab.keyboard.press('ArrowDown');
  const after = await where();
  assert.deepEqual({ row: after.row, col: after.col }, { row: before.row + 1, col: before.col }, 'ArrowDown moves one row');
  assert.equal(after.stops, 1, 'still one tab stop after the move');
  await tab.close();
});

test('axe finds nothing serious on the pages the site writes', { skip, timeout: 600_000 }, () => {
  execFileSync(process.execPath, [
    join(repo, 'tools/check-ui.mjs'), dist,
    ...PAGES.flatMap((page) => ['--page', page]),
    '--runs', '1',
    // The examples are the demo's own pages, and the demo gate checks them there.
    '--axe-exclude', 'iframe',
    // Starlight's search button. Its name is "Search" and its visible text is the same word, but the word carries
    // aria-hidden, which axe reads as a name that leaves the visible text out. Starlight's markup, on every page
    // of every Starlight site, and not something this site can set.
    '--axe-exclude', 'button[data-open-modal]',
  ], { stdio: 'inherit', timeout: 900_000, killSignal: 'SIGKILL' });
});
