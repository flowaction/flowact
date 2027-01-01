// The row features of the Grid (handle and menu, details, pages, pinned rows, sticky groups, merged cells) on
// test/grid-rows-fixture: no axe violation, and controls that take a mouse press 24 px wide and high (WCAG 2.5.8, 4.1.2).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { axe } from './ui-basics-page.mjs';
import { cell, frames, open, skip } from './grid-rows.mjs';

/** Rules about the page around the grid, and one that asks for a drawn text in a header that has a name of its own. */
const OFF = ['landmark-one-main', 'page-has-heading-one', 'empty-table-header'];

/** How wide and high a press lands on the first element of `selector`, from its center out, up to 40 px. */
const pressed = (tab, selector) =>
  tab.evaluate((selector) => {
    const el = [...document.querySelectorAll(selector)].find((one) => one.checkVisibility());
    const box = el.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const reach = (dx, dy) => {
      let n = 0;
      while (n < 20 && el.contains(document.elementFromPoint(x + dx * (n + 1), y + dy * (n + 1)))) n++;
      return n;
    };
    return [reach(-1, 0) + reach(1, 0) + 1, reach(0, -1) + reach(0, 1) + 1];
  }, selector);

for (const name of ['order', 'detail', 'pages', 'pins', 'groups', 'merge'])
  test(`${name}: axe finds nothing on the rows`, { skip }, async () => {
    const tab = await open(name);
    await axe(tab, name, OFF);
    await tab.close();
  });

test('the handle with its menu and the button of a detail are named and take a press of 24 px', { skip }, async () => {
  const order = await open('order');
  const handle = order.getByRole('button', { name: 'Move b', exact: true });
  assert.equal(await handle.getAttribute('aria-haspopup'), 'menu');
  const grip = await pressed(order, '.fs-grid-grip');
  assert.ok(Math.min(...grip) >= 24, `the handle takes a press of ${grip}`);
  await handle.click();
  await frames(order);
  const row = await pressed(order, '[role=menuitem]');
  assert.ok(Math.min(...row) >= 24, `a menu row takes a press of ${row}`);
  await axe(order, 'the open menu of a row', OFF);
  await order.close();

  const detail = await open('detail');
  const button = detail.getByRole('button', { name: 'Show details of r2', exact: true });
  const open2 = await pressed(detail, '.fs-grid-open');
  assert.ok(Math.min(...open2) >= 24, `the button takes a press of ${open2}`);
  await button.click();
  await frames(detail);
  // The rule takes the app's whole area for the label of the cell that holds it, whose name is "Details of r2".
  await axe(detail, 'an open detail', [...OFF, 'label-content-name-mismatch']);
  assert.equal(await cell(detail, 'r2').locator('xpath=..').locator('.fs-grid-open').getAttribute('aria-expanded'), 'true');
  await detail.close();
});
