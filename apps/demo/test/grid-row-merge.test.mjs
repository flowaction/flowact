// Merged cells on test/grid-rows-fixture: one text for a run, also when its first row is above the view, and values
// that stay in every record through an edit, a paste and an export.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, open, skip, WRAPPERS } from './grid-rows.mjs';

/** The teams whose text shows below the header, with the id of the row each stands in. */
const shown = (tab) =>
  tab.evaluate(() => {
    const box = document.querySelector('.fs-grid').getBoundingClientRect();
    return [...document.querySelectorAll('.fs-grid-body [role=row]')]
      .filter((r) => r.getClientRects().length && r.getBoundingClientRect().bottom > box.top + 33 && r.getBoundingClientRect().top < box.bottom)
      .map((r) => [r.getBoundingClientRect().top, r.querySelector('[aria-colindex="1"]').textContent, r.querySelector('[aria-colindex="2"]')])
      .filter(([, , c]) => c.textContent && getComputedStyle(c).color !== 'rgba(0, 0, 0, 0)')
      .sort((a, b) => a[0] - b[0])
      .map(([, id, c]) => `${id} ${c.textContent}`);
  });

for (const wrapper of WRAPPERS)
  test(`${wrapper}: a run shows its text once, in its first row in view`, { skip }, async () => {
    const tab = await open('merge', '', wrapper);
    assert.deepEqual(await shown(tab), ['r2 Team 0', 'r10 Team 1']);
    for (const [y, rows] of [[320 + 10, ['r11 Team 1', 'r20 Team 2']], [19 * 32 + 10, ['r19 Team 1', 'r20 Team 2', 'r30 Team 3']]]) {
      await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), y);
      await frames(tab);
      assert.deepEqual(await shown(tab), rows);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('an edit and a clear change their own records, and the sheet has every value', { skip }, async () => {
  const tab = await open('merge');
  const team = (id) => tab.evaluate((id) => window.store.get(id).team, id);
  const at = (row) => tab.locator(`[aria-rowindex="${row + 2}"] [aria-colindex="2"]`);
  await at(5).click();
  await tab.keyboard.type('Solo');
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.deepEqual([await team('r4'), await team('r5'), await team('r6')], ['Team 0', 'Solo', 'Team 0']);
  await at(9).click();
  assert.deepEqual((await shown(tab)).slice(0, 4), ['r2 Team 0', 'r5 Solo', 'r6 Team 0', 'r9 Team 0']);
  await at(10).click();
  await tab.keyboard.press('Shift+ArrowDown');
  await tab.keyboard.press('Delete');
  assert.deepEqual([await team('r9'), await team('r10'), await team('r11'), await team('r12')], ['Team 0', '', '', 'Team 1']);
  const sheet = await tab.evaluate(() => JSON.stringify(window.gridSheet(window.grid)));
  assert.equal(sheet.match(/Team 2/g).length, 10);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
