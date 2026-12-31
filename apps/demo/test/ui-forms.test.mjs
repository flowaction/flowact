// Every control of the Angular kit held by a form (ui-forms-angular.html): what the form writes is shown and not reported
// back, what a person does reaches the form once, and reset, disabled, touched and invalid work as in Angular's own.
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

const held = (page) => page.evaluate(() => JSON.parse(document.querySelector('#held').textContent));
const button = (page, name) => page.getByRole('button', { name, exact: true });
const of = (page, name) => page.locator(`[data-of="${name}"]`);
const pick = async (root, page, name = 'Beta') => (await root.getByRole('combobox').click(), await page.locator('[popover]:popover-open [role=option]', { hasText: name }).click());
const part = (root, at) => root.getByRole('spinbutton').nth(at);

// What a control shows.
const text = (root) => root.locator('input').first().inputValue();
const own = (root) => root.inputValue();
/** By key, not by mouse: Safari takes the focus off a pressed button, so there would be none to lose. */
const press = (control) => control.press('Space');
/** One key, so one report: Firefox sends the text of `fill` as a composition, which is heard at its end and as input. */
const type = (control, key = 'k') => control.press(key);
/** Which of its boxes, radios or switches are on, by place. */
const checked = (root) => root.locator('[role=checkbox],[role=radio],[role=switch]').evaluateAll((all) => all.flatMap((el, at) => (el.getAttribute('aria-checked') === 'true' ? [at] : [])));
const said = async (root) => (await root.getByRole('combobox').innerText()).trim();
const chips = (root) => root.locator('.fs-combo-chip, .fs-tag').allInnerTexts().then((all) => all.map((one) => one.trim()));
const thumbs = (root) => root.getByRole('slider').evaluateAll((all) => all.map((el) => Number(el.getAttribute('aria-valuenow') ?? el.value)));
const dates = (type) => (root) => root.locator(`input[type="${type}"]`).evaluateAll((all) => all.map((el) => el.value).join(' '));

/**
 * Per control: how to read what it shows, what it shows for the values of "Set all", what it shows when empty, what a person
 * does and what the form then holds. `set` starts from the set values, so a key moves a date that is there.
 */
const CONTROLS = {
  text: { read: (root) => text(root), set: 'two', empty: '', act: (root) => type(root.locator('input')), want: 'k' },
  area: { read: own, set: 'area', empty: '', act: (root) => type(root), want: 'k' },
  find: { read: text, set: 'word', empty: '', act: (root) => type(root.locator('input')), want: 'k' },
  secret: { read: text, set: 'pass', empty: '', act: (root) => type(root.locator('input')), want: 'k' },
  count: { read: text, set: '7', empty: '', act: (root) => root.locator('input').first().fill('12'), want: 12 },
  code: { read: text, set: '1234', empty: '', act: (root) => type(root.locator('input'), '5'), want: '5' },
  tags: { read: chips, set: ['x', 'y'], empty: [], act: async (root) => (await root.getByRole('textbox').fill('new'), await root.getByRole('textbox').press('Enter')), want: ['new'] },
  native: { read: (root) => root.locator('select').inputValue(), set: 'b', empty: '', act: async (root) => (await root.locator('select').focus(), await root.locator('select').selectOption('a')), want: 'a' },
  one: { read: said, set: 'Beta', empty: 'None', act: pick, want: 'b' },
  many: { read: said, set: 'Beta', empty: 'None', act: async (root, page) => (await pick(root, page), await page.keyboard.press('Escape')), want: ['b'] },
  near: { read: text, set: 'Beta', empty: '', act: pick, want: 'b' },
  several: { read: chips, set: ['Beta'], empty: [], act: pick, want: ['b'] },
  box: { read: checked, set: [0], empty: [], act: (root) => press(root.getByRole('checkbox')), want: true },
  boxes: { read: checked, set: [1], empty: [], act: (root) => press(root.getByRole('checkbox', { name: 'Beta' })), want: ['b'] },
  radio: { read: checked, set: [1], empty: [], act: (root) => root.getByRole('radio', { name: 'Beta' }).click(), want: 'b' },
  on: { read: checked, set: [0], empty: [], act: (root) => press(root.getByRole('switch')), want: true },
  level: { read: thumbs, set: [40], empty: [0], act: (root) => root.getByRole('slider').press('ArrowRight'), want: 1 },
  span: { read: thumbs, set: [20, 60], empty: [0, 100], act: (root) => root.getByRole('slider').first().press('ArrowRight'), want: [1, 100] },
  stars: { read: checked, set: [2], empty: [], act: (root) => root.getByRole('radio', { name: '4 stars' }).click(), want: 4 },
  color: { read: async (root) => (await root.locator('.fs-color-open').innerText()).trim(), set: '#00ff00', empty: 'Choose a color', act: async (root, page) => (await root.locator('.fs-color-open').click(), await root.locator('.fs-color-swatch').click(), await page.keyboard.press('Escape')), want: '#ff0000' },
  files: { read: (root) => root.locator('.fs-upload-name').allInnerTexts(), set: ['b.txt'], empty: [], act: async (root) => (await root.getByRole('button').first().focus(), await root.locator('input[type=file]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') })), want: ['a.txt'] },
  view: { read: (root) => root.locator('[aria-pressed=true],[aria-checked=true]').allInnerTexts(), set: ['Beta'], empty: [], act: (root) => root.getByText('Beta').click(), want: ['b'] },
  day: { read: dates('date'), set: '2026-03-04', empty: '', from: 'set', act: (root) => part(root, 0).press('ArrowUp'), want: '2026-04-04' },
  days: { read: dates('date'), set: '2026-03-04 2026-03-06', empty: ' ', from: 'set', act: (root) => part(root, 4).press('ArrowUp'), want: { start: '2026-03-04', end: '2026-03-07' } },
  page: { read: (root) => root.locator('td[aria-selected=true]').allInnerTexts(), set: ['4'], empty: [], from: 'set', act: (root) => root.locator('td[data-day]', { hasText: /^10$/ }).click(), want: '2026-03-10' },
  time: { read: dates('time'), set: '10:30', empty: '', from: 'set', act: (root) => part(root, 0).press('ArrowUp'), want: '11:30' },
  moment: { read: dates('datetime-local'), set: '2026-03-04T10:30', empty: '', from: 'set', act: (root) => part(root, 0).press('ArrowUp'), want: '2026-04-04T10:30' },
  month: { read: (root) => root.locator('input').first().inputValue(), set: '2026-03', empty: '', from: 'set', act: async (root) => (await root.getByRole('combobox').click(), await root.getByText('Apr', { exact: true }).click()), want: '2026-04' },
  shape: { read: own, set: '12-3', empty: '', act: (root) => type(root, '5'), want: '5' },
  say: { read: (root) => root.locator('textarea').inputValue(), set: 'hello', empty: '', act: (root) => type(root.locator('textarea')), want: 'k' },
  place: { read: text, set: 'Beta', empty: '', act: async (root, page) => (await root.getByRole('combobox').click(), await page.getByRole('treeitem', { name: 'Beta' }).click()), want: ['b'] },
  places: { read: text, set: 'Beta', empty: '', act: async (root, page) => (await root.getByRole('combobox').click(), await page.getByRole('treeitem', { name: 'Beta' }).locator('.fs-check').click(), await page.keyboard.press('Escape')), want: ['b'] },
};
const NAMES = Object.keys(CONTROLS);

