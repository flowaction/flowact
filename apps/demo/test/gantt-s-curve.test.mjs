// The S-curve over the Gantt on gantt-s-curve.html: the two lines against the plan worked out by hand, the plot and the
// sentence above it after an edit in the Gantt. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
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

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is ${b}`);

test('the curves follow the baseline and the progress, and an edit redraws them', { skip }, async () => {
  const tab = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/gantt-s-curve.html`);
  await tab.waitForFunction(() => window.plot && performance.getEntriesByName('fs:first-render').length > 0);
  const read = () => tab.evaluate(() => ({ rows: window.curve(), at: window.statusDate, said: document.getElementById('curve-status').textContent, lines: [...document.querySelectorAll('#chart .fs-plot svg path[fill=none]')].map((p) => p.getAttribute('d')).join() }));
  const before = await read();
  const now = before.rows.find((r) => r.day === before.at);
  // Planned days: 3 + 5 + 5 + 10 + 7 + 7 = 37, of which 3 + 5 + 5 + 3 are over on the morning of March 18.
  near(now.planned, 16 / 37);
  // Earned: all of 3 and 5, 40% of 5, and 10% of 10.
  near(now.earned, (3 + 5 + 2 + 1) / 37);
  near(before.rows.at(-1).planned, 1);
  assert.equal(before.rows[0].planned, 0);
  assert.ok(before.rows.every((r) => (r.earned === null) === r.day > before.at), 'nothing is earned past the status date');
  assert.ok(before.rows.every((r, i, all) => !i || (r.planned >= all[i - 1].planned && (r.earned === null || r.earned >= all[i - 1].earned))), 'neither line falls');
  assert.equal(before.said, '30% earned of 43% planned by the status date');

  await tab.evaluate(() => window.store.transact((d) => d.update('pour', (t) => ({ ...t, progress: 1 }))));
  const after = await read();
  near(after.rows.find((r) => r.day === after.at).earned, 14 / 37);
  assert.equal(after.said, '38% earned of 43% planned by the status date');
  assert.notEqual(after.lines, before.lines, 'the plot is drawn again');
  assert.ok(await tab.evaluate(() => document.querySelector('.fs-gantt-baseline') && document.querySelector('.fs-gantt-status') && document.getElementById('root').getBoundingClientRect().bottom <= innerHeight + 1), 'the Gantt is under the plot, in the window');
  assert.deepEqual(errors, []);
});
