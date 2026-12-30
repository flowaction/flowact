// The kit inside React Hook Form (ui-form-library-react.html): the library holds the values and the errors.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch, relaunching } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { axe, settle } from './ui-basics-page.mjs';
import { becomes, described, focused, reported } from './ui-kit-page.mjs';

const skip = browserSkip();
let server, browser, page;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  browser = await relaunching(launch);
});
after(async () => {
  await Promise.race([browser?.close(), new Promise((done) => setTimeout(done, 5000))]);
  server?.close();
});

const button = (name) => page.getByRole('button', { name, exact: true });
const name = () => page.getByRole('textbox', { name: 'Name' });
const pick = async (label, option) => {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
};
const type = async (label, keys) => {
  await page.getByRole('group', { name: label }).getByRole('spinbutton').first().click();
  await page.keyboard.type(keys);
};
const fill = async () => {
  await name().fill('Launch');
  await page.getByRole('textbox', { name: 'Notes' }).fill('All of it');
  await page.getByLabel('Hours').fill('8');
  await pick('Status', 'Done');
  await pick('Owner', 'Grace');
  await type('Due', '01152027');
  await page.getByRole('checkbox', { name: 'Everyone agreed' }).click();
};
const FULL = { name: 'Launch', notes: 'All of it', hours: 8, status: 'done', owner: 'grace', due: '2027-01-15', agreed: true };

describe('React Hook Form', { skip }, () => {
  const scenario = (what, run) =>
    test(what, async () => {
      page = await browser.newPage({ viewport: { width: 1000, height: 1100 }, locale: 'en-US', timezoneId: 'UTC' });
      const errors = [];
      page.on('pageerror', (error) => /^ResizeObserver loop/.test(error.message) || errors.push(error.message));
      page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text()));
      await page.goto(`http://127.0.0.1:${server.address().port}/ui-form-library-react.html`);
      await button('Save').waitFor();
      await settle(page);
      try {
        await run();
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    });

  scenario('every control hands its value over', async () => {
    await fill();
    await button('Save').click();
    await becomes(async () => (await reported(page)).map((one) => JSON.parse(one.replace('plain=', ''))), [FULL]);
  });

  scenario('the errors of the library show in their fields, and the first wrong one gets the focus', async () => {
    await button('Save').click();
    await becomes(() => focused(name()), true);
    assert.deepEqual(await described(name()), ['Give it a name.']);
    assert.equal(await name().getAttribute('aria-invalid'), 'true');
    for (const text of ['Pick a status.', 'Pick a day.', 'Agree first.']) await page.getByText(text).first().waitFor();
    await axe(page, 'form library');
    await name().fill('Launch');
    await becomes(() => described(name()), []);
  });

  for (const [label, before, control] of [
    ['Select', async () => {}, () => page.getByRole('combobox', { name: 'Status' })],
    ['DatePicker', () => pick('Status', 'Open'), () => page.getByRole('group', { name: 'Due' }).getByRole('spinbutton').first()],
    ['Checkbox', async () => (await pick('Status', 'Open'), await type('Due', '01152027')), () => page.getByRole('checkbox', { name: 'Everyone agreed' })],
  ])
    scenario(`a refused ${label} gets the focus`, async () => {
      await name().fill('Launch');
      await before();
      await button('Save').click();
      await becomes(() => focused(control()), true);
    });

  scenario('leaving a control tells the library', async () => {
    await name().click();
    for (let i = 0; i < 16; i++) await page.keyboard.press('Tab');
    await becomes(() => page.locator('#touched').textContent(), 'agreed due hours name notes owner status');
  });

  scenario('an error the server finds goes to its field', async () => {
    await fill();
    await name().fill('Taken');
    await button('Save').click();
    await becomes(() => described(name()), ['This name is taken.']);
    assert.deepEqual(await reported(page), []);
  });

  scenario('reset empties every control', async () => {
    await fill();
    await button('Reset').click();
    await becomes(() => name().inputValue(), '');
    await button('Save').click();
    for (const text of ['Give it a name.', 'Pick a status.', 'Pick a day.', 'Agree first.']) await page.getByText(text).first().waitFor();
    assert.equal(await page.getByLabel('Hours').inputValue(), '');
    assert.equal(await page.getByRole('checkbox', { name: 'Everyone agreed' }).getAttribute('aria-checked'), 'false');
  });
});
