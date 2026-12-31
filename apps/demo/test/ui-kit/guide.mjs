// Scenarios of ui-guide-<framework>.html: form state, Tour, TableOfContents, FloatingPanel and the shared helpers.
import assert from 'node:assert/strict';
import { lastTold, soon } from '../ui-kit-inputs-page.mjs';

const button = (where, name) => where.getByRole('button', { name, exact: true });
const says = (page, of, want) => soon(async () => (await page.locator(`[data-of="${of}"]`).textContent()).trim(), want, of);
const line = (page, at) => page.getByRole('group', { name: `Line ${at}`, exact: true });
const title = (page, at) => line(page, at).getByRole('textbox', { name: 'Title' });
const titles = (page) => page.getByRole('textbox', { name: 'Title' }).evaluateAll((all) => all.map((one) => `${one.name}=${one.value}`));

export const SCENARIOS = {
  async 'form: it knows what was changed and visited, and goes back'(page) {
    const customer = page.getByRole('textbox', { name: 'Customer' });
    await says(page, 'dirty', 'Saved');
    await customer.fill('Bo');
    await says(page, 'changed', 'customer');
    await customer.press('Tab');
    await says(page, 'visited', 'customer');
    await customer.fill('Ana');
    await says(page, 'dirty', 'Saved');
    await page.getByRole('checkbox', { name: 'Rush' }).click();
    await says(page, 'changed', 'rush');
    await line(page, 2).getByRole('combobox', { name: 'Size' }).click();
    await page.getByRole('option', { name: 'Small' }).click();
    await says(page, 'changed', 'rush lines.1.size');
    await button(page, 'Reset').click();
    await says(page, 'dirty', 'Saved');
    await says(page, 'visited', '');
  },
  async 'form: rows come, go and move with what was typed in them'(page) {
    await title(page, 1).fill('Oak frames');
    await button(line(page, 2), 'Up').click();
    await soon(() => titles(page), ['lines.0.title=Glass', 'lines.1.title=Oak frames']);
    await says(page, 'changed', 'lines lines.1.title');
    await button(page, 'Add a line').click();
    await soon(() => title(page, 3).evaluate((el) => el === document.activeElement), true, 'focus goes to the new row');
    await button(page, 'Save').click();
    await line(page, 3).getByText('Say what it is.').waitFor();
    await button(line(page, 1), 'Remove').click();
    await soon(() => title(page, 2).getAttribute('aria-invalid'), 'true', 'the error stays with its row');
    await soon(() => page.evaluate(() => document.activeElement.getAttribute('name')), 'lines.0.title');
    await title(page, 2).fill('Sills');
    await button(page, 'Save').click();
    await says(page, 'dirty', 'Saved');
    assert.deepEqual(JSON.parse(await lastTold(page, 'saved')).lines, [{ title: 'Oak frames', size: 'm' }, { title: 'Sills', size: 's' }]);
    await button(line(page, 1), 'Remove').click();
    await says(page, 'changed', 'lines');
    await button(page, 'Reset').click();
    await says(page, 'dirty', 'Saved');
    assert.deepEqual(await titles(page), ['lines.0.title=Oak frames', 'lines.1.title=Sills'], 'a reset goes back to what was kept');
  },
};
