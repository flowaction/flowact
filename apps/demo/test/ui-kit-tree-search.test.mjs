// The search box of a TreeSelect, on ui-entry-<framework>.html.
import assert from 'node:assert/strict';
import { axe, settle } from './ui-basics-page.mjs';
import { lastTold, soon } from './ui-kit-inputs-page.mjs';
import { suite } from './ui-kit-suite.mjs';

const ELSEWHERE = 'ui-kit-entry runs it on this page';
const SKIP = Object.fromEntries(['has no accessibility violation', 'every control has a name', 'right to left does not make the page wider', 'forced colors have no accessibility violation'].map((name) => [name, ELSEWHERE]));

const popup = (page) => page.getByRole('dialog', { name: 'Options', exact: true });
const box = (page) => popup(page).getByRole('searchbox', { name: 'Search', exact: true });
const shown = (page) => popup(page).getByRole('treeitem').evaluateAll((all) => all.map((one) => one.querySelector('.fs-tree-text').textContent).join(' '));
const status = (page) => popup(page).getByRole('status').textContent();
const focused = (page) => page.evaluate(() => document.activeElement.querySelector('.fs-tree-text')?.textContent ?? document.activeElement.getAttribute('aria-label'));
const open = async (page, name) => {
  const field = page.getByRole('combobox', { name, exact: true });
  assert.equal(await field.getAttribute('aria-haspopup'), 'dialog');
  await field.focus();
  await page.keyboard.press('ArrowDown');
  await soon(() => focused(page), 'Search', 'the box takes the focus');
};

const SCENARIOS = {
  async 'typing narrows the tree, says how many are left, and the keys go to the first one found'(page, { name }) {
    await open(page, 'Find a place');
    assert.equal(await status(page), '');
    await page.keyboard.type('lyo');
    await soon(() => shown(page), 'Europe France Lyon');
    assert.equal(await status(page), '1 result');
    await axe(page, `${name} with a searched tree`, ['label-content-name-mismatch']);
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(page), 'Lyon');
    assert.equal(await page.locator(':focus').getAttribute('aria-level'), '3');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowUp');
    assert.equal(await focused(page), 'Search', 'Up from the first item');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await popup(page).waitFor({ state: 'hidden' });
    assert.equal(await lastTold(page, 'found'), 'lyon');
    assert.equal(await focused(page), 'Find a place');
  },
  async 'nothing found is shown and said, and Escape empties the box before it closes'(page) {
    await open(page, 'Find a place');
    await page.keyboard.type('zz');
    await soon(() => status(page), 'No results');
    assert.ok((await popup(page).getByRole('status').boundingBox()).height > 10, 'in sight too');
    assert.equal(await popup(page).getByRole('tree').count(), 0, 'no empty tree is read out');
    await page.keyboard.press('Escape');
    await soon(() => shown(page), 'Europe Asia Moon');
    assert.equal(await box(page).inputValue(), '');
    await page.keyboard.press('Escape');
    await popup(page).waitFor({ state: 'hidden' });
    await open(page, 'Find a place');
    await page.keyboard.type('a');
    await soon(() => status(page), '5 results');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await popup(page).waitFor({ state: 'hidden' });
  },
  async 'a check in a searched tree keeps the values that are not shown'(page) {
    await open(page, 'Find places');
    await page.keyboard.type('nice');
    await soon(() => shown(page), 'Europe France Nice');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await settle(page);
    assert.equal(await lastTold(page, 'founds'), 'nice+moon');
    await box(page).fill('lyon');
    await soon(() => shown(page), 'Europe France Lyon');
    await popup(page).getByRole('treeitem', { name: 'Lyon' }).locator('.fs-check').click();
    await settle(page);
    assert.equal(await lastTold(page, 'founds'), 'france+moon');
  },
  async 'a branch found before its children came brings them, and only what came is searched'(page) {
    await open(page, 'Find far');
    await page.keyboard.type('titan');
    await soon(() => status(page), 'No results', 'a branch that never opened is not searched');
    await box(page).fill('sat');
    await soon(() => shown(page), 'Saturn');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await soon(() => shown(page), 'Saturn Titan Rhea');
    assert.equal(await focused(page), 'Saturn');
    assert.equal(await lastTold(page, 'load'), 'saturn');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await settle(page);
    assert.equal(await lastTold(page, 'far'), 'titan');
    await box(page).fill('rhea');
    await soon(() => shown(page), 'Saturn Rhea');
    await page.keyboard.press('Escape');
    await soon(() => shown(page), 'Saturn Titan Rhea Mars');
  },
  async 'a branch checked in a search before its children came stands for them after'(page) {
    await open(page, 'Find far');
    await page.keyboard.type('sat');
    await soon(() => shown(page), 'Saturn');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await settle(page);
    assert.equal(await lastTold(page, 'far'), 'saturn');
    await page.keyboard.press('ArrowRight');
    await soon(() => shown(page), 'Saturn Titan Rhea');
    assert.deepEqual(await popup(page).getByRole('treeitem').evaluateAll((all) => all.map((one) => one.getAttribute('aria-checked'))), ['true', 'true', 'true']);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await settle(page);
    assert.equal(await lastTold(page, 'far'), 'rhea');
  },
};

suite('entry', { SCENARIOS, SKIP });
