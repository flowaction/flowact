// Scenarios of ui-parts-<framework>.html.
import assert from 'node:assert/strict';
import { settle } from '../ui-basics-page.mjs';
import { becomes, focused } from '../ui-kit-page.mjs';

const main = (page) => page.locator('main');
/** Whether the second text stands beside the first, or below it. */
const beside = async (page, first, second) => {
  const [a, b] = await Promise.all([first, second].map((text) => page.getByText(text, { exact: true }).boundingBox()));
  return b.y < a.y + a.height && b.x >= a.x + 10;
};
const hash = (page) => page.evaluate(() => location.hash);

export const SCENARIOS = {
  async 'stack and columns: follow the width of their container, not of the screen'(page) {
    const both = async () => [await beside(page, 'Side one', 'Side two'), await beside(page, 'Foundation', 'A success message')];
    await becomes(both, [true, true], 'wide');
    await main(page).evaluate((el) => (el.style.width = '560px'));
    await becomes(both, [false, false], 'a narrow box on a wide screen');
    await main(page).evaluate((el) => (el.style.width = ''));
    await page.setViewportSize({ width: 600, height: 900 });
    await becomes(both, [false, false], 'a narrow screen');
  },

  async 'stack: align places its children and leaves no HTML attribute that centers their text'(page) {
    assert.equal(await page.locator('.fs-stack[align]').count(), 0);
    assert.ok(await page.locator('.fs-stack[data-align="center"]').count());
  },

  async 'stack: the gap is the same in a row and in a column'(page) {
    const gap = async (axis, size) => {
      const [a, b] = await Promise.all(['Side one', 'Side two'].map((text) => page.getByText(text, { exact: true }).boundingBox()));
      return Math.round(b[axis] - a[axis] - a[size]);
    };
    assert.equal(await gap('x', 'width'), 16);
    await page.setViewportSize({ width: 600, height: 900 });
    await becomes(() => gap('y', 'height'), 16);
  },

  async 'separator: its text is read, stands in the middle, and the line is not announced'(page) {
    const line = page.getByText('or', { exact: true });
    assert.equal(await line.isVisible(), true);
    assert.match(await main(page).ariaSnapshot(), /\bor$/m);
    assert.equal(await page.getByRole('separator').count(), 0);
    const off = await line.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const [text, box] = [range.getBoundingClientRect(), el.getBoundingClientRect()];
      return Math.abs(text.x + text.width / 2 - (box.x + box.width / 2));
    });
    assert.ok(off < 2, `${off} px off the middle`);
  },

  async 'skeleton: neither seen nor read, and it keeps the place of its content'(page) {
    const text = page.getByText('Not here yet');
    assert.equal(await text.isVisible(), false);
    assert.ok((await text.boundingBox()).height > 10);
    assert.doesNotMatch(await main(page).ariaSnapshot(), /Not here yet/);
  },

  async 'table: a wide one scrolls by keyboard inside its own box'(page) {
    const box = page.getByRole('region', { name: 'Periods' });
    await box.focus();
    assert.equal(await focused(box), true);
    // One key at a time: how soon a key scrolls differs from browser to browser.
    await becomes(async () => (await page.keyboard.press('ArrowRight'), await page.waitForTimeout(200), box.evaluate((el) => el.scrollLeft > 0)), true, 'the keys do not scroll it');
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'the page itself got wider');
  },

  async 'table: headers name the columns and say how it is sorted'(page) {
    const table = page.getByRole('region', { name: 'Tasks' }).getByRole('table');
    assert.equal(await table.getByRole('columnheader', { name: 'Task' }).getAttribute('aria-sort'), 'ascending');
    assert.equal(await table.getByRole('columnheader', { name: 'Hours' }).getAttribute('aria-sort'), null);
    assert.equal(await table.getByRole('row').count(), 3);
    assert.deepEqual(await table.getByRole('cell').allTextContents().then((all) => all.map((one) => one.trim())), ['Dig', '12', 'Pour', '8']);
  },

  async 'icon and spinner: a label names them, without one an icon is not read'(page) {
    const pictures = await page.getByRole('img').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
    assert.deepEqual(pictures, ['Loading', 'Starred', 'Saving the plan'], 'the icon without a label and the spinner with an empty one are left out');
    assert.doesNotMatch(await main(page).ariaSnapshot(), /\u2606/);
  },

  async 'visually hidden: read but not seen'(page) {
    assert.match(await main(page).ariaSnapshot(), /Only read out/);
    const box = await page.getByText('Only read out').boundingBox();
    assert.ok(box.width <= 1 && box.height <= 1);
  },

  async 'link parts: are links with their target'(page) {
    for (const [name, target] of [['Docs', '#docs'], ['A link', '#']]) {
      const link = page.getByRole('link', { name, exact: true });
      assert.equal(await link.getAttribute('href'), target);
    }
    await page.getByRole('link', { name: 'Docs', exact: true }).focus();
    await page.keyboard.press('Enter');
    await becomes(() => hash(page), '#docs');
  },

  async 'as: a part drawn as a link is one, with its own look'(page) {
    const link = page.getByRole('link', { name: 'A badge that is a link' });
    assert.equal(await link.evaluate((el) => el.localName), 'a');
    const look = (el) => [getComputedStyle(el).borderRadius, getComputedStyle(el).backgroundColor];
    assert.deepEqual(await link.evaluate(look), await page.getByText('info', { exact: true }).first().evaluate(look), 'looks as the badge that is a span');
    await link.click();
    await becomes(() => hash(page), '#badge');
  },

  async 'card link: the whole card opens it, a button inside stays its own'(page) {
    const at = async (locator) => {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await settle(page);
    };
    await at(page.getByRole('button', { name: 'Pin' }));
    assert.equal(await hash(page), '');
    assert.equal(await page.getByRole('link', { name: 'Open the plan', exact: true }).count(), 1, 'the name is the text of the link alone');
    await at(page.getByText('The whole card opens it.'));
    await becomes(() => hash(page), '#plan');
  },

  async 'breadcrumb: a named list whose last item is the current page'(page) {
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
    assert.equal(await crumbs.getByRole('listitem').count(), 2);
    assert.equal((await crumbs.locator('[aria-current=page]').textContent()).trim(), 'Site build');
    assert.doesNotMatch(await crumbs.ariaSnapshot(), /text: \//, 'the mark between two items is not read');
  },

  async 'alert: only a live one is announced'(page) {
    assert.equal(await page.getByRole('alert').count(), 0);
    assert.equal(await page.getByRole('status').count(), 1);
    assert.match(await page.getByRole('status').innerText(), /A info message/);
  },

  async 'button group: one named group that keeps its buttons apart'(page) {
    const group = page.getByRole('group', { name: 'Range' });
    assert.deepEqual(await group.getByRole('button').allTextContents().then((all) => all.map((one) => one.trim())), ['Day', 'Week', 'Month']);
  },
};
