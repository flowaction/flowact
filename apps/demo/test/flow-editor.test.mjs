// flow-editor.html: the parts of the Graph together in one editor, with the check that says which step leads to no end.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { axe, settle } from './ui-basics-page.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}/flow-editor.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, { query = '', viewport = { width: 1280, height: 900 } } = {}) {
  const context = await browser.newContext({ viewport, locale: 'en-US', reducedMotion: 'reduce' });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + query);
  await page.locator('.fs-graph-node small').first().waitFor();
  await settle(page);
  return { page, errors };
}
const node = (page, name) => page.locator('.fs-graph-node', { has: page.getByText(name, { exact: true }) });
const check = (page) => page.getByRole('region', { name: 'Check' });
const said = (page) => check(page).getByRole('status').textContent();
const names = (page) => page.evaluate(() => [...document.querySelectorAll('.fs-graph-node:not([data-container]) span')].map((e) => e.textContent).sort());
const focused = (page) => page.evaluate(() => document.activeElement.querySelector('span')?.textContent);
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('the check names the step with no way out, goes to it, and is content once it leads to the end', { skip }, async (t) => {
  const { page, errors } = await open(t);
  assert.equal(await said(page), '1 step has no way out');
  assert.match(await check(page).textContent(), /Ask an engineer.*Nothing comes after it/);
  assert.ok(await node(page, 'Ask an engineer').evaluate((e) => e.hasAttribute('data-stuck') && /no way out/.test(e.textContent)));
  await button(page, 'Show Ask an engineer').press('Enter');
  await settle(page);
  assert.equal(await focused(page), 'Ask an engineer');

  // The step it gets is the one that leads nowhere then. An end is where it leads to.
  await button(page, 'Add action').press('Enter');
  await settle(page);
  assert.equal(await focused(page), 'New action');
  assert.match(await check(page).textContent(), /1 step has.*New action/);
  assert.equal(await node(page, 'Ask an engineer').evaluate((e) => /no way out/.test(e.textContent)), false);
  await button(page, 'Add end').press('Enter');
  await settle(page);
  assert.equal(await said(page), 'Every step leads to an end');
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  await settle(page);
  assert.match(await check(page).textContent(), /1 step has.*Ask an engineer/);
  await button(page, 'Redo').click();
  await settle(page);
  assert.match(await check(page).textContent(), /New action/);
  assert.deepEqual(errors, []);
});

test('a circle without an end is found, and a step in a closed group is opened to show it', { skip }, async (t) => {
  const { page, errors } = await open(t);
  await node(page, 'Request is closed').focus();
  await page.keyboard.press('Delete');
  await settle(page);
  // Solved, its question, still leads to the engineer, who leads nowhere. Without the engineer it is the last one.
  await node(page, 'Ask an engineer').focus();
  await page.keyboard.press('Delete');
  await settle(page);
  assert.match(await check(page).textContent(), /1 step has.*Is it solved\?/);
  const group = page.locator('.fs-graph-node[data-kind=group]');
  await group.focus();
  await page.keyboard.press('Space');
  await settle(page);
  assert.equal(await node(page, 'Write a reply').count(), 0);
  // The question goes back to the group's step: everything goes round now.
  await page.evaluate(() => document.activeElement.blur());
  await group.focus();
  await page.keyboard.press('Space');
  await settle(page);
  await node(page, 'Is it solved?').focus();
  await page.keyboard.press('l');
  const target = await node(page, 'Write a reply').getAttribute('data-id');
  for (let i = 0; i < 20; i++) {
    if (await page.evaluate((id) => document.querySelector('.fs-graph-node[data-target]')?.dataset.id === id, target)) break;
    await page.keyboard.press('ArrowUp');
  }
  await page.keyboard.press('Enter');
  await settle(page);
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Enter');
  await settle(page);
  assert.match(await check(page).textContent(), /It goes round and never ends/);
  await group.focus();
  await page.keyboard.press('Space');
  await settle(page);
  await button(page, 'Show Write a reply').click();
  await settle(page);
  assert.equal(await focused(page), 'Write a reply');
  assert.deepEqual(errors, []);
});

test('insert, copy, drag and tidy up work together, each undone in one step', { skip }, async (t) => {
  const { page, errors } = await open(t);
  const start = await names(page);
  // Into the edge after the start, by its button.
  await node(page, 'Request comes in').focus();
  await page.keyboard.press(']');
  await page.keyboard.press('n');
  await page.getByRole('dialog').getByRole('button', { name: 'Action' }).press('Enter');
  await settle(page);
  assert.equal((await names(page)).length, start.length + 1, 'put in');
  await page.keyboard.press('ControlOrMeta+z');
  await settle(page);
  assert.deepEqual(await names(page), start);

  await node(page, 'Send the known answer').focus();
  await page.keyboard.press('ControlOrMeta+d');
  await settle(page);
  assert.equal((await names(page)).filter((n) => n === 'Send the known answer').length, 2);
  await page.keyboard.press('ControlOrMeta+z');
  await settle(page);

  const at = () => node(page, 'Ask an engineer').evaluate((e) => [parseFloat(e.style.left), parseFloat(e.style.top)]);
  const was = await at();
  const others = () => page.evaluate(() => [...document.querySelectorAll('.fs-graph-node')].filter((e) => !/engineer/.test(e.textContent)).map((e) => `${e.style.left},${e.style.top}`));
  const stood = await others();
  await button(page, 'Show all').click();
  const box = await node(page, 'Ask an engineer').boundingBox();
  await page.mouse.move(box.x + 20, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 40, { steps: 5 });
  await page.mouse.up();
  await settle(page);
  assert.notDeepEqual(await at(), was);
  assert.deepEqual(await others(), stood, 'the others stay');
  await button(page, 'Tidy up').click();
  await settle(page);
  assert.deepEqual(await at(), was);
  // The start is needed: it is neither deleted nor copied.
  await node(page, 'Request comes in').focus();
  await page.keyboard.press('Delete');
  await page.keyboard.press('ControlOrMeta+d');
  await settle(page);
  assert.deepEqual(await names(page), start);
  assert.deepEqual(errors, []);
});

for (const [name, more] of [['light', { query: '?theme=default' }], ['dark', { query: '?theme=default&mode=dark' }], ['a phone', { viewport: { width: 390, height: 800 } }]])
  test(`accessibility rules hold, and nothing is wider than the page: ${name}`, { skip }, async (t) => {
    const { page, errors } = await open(t, more);
    await axe(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
  });
