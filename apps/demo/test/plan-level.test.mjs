// Leveling with its reasons, within the slack, and who could take a task over, on plan-level.html (`explainLevel`,
// `withinSlack`, `suggestAssignees`): by key alone and by pointer. Builds the demo into a temp dir. Needs Chrome
// (CHROME_PATH or the macOS default).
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
async function open(query = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 1000 }, locale: 'en-US' });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/plan-level.html${query}`);
  await tab.waitForFunction(() => window.scheduler && document.querySelector('.fs-gantt-bar'));
  return tab;
}
const said = (tab) => tab.locator('#said').textContent();
const left = (tab) => tab.locator('#left li').allTextContents();
const starts = (tab) => tab.evaluate(() => JSON.stringify(window.store.ids().map((id) => window.store.get(id).start)));
const finish = (tab) => tab.evaluate(() => Math.max(...window.store.ids().map((id) => window.store.get(id).end)));

test('by key alone: level within the slack, hear why one stays, give it to the first in the list, and take both back', { skip }, async () => {
  const tab = await open();
  const [before, end] = [await starts(tab), await finish(tab)];
  await tab.locator('#level').focus();
  await tab.keyboard.press('Enter');
  assert.equal(await said(tab), '1 moved, 4 days with too much');
  assert.equal(await tab.locator('#said').getAttribute('role'), 'status');
  assert.deepEqual(await left(tab), ['Paint the walls has too little slack to reach a free place']);
  assert.equal(await finish(tab), end, 'the finish stays');
  assert.deepEqual(await tab.locator('#who li').allTextContents(), ['Give to Di ends Nov 5, has the time', 'Give to Cy ends Nov 5, 24 hours too much'], 'Ann cannot do it, and Di has the time');
  await tab.locator('#who button').first().focus();
  await tab.keyboard.press('Enter');
  assert.match(await said(tab), /0 days with too much$/);
  assert.deepEqual(await left(tab), []);
  await tab.locator('#undo').focus();
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('Enter');
  assert.equal(await starts(tab), before, 'one step for the person, one for the leveling');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('by pointer, without the finish held: all of it moves, in Korean and right to left too', { skip }, async () => {
  for (const query of ['', '?rtl', '?lang=ko']) {
    const tab = await open(query);
    const end = await finish(tab);
    await tab.locator('#level').click();
    if (query === '?lang=ko') assert.deepEqual(await left(tab), ['Paint the walls: 빈자리까지 옮길 여유가 없음']);
    await tab.locator('#undo').click();
    await tab.locator('#slack').uncheck();
    await tab.locator('#level').click();
    assert.equal(await said(tab), '2 moved, 0 days with too much');
    assert.ok((await finish(tab)) > end);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
});
