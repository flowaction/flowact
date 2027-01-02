// Every view, its editors, the output paths (SVG, PNG, print) and the basic UI pages under a policy that enforces
// Trusted Types (`require-trusted-types-for 'script'`): no securitypolicyviolation, no page error, and the view drawn.
// Chrome and WebKit enforce; Firefox has no Trusted Types and runs the same pages as a check that nothing else broke.
// Enforcement blocks every markup and script-URL sink, `innerHTML`, `DOMParser` and `Range.createContextualFragment`
// included (measured 2026-12-25), so the suite builds markup with `createElementNS` and `setAttribute` alone and asks
// the page for no policy of its own: `toSvgElement` reads back what `toSvg` writes, and an icon set's markup is drawn
// tag by tag.
// The demo app holds the one policy on these pages, `fs-demo-worker`: the Gantt page runs its drag previews on a
// worker of its own, and a worker URL has no sink-free route. Nothing of @flowact/* makes a policy, which the
// policy-name assertion holds. Two demo pages are left out and keep a sink of their own: ui-chat-*.html passes markup
// to CodeBlock's `html` prop, which its four wrappers write with `innerHTML` (the app owes the TrustedHTML there), and
// ui-kit.html builds its gallery from markup strings.
// Builds the demo first.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch, relaunching } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
// Only Trusted Types is enforced: a style or an image blocked elsewhere is csp.test.mjs's subject, not this file's.
const CSP = "require-trusted-types-for 'script'";
/** The policies the pages may hold. The suite makes none; the demo app makes this one for its Gantt worker. */
const POLICIES = ['fs-demo-worker'];

/** Page, then a selector that is there once the page has drawn. */
const PAGES = [
  ['grid.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-editing.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-selection.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-pivot.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-filter-panel.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-column-panel.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-time.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['multi-project.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['gantt.html', '.fs-gantt-bar'],
  ['gantt-calendar.html', '.fs-gantt-bar'],
  ['gantt-rtl.html', '.fs-gantt-bar'],
  ['scheduler.html', '.fs-sched'],
  ['scheduler-sheet.html', '.fs-sched'],
  ['kanban.html', '.fs-kb-grid'],
  ['timeline-view.html', '.fs-tl'],
  ['graph.html', '.fs-graph-stage'],
  ['graph-shapes.html', '.fs-graph-stage'],
  ['graph-flowchart.html', '.fs-graph-stage'],
  ['time-editor.html', '.fs-time-editor'],
  ['work-calendar.html', '.fs-workcal'],
  ['workload.html', '.fs-tl'],
  ['chart.html', '.fs-chart'],
  ['chart-plot.html', '.fs-plot'],
  ['showcase-views.html', '.fs-sched'],
  // The four wrappers, each with its own way of putting markup in the page.
  ['grid-react.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-vue.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-svelte.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['grid-angular.html', 'fs-grid .fs-grid-row:not(.fs-grid-head)'],
  ['gantt-react.html', '.fs-gantt-bar'],
  ['gantt-vue.html', '.fs-gantt-bar'],
  ['gantt-svelte.html', '.fs-gantt-bar'],
  ['gantt-angular.html', 'fs-gantt .fs-gantt-bar'],
  ['scheduler-angular.html', 'fs-scheduler .fs-sched'],
  ['kanban-angular.html', 'fs-kanban .fs-kb-grid'],
  ['timeline-view-angular.html', 'fs-timeline-view .fs-tl'],
  ['graph-angular.html', 'fs-graph .fs-graph-stage'],
  ['time-editor-angular.html', 'fs-recurrence-editor, .fs-time-editor'],
  ['chart-plot-react.html', '.fs-plot'],
  ['chart-plot-vue.html', '.fs-plot'],
  ['chart-plot-svelte.html', '.fs-plot'],
  ['chart-plot-angular.html', 'fs-plot .fs-plot'],
  // The output pages: each draws its scene as SVG through `toSvgElement`.
  ['gantt-output.html', '.fs-gantt-bar'],
  ['grid-output.html', '.fs-grid-row:not(.fs-grid-head)'],
  ['chart-output.html', '.fs-chart'],
  ['graph-output.html', '.fs-graph-stage'],
  ['kanban-output.html', '.fs-kb-grid'],
  ['scheduler-output.html', '.fs-sched'],
  ['timeline-view-output.html', '.fs-tl'],
  ['chart-plot-output.html', '.fs-plot'],
  // The basic UI kit on each framework, and the kit next to the views.
  ['ui-basics-react.html', '#root button'],
  ['ui-basics-vue.html', '#root button'],
  ['ui-basics-svelte.html', '#root button'],
  ['ui-basics-angular.html', '#root button'],
  ['ui-basics-views.html', '#root button'],
];
/** A font made in test code, so the Gantt scene can be written without reading an installed one. */
const CHARS = ' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()\u00b7.,-:+/\u25b2\u25bc\u25be\u25b8\u25c2\u2026';
const FONT = [...testFont({ widths: Object.fromEntries([...CHARS].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'TrustedTypesTest' })];

// output.html reads these system fonts for its scene, as csp.test.mjs does.
const FONTS = { '/fonts/arial.ttf': '/System/Library/Fonts/Supplemental/Arial.ttf', '/fonts/gothic.ttc': '/System/Library/Fonts/AppleSDGothicNeo.ttc' };
const fonts = Object.values(FONTS).every((f) => existsSync(f));

let server, plainServer, browser, base, plainBase;
before(async () => {
  if (skip) return;
  const dist = demoDist();
  server = await serve(dist, { 'content-security-policy': CSP });
  // The same build without the policy: where a sink has to run, to compare what it builds with what this suite builds.
  plainServer = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  plainBase = `http://127.0.0.1:${plainServer.address().port}`;
  browser = await relaunching(launch);
});
after(async () => {
  await browser?.close();
  server?.close();
  plainServer?.close();
});

/** Opens `path`, recording every violation, page error and console error. */
async function open(path, origin = base) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(`pageerror: ${e.message}`));
  tab.on('console', (m) => m.type() === 'error' && tab.errors.push(`console: ${m.text()}`));
  await tab.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (FONTS[url.pathname]) return r.fulfill({ path: FONTS[url.pathname] });
    // WebKit routes the blob: URL `toPng` draws from.
    return url.hostname === '127.0.0.1' || url.protocol === 'blob:' ? r.continue() : r.abort();
  });
  await tab.addInitScript(() => {
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(`${e.violatedDirective} ${e.sample} at ${e.sourceFile}:${e.lineNumber}`));
  });
  await tab.goto(`${origin}/${path}`);
  return tab;
}

