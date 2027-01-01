// Critical path per project (`GanttFields.projectKey`) on the 300-task scenario, whose three top-level summaries
// `?projects` names as three projects. Project p0 fills the rows on screen and finishes long before p2, so without the
// field no bar on screen is critical and with it p0's own chain is. Run on the vanilla page and on all four wrapper
// pages, which pass `fields` through. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const PAGES = ['gantt.html', 'gantt-react.html', 'gantt-vue.html', 'gantt-angular.html', 'gantt-svelte.html'];

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** Bars drawn on screen, and how many of them the Gantt marks critical. */
async function criticalBars(page, search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/${page}?tasks=300${search}`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  const counts = await tab.evaluate(() => ({
    bars: document.querySelectorAll('.fs-gantt-bar').length,
    critical: document.querySelectorAll('.fs-gantt-bar[data-critical]').length,
    rows: [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].length,
  }));
  await tab.close();
  assert.deepEqual(errors, [], `${page}${search} page errors`);
  return counts;
}

test('one project: the rows on screen are nobody\'s critical path', { skip }, async () => {
  const { bars, critical, rows } = await criticalBars('gantt.html', '');
  assert.ok(bars > 10 && rows > 10, `the first rows are drawn (${rows} rows, ${bars} bars)`);
  assert.equal(critical, 0, 'the last project ends the schedule, and it is far below');
});

for (const page of PAGES) {
  test(`${page}: each project keeps its own critical path`, { skip }, async () => {
    const { bars, critical } = await criticalBars(page, '&projects');
    assert.ok(critical > 0 && critical < bars, `${critical} of ${bars} bars on screen are critical`);
  });
}

test('a change of project alone measures the critical path again', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.goto(`${base}/gantt.html?tasks=300&projects`);
  await tab.waitForFunction(() => window.gantt);
  await tab.evaluate(() => {
    const { ganttOptions: o } = window;
    window.gantt.destroy();
    window.gantt = window.createGantt(document.getElementById('root'), { ...o, fields: { ...o.fields, projectKey: (r) => r.project ?? o.fields.projectKey(r) } });
  });
  await tab.waitForFunction(() => document.querySelector('.fs-gantt-bar[data-critical]'));
  // The first project joins the last, which ends the schedule far below, so nothing on screen is critical any more.
  await tab.evaluate(() => window.store.transact((d) => d.update('p0', (r) => ({ ...r, project: 'p2' }))));
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-bar[data-critical]'), null, { timeout: 5000 });
  await tab.evaluate(() => window.store.undo());
  await tab.waitForFunction(() => document.querySelector('.fs-gantt-bar[data-critical]'), null, { timeout: 5000 });
  await tab.close();
});
