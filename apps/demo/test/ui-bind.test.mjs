// Every value of the Svelte kit held with `bind:` (ui-bind-svelte.html): what a person does reaches the page's own state,
// and what the page sets reaches the control. React, Vue and Angular hold theirs in the scenarios of test/ui-kit/.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch, relaunching } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { settle } from './ui-basics-page.mjs';
import { becomes } from './ui-kit-page.mjs';

const skip = browserSkip();
let server, browser;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  browser = await relaunching(launch);
});
after(async () => {
  await Promise.race([browser?.close(), new Promise((done) => setTimeout(done, 5000))]);
  server?.close();
});

const held = (page, name) => page.evaluate((key) => JSON.parse(document.querySelector('#held').textContent)[key], name);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const box = (page, name) => page.getByRole('textbox', { name, exact: true });
const choice = (page) => page.locator('[popover]:popover-open [role=option]', { hasText: 'Beta' });

/** What a person does, and what the page then holds. */
const BY_HAND = {
  text: [(page) => box(page, 'Text').fill('typed'), 'typed'],
  late: [(page) => box(page, 'Late').fill('typed'), 'typed'],
  area: [(page) => box(page, 'Area').fill('typed'), 'typed'],
  secret: [(page) => box(page, 'Secret').fill('typed'), 'typed'],
  shown: [(page) => page.getByRole('button', { name: /show password/i }).click(), true],
  find: [(page) => page.getByRole('searchbox', { name: 'Find' }).fill('typed'), 'typed'],
  native: [(page) => page.getByRole('combobox', { name: 'Native', exact: true }).selectOption('b'), 'b'],
  lateNative: [(page) => page.getByRole('combobox', { name: 'Late native' }).selectOption('b'), 'b'],
  count: [(page) => page.getByLabel('Count').press('ArrowUp'), 2],
  code: [(page) => page.getByLabel('Code').fill('1234'), '1234'],
  stars: [(page) => page.getByRole('radio', { name: '4 stars' }).click(), 4],
  level: [(page) => page.getByRole('slider', { name: 'Level' }).press('ArrowRight'), 11],
  tags: [async (page) => (await box(page, 'Tags').fill('new'), await page.keyboard.press('Enter')), ['t', 'new']],
  lateTags: [async (page) => (await box(page, 'Late tags').fill('new'), await page.keyboard.press('Enter')), ['new']],
  files: [(page) => page.locator('input[type=file]').first().setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') }), 1],
  ask: [(page) => box(page, 'Ask').fill('typed'), 'typed'],
  color: [(page) => button(page, 'Clear').first().click(), null],
  on: [(page) => page.getByRole('switch', { name: 'On' }).click(), true],
  box: [(page) => page.getByRole('checkbox', { name: 'Box', exact: true }).click(), true],
  boxes: [(page) => page.getByRole('group', { name: 'Boxes' }).getByRole('checkbox', { name: 'Beta' }).click(), ['b']],
  radio: [(page) => page.getByRole('radiogroup', { name: 'Radio' }).getByRole('radio', { name: 'Beta' }).click(), 'b'],
  pressed: [(page) => button(page, 'Pressed').click(), true],
  tab: [(page) => page.getByRole('tab', { name: 'Beta' }).click(), 'b'],
  folds: [(page) => button(page, 'Fold one').click(), ['a']],
  fold: [(page) => button(page, 'Fold').click(), true],
  one: [async (page) => (await page.getByRole('combobox', { name: 'One' }).click(), await choice(page).click()), 'b'],
  many: [async (page) => (await page.getByRole('combobox', { name: 'Many' }).click(), await choice(page).click()), ['b']],
  look: [(page) => page.getByRole('combobox', { name: 'Near' }).fill('bet'), 'bet'],
  comboOpen: [(page) => page.getByRole('combobox', { name: 'Near' }).press('ArrowDown'), true],
  selectOpen: [(page) => page.getByRole('combobox', { name: 'One' }).click(), true],
  // WebKit's fill does not scroll to the input, and its list opens beside it.
  near: [async (page) => (await page.getByRole('combobox', { name: 'Near' }).scrollIntoViewIfNeeded(), await page.getByRole('combobox', { name: 'Near' }).fill('bet'), await choice(page).click()), 'b'],
  query: [(page) => page.getByRole('combobox', { name: 'Do' }).fill('alp'), 'alp'],
  tree: [(page) => page.getByRole('treeitem', { name: 'Beta' }).click(), ['b']],
  dialog: [(page) => button(page, 'Open window').click(), true],
  pop: [(page) => button(page, 'Open bubble').click(), true],
  split: [(page) => page.getByRole('group').filter({ has: button(page, 'Save') }).last().getByRole('button').last().click(), true],
  answers: [(page) => page.getByRole('group', { name: 'First' }).getByRole('radio', { name: 'Beta' }).click(), { q1: { choices: ['b'], text: '' } }],
  shape: [(page) => box(page, 'Shape').pressSequentially('123'), '12-3'],
  say: [(page) => box(page, 'Say').fill('typed'), 'typed'],
  place: [async (page) => (await page.getByRole('combobox', { name: 'Place' }).click(), await page.getByRole('tree', { name: 'Options' }).getByRole('treeitem', { name: 'Beta' }).click()), ['b']],
  rows: [async (page) => (await button(page, 'Move Row one').focus(), await page.keyboard.press('Space'), await page.keyboard.press('ArrowDown'), await page.keyboard.press('Space')), 'ba'],
  step: [(page) => page.locator('.fs-quiz').getByRole('button', { name: 'Skip' }).click(), 'q2'],
};

describe('Svelte bind:', { skip }, () => {
  const run = (name, scenario) =>
    test(name, async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
      page.setDefaultTimeout(4000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/ui-bind-svelte.html`);
        await box(page, 'Text').waitFor();
        await settle(page);
        await scenario(page);
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    });

  for (const [name, [act, want]] of Object.entries(BY_HAND))
    run(`${name}: by hand`, async (page) => {
      await act(page);
      await becomes(() => held(page, name), want);
    });

  run('what the page sets shows in the controls', async (page) => {
    await button(page, 'Set all').click();
    await becomes(() => box(page, 'Text').inputValue(), 'two');
    await becomes(() => box(page, 'Area').inputValue(), 'area');
    await becomes(() => page.getByLabel('Count').inputValue(), '7');
    await becomes(() => page.getByRole('combobox', { name: 'Native', exact: true }).inputValue(), 'b');
    await becomes(() => page.getByRole('slider', { name: 'Level' }).evaluate((el) => el.getAttribute('aria-valuenow') ?? el.value), '40');
    for (const [role, name] of [['switch', 'On'], ['checkbox', 'Box']]) await becomes(() => page.getByRole(role, { name, exact: true }).isChecked(), true);
    await becomes(() => page.getByRole('tab', { name: 'Beta' }).getAttribute('aria-selected'), 'true');
    await becomes(() => button(page, 'Fold').getAttribute('aria-expanded'), 'true');
    await becomes(async () => (await page.getByRole('combobox', { name: 'One' }).innerText()).trim(), 'Beta');
    await becomes(() => box(page, 'Shape').inputValue(), '12-3');
    await becomes(() => box(page, 'Say').inputValue(), 'said');
    await becomes(() => page.getByRole('combobox', { name: 'Place' }).inputValue(), 'Beta');
    await becomes(() => page.getByRole('list', { name: 'Rows' }).getByRole('listitem').first().innerText().then((said) => said.trim()), 'Row two');
  });

  run('a binding that refuses keeps the old text', async (page) => {
    // End does not move the caret on macOS.
    await box(page, 'Short').focus();
    await box(page, 'Short').evaluate((el) => el.setSelectionRange(2, 2));
    await page.keyboard.type('cd');
    await becomes(() => box(page, 'Short').inputValue(), 'abc');
    assert.equal(await held(page, 'short'), 'abc');
  });

  run('text nobody holds stays when another prop changes', async (page) => {
    await box(page, 'Alone').fill('mine');
    await box(page, 'Hint').fill('hint');
    await becomes(() => box(page, 'Alone').getAttribute('placeholder'), 'hint');
    assert.equal(await box(page, 'Alone').inputValue(), 'mine');
  });

  run('a form reset still goes back after the page took the value', async (page) => {
    const native = page.getByRole('combobox', { name: 'Late native' });
    await native.selectOption('b');
    await becomes(() => held(page, 'lateNative'), 'b');
    await button(page, 'Reset').click();
    await becomes(() => native.inputValue(), 'a');
  });
});