/** Two frames, or a second: a page the machine gives no frame must not hold the file open. */
const settle = (tab) => tab.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => r())); setTimeout(r, 1000); }));

/** Fails on any violation or error the page saw, naming `where`. */
async function clean(tab, where) {
  assert.deepEqual(await tab.evaluate(() => window.__violations), [], `${where}: a sink was blocked`);
  assert.deepEqual(tab.errors, [], `${where}: the page reported an error`);
}

for (const [page, selector] of PAGES)
  test(`${page} draws with Trusted Types enforced, and needs no policy of ours`, { skip, timeout: 180_000 }, async () => {
    const tab = await open(page);
    // Not every page marks `fs:first-render` (the output pages do not), so the selector is the signal.
    await tab.waitForSelector(selector);
    await settle(tab);
    await clean(tab, page);
    // Firefox has no Trusted Types, so it reports no names.
    const names = await tab.evaluate(() => [...(window.trustedTypes?.getPolicyNames?.() ?? [])]);
    assert.deepEqual(names.filter((n) => !POLICIES.includes(n)), [], `${page}: a policy nobody declared`);
    await tab.close();
  });

test('the grid cell editor and the column menu open with Trusted Types enforced', { skip, timeout: 180_000 }, async () => {
  const tab = await open('grid-editing.html');
  await tab.waitForSelector('.fs-grid-row:not(.fs-grid-head)');
  const cell = tab.locator('.fs-grid-row:not(.fs-grid-head) [role=gridcell]').nth(2);
  await cell.click();
  await tab.keyboard.press('F2');
  await tab.waitForSelector('.fs-grid-editor');
  await tab.keyboard.press('Escape');
  await tab.locator('.fs-grid-head [role=columnheader] button').first().click();
  await tab.waitForSelector('[role=menu], [role=dialog], [role=listbox]');
  await clean(tab, 'grid-editing.html editors');
  await tab.close();
});

test('printPages and toPng run with Trusted Types enforced', { skip: skip || (!fonts && 'needs Arial and Apple SD Gothic Neo'), timeout: 180_000 }, async () => {
  const tab = await open(`output.html?${Object.keys(FONTS).map((f) => `font=${f}`).join('&')}`);
  await tab.waitForSelector('body[data-ready]');
  const printed = await tab.evaluate(async () => {
    window.print = () => dispatchEvent(new Event('beforeprint'));
    const done = window.printPages(window.pages());
    const drawn = document.querySelectorAll('.fs-print > div > svg').length;
    const text = document.querySelectorAll('.fs-print text').length;
    dispatchEvent(new Event('afterprint'));
    await done;
    return { drawn, text };
  });
  assert.ok(printed.drawn > 0, 'printPages drew no page');
  assert.ok(printed.text > 0, 'the printed pages hold no text');
  assert.equal(await tab.evaluate(() => window.toPng(window.scene).then((b) => b.type, (e) => e.name)), 'image/png');
  await clean(tab, 'output.html print and PNG');
  await tab.close();
});

test('toSvgElement builds what toSvg writes, element for element', { skip, timeout: 180_000 }, async () => {
  // Without the policy, so the parser `innerHTML` runs is there to compare with.
  const tab = await open('gantt-output.html', plainBase);
  await tab.waitForFunction(() => window.output && document.querySelector('.fs-gantt-bar'));
  const same = await tab.evaluate((bytes) => {
    const scene = window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))] });
    const parsed = document.createElement('template');
    parsed.innerHTML = window.output.toSvg(scene);
    const built = window.output.toSvgElement(scene);
    return { items: scene.items.length, marks: built.querySelectorAll('*').length, equal: built.isEqualNode(parsed.content.firstElementChild) };
  }, FONT);
  assert.ok(same.items > 0 && same.marks > 0, 'the scene drew nothing to compare');
  assert.equal(same.equal, true, 'toSvgElement and the HTML parser build different trees');
  await clean(tab, 'gantt-output.html');
  await tab.close();
});

test('the Gantt output page draws its SVG preview with Trusted Types enforced', { skip, timeout: 180_000 }, async () => {
  const tab = await open('gantt-output.html');
  await tab.waitForFunction(() => window.output && document.querySelector('.fs-gantt-bar'));
  const marks = await tab.evaluate((bytes) => {
    const page = document.getElementById('page');
    const scene = window.output.ganttScene(window.gantt, { fonts: [window.output.readFont(new Uint8Array(bytes))] });
    page.replaceChildren(window.output.toSvgElement(scene));
    return page.querySelectorAll('svg *').length;
  }, FONT);
  assert.ok(marks > 0, 'the preview drew nothing');
  await clean(tab, 'gantt-output.html preview');
  await tab.close();
});