describe('Angular forms:', { skip }, () => {
  const run = (name, scenario) =>
    test(name, async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
      page.setDefaultTimeout(4000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (line) => line.type() === 'error' && !line.text().startsWith('Failed to load resource') && errors.push(line.text()));
      try {
        await page.goto(`http://127.0.0.1:${server.address().port}/ui-forms-angular.html`);
        await page.getByRole('textbox', { name: 'Text', exact: true }).waitFor();
        await settle(page);
        await scenario(page);
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    });
  const shows = async (page, what) => {
    for (const name of NAMES) await becomes(() => CONTROLS[name].read(of(page, name)), CONTROLS[name][what], `${name} shows ${what}`);
  };
  /** The controls that hold a mark of being wrong, on themselves or inside. */
  const wrong = (page) => page.evaluate((names) => names.filter((name) => { const el = document.querySelector(`[data-of="${name}"]`); return el.matches('[aria-invalid=true]') || el.querySelector('[aria-invalid=true]'); }), NAMES);

  for (const [name, { act, want, from }] of Object.entries(CONTROLS))
    run(`${name}: by hand, touched, native reset`, async (page) => {
      if (from) {
        await button(page, 'Set all').click();
        // The count of what the form heard is drawn a moment later.
        await becomes(async () => (await held(page)).heard[name], 1);
      }
      const start = (await held(page)).heard[name] ?? 0;
      await act(of(page, name), page);
      await becomes(async () => (await held(page)).value[name], want);
      await settle(page);
      const now = await held(page);
      assert.equal(now.told[name], 1, 'the control reported once');
      assert.equal(now.heard[name] - start, 1, 'the form heard once');
      assert.equal(now.dirty[name], true);
      assert.equal(now.touched[name], false, 'not touched while focus is inside');
      await button(page, 'Set all').focus();
      await becomes(async () => (await held(page)).touched[name], true, 'touched once focus left');
      await button(page, 'Native reset').click();
      await settle(page);
      await becomes(async () => (await held(page)).value[name], null, 'the form is empty after its reset');
      await becomes(() => CONTROLS[name].read(of(page, name)), CONTROLS[name].empty, 'the control is empty after the reset');
      const last = await held(page);
      assert.deepEqual([last.dirty[name], last.touched[name], last.told[name]], [false, false, ['text', 'area', 'shape', 'say'].includes(name) ? last.told[name] : 1]);
    });

  run('what the form writes is shown, and no control reports it', async (page) => {
    await shows(page, 'empty');
    await button(page, 'Set all').click();
    await shows(page, 'set');
    await button(page, 'Empty all').click();
    await shows(page, 'empty');
    await button(page, 'Reset to values').click();
    await shows(page, 'set');
    const { told, dirty } = await held(page);
    assert.deepEqual(told, {});
    assert.ok(Object.values(dirty).every((one) => !one));
  });

  run('the form writes over what was done by hand, back to the value it held before', async (page) => {
    await button(page, 'Set all').click();
    await CONTROLS.one.act(of(page, 'one'), page, 'Alpha');
    await of(page, 'count').locator('input').first().fill('12');
    await of(page, 'on').getByRole('switch').click();
    await becomes(async () => (({ value: { one, count, on } }) => [one, count, on])(await held(page)), ['a', 12, false]);
    await button(page, 'Set all').click();
    await shows(page, 'set');
  });

  run('disabled and enabled by the form', async (page) => {
    /** Controls with a part that still takes focus or a press. */
    const open = () =>
      page.evaluate((names) => names.filter((name) => {
        const el = document.querySelector(`[data-of="${name}"]`);
        return [...(el.matches('input,textarea') ? [el] : []), ...el.querySelectorAll('input:not([type=hidden]),select,textarea,button')].some((one) => one.checkVisibility() && !one.closest(':disabled,[aria-disabled=true],.is-disabled'));
      }), NAMES);
    assert.deepEqual(await open(), NAMES);
    await button(page, 'Disable').click();
    await becomes(open, []);
    await button(page, 'Disable').click();
    await becomes(open, NAMES);
  });

  run('wrong shows once touched, and goes with a right value', async (page) => {
    assert.deepEqual(await wrong(page), []);
    await button(page, 'Touch all').click();
    // A calendar has no mark of its own, only the text of its Field.
    await becomes(() => wrong(page), NAMES.filter((name) => name !== 'page'));
    await button(page, 'Set all').click();
    await becomes(() => wrong(page), []);
  });

  run('ngModel: both ways', async (page) => {
    const model = () => page.locator('#model-held').innerText();
    const one = page.getByRole('combobox', { name: 'Model one' });
    await becomes(() => page.getByLabel('Model text').inputValue(), 'one');
    await page.getByLabel('Model text').fill('typed');
    await one.click();
    await page.locator('[popover]:popover-open [role=option]', { hasText: 'Beta' }).click();
    await becomes(model, 'typed b');
    await button(page, 'Set model').click();
    await becomes(async () => [await page.getByLabel('Model text').inputValue(), (await one.innerText()).trim()], ['set', 'Alpha']);
  });

  run('formControl in a Field shows its error, and updateOn blur waits', async (page) => {
    const alone = page.getByRole('combobox', { name: 'Alone' });
    await alone.focus();
    assert.equal(await page.getByText('Pick one').count(), 0);
    await page.getByLabel('Late').first().focus();
    await page.getByText('Pick one').waitFor();
    assert.equal(await alone.getAttribute('aria-invalid'), 'true');
    await page.getByLabel('Late').first().fill('5');
    await settle(page);
    assert.equal(await page.locator('#late-held').innerText(), '1');
    await alone.focus();
    await becomes(() => page.locator('#late-held').innerText(), '5');
    assert.equal(await page.getByLabel('Late').first().inputValue(), '5');
  });

  run('signal forms: both ways', async (page) => {
    const signals = async () => JSON.parse(await page.locator('#signals-held').innerText());
    const input = page.getByLabel('Signal text');
    await input.focus();
    assert.equal(await input.getAttribute('aria-invalid'), null);
    await page.getByRole('checkbox', { name: 'Signal box' }).click();
    await becomes(() => input.getAttribute('aria-invalid'), 'true');
    await input.fill('typed');
    await page.getByLabel('Signal count').first().fill('3');
    await page.getByLabel('Signal tags').first().fill('new');
    await page.keyboard.press('Enter');
    await page.getByRole('combobox', { name: 'Signal one' }).click();
    await page.locator('[popover]:popover-open [role=option]', { hasText: 'Alpha' }).click();
    await becomes(signals, { text: 'typed', one: 'a', box: true, count: 3, tags: ['new'], day: null, touched: true });
    await button(page, 'Set signals').click();
    await becomes(() => input.inputValue(), 'set');
    await becomes(async () => (await page.getByRole('combobox', { name: 'Signal one' }).innerText()).trim(), 'Beta');
    await becomes(() => page.locator('#signals input[type=date]').inputValue(), '2026-03-04');
    await becomes(() => chips(page.locator('#signals')), ['z']);
  });
});
