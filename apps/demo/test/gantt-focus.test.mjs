// Moving focus between bars far apart on gantt.html, where the bar that had focus leaves the drawn window. Real Chrome.
// Builds the demo first. Needs Chrome.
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

async function open() {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  tab.on('pageerror', (e) => errors.push(String(e)));
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await tab.goto(`${base}/gantt.html`);
  await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
  await tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));
  return { tab, errors };
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const focused = (tab) => tab.evaluate(() => document.activeElement.dataset.id ?? null);
/** Ids of the drawn bars, with any id drawn twice. */
const drawn = (tab) =>
  tab.evaluate(() => {
    const ids = [...document.querySelectorAll('.fs-gantt-bars .fs-gantt-bar')].map((b) => b.dataset.id);
    return { ids, twice: ids.filter((id, i) => ids.indexOf(id) !== i) };
  });

test('focusBar to a bar 60 rows away and back keeps focus on the requested bar, without a page error', { skip }, async () => {
  const { tab, errors } = await open();
  for (const id of ['t14', 't74', 't14', 't74']) {
    assert.equal(await tab.evaluate((id) => window.gantt.focusBar(id), id), true);
    assert.equal(await focused(tab), id, `focus on ${id}`);
  }
  await frames(tab);
  const { ids, twice } = await drawn(tab);
  assert.deepEqual(twice, [], 'no bar drawn twice');
  assert.ok(!ids.includes('t14'), 'the bar that lost focus is unmounted once off screen');
  assert.deepEqual(errors, []);
  await tab.close();
});

test('focusBar finds a task added in the same frame', { skip }, async () => {
  const { tab, errors } = await open();
  const found = await tab.evaluate(() => {
    window.store.transact((d) => d.add({ ...d.get('t14'), id: 'added' }));
    return window.gantt.focusBar('added');
  });
  assert.equal(found, true);
  assert.equal(await focused(tab), 'added');
  assert.deepEqual(errors, []);
  await tab.close();
});

test('keyboard link: 40 ArrowDown, then Escape returns focus to the source bar, without a page error', { skip }, async () => {
  const { tab, errors } = await open();
  await tab.evaluate(() => window.gantt.focusBar('t14'));
  await tab.keyboard.press('l');
  for (let k = 0; k < 40; k++) await tab.keyboard.press('ArrowDown');
  const target = await focused(tab);
  assert.ok(target && target !== 't14', 'ArrowDown moved focus');
  await tab.keyboard.press('Escape');
  assert.equal(await focused(tab), 't14', 'Escape returns focus to the source bar');
  await tab.keyboard.press('ArrowDown');
  assert.ok(!['t14', null].includes(await focused(tab)), 'arrows move on from the source bar');
  for (const id of [target, 't14']) {
    await tab.evaluate((id) => window.gantt.focusBar(id), id);
    assert.equal(await focused(tab), id, `focus on ${id}`);
  }
  assert.deepEqual(errors, []);
  await tab.close();
});

test('removing the focused task leaves no page error', { skip }, async () => {
  const { tab, errors } = await open();
  await tab.evaluate(() => window.gantt.focusBar('t14'));
  await tab.evaluate(() => window.store.transact((d) => d.remove('t14')));
  await frames(tab);
  assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt-bar[data-id="t14"]')), null);
  assert.deepEqual(errors, []);
  await tab.close();
});
