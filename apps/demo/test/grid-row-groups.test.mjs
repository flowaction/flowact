// Group headers that stay on test/grid-rows-fixture: two levels while a group scrolls, the next group pushing them
// away, a press on the copy, focus under them, and the option through the four wrappers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, open, skip, WRAPPERS } from './grid-rows.mjs';

/** The first text of the row drawn at `y` under the header, and how far the headers that stay were pushed. */
const at = (tab, ...ys) =>
  tab.evaluate((ys) => {
    const box = document.querySelector('.fs-grid').getBoundingClientRect();
    return ys.map((y) => document.elementFromPoint(box.left + 60, box.top + 32 + y).closest('[role=row]').textContent.match(/^(Region \d|Team \d|r\d+)/)[0]);
  }, ys);
const scroll = async (tab, y) => {
  await tab.evaluate((y) => void (document.querySelector('.fs-grid').scrollTop = y), y);
  await frames(tab);
};

for (const wrapper of WRAPPERS)
  test(`${wrapper}: the headers of both levels stay while the group scrolls`, { skip }, async () => {
    const tab = await open('groups', '', wrapper);
    // Region, 5 teams of 20 rows: row 60 of the body is in the third team.
    await scroll(tab, 60 * 32 + 10);
    assert.deepEqual(await at(tab, 10, 42), ['Region 0', 'Team 2']);
    assert.equal(await tab.getAttribute('.fs-grid', 'aria-rowcount'), String(400 + 24 + 1));
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-grid-stuck').closest('[aria-hidden=true]') !== null), true);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the next group pushes the headers away, and nothing stays over a group at its own place', { skip }, async () => {
  const tab = await open('groups');
  await scroll(tab, 0);
  assert.equal(await tab.locator('.fs-grid-stuck [role=row]:visible').count(), 0);
  // Region 0 is 106 rows; 20 px before its end its header is 12 px gone and the next one follows it.
  await scroll(tab, 106 * 32 - 20);
  assert.deepEqual(await at(tab, 10, 30), ['Region 0', 'Region 1']);
  await scroll(tab, 106 * 32 + 20);
  assert.deepEqual(await at(tab, 10, 42), ['Region 1', 'Team 0']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a press on the copy goes to the group row and its arrow shuts the group; focus never stands under it', { skip }, async () => {
  const tab = await open('groups');
  await scroll(tab, 60 * 32 + 10);
  await tab.locator('.fs-grid-stuck [role=row]:has-text("Team 2") .fs-grid-toggle').click();
  await frames(tab);
  const active = () =>
    tab.evaluate(() => {
      const el = document.activeElement;
      const b = el.getBoundingClientRect();
      return [el.closest('[role=row]').textContent.match(/^(Region \d|Team \d|r\d+)/)[0], el.closest('[aria-hidden]') === null, el.contains(document.elementFromPoint(b.left + 60, b.top + 2)), el.closest('[role=row]').getAttribute('aria-expanded')];
    });
  assert.deepEqual(await active(), ['Team 2', true, true, 'false']);
  await tab.evaluate(() => window.grid.focusCell(300, 0));
  await frames(tab);
  for (let i = 0; i < 25; i++) {
    await tab.keyboard.press('ArrowUp');
    const [id, real, seen] = await active();
    assert.ok(real && seen, `${id} is hidden`);
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a group the server makes keeps its header too, and the next one pushes it', { skip }, async () => {
  const tab = await open('server');
  const header = (y) => tab.evaluate((y) => {
    const box = document.querySelector('.fs-grid').getBoundingClientRect();
    return document.elementFromPoint(box.left + 60, box.top + 32 + y).closest('[role=row]').textContent.match(/East|West/)[0];
  }, y);
  for (const name of ['West', 'East']) await tab.locator('.fs-grid-body>[role=row]', { hasText: name }).first().locator('.fs-grid-toggle').click();
  await frames(tab);
  await scroll(tab, 100 * 32 + 10);
  assert.equal(await header(10), 'East');
  await scroll(tab, 301 * 32 - 20);
  assert.deepEqual([await header(6), await header(30)], ['East', 'West']);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
