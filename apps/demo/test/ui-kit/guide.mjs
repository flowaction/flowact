// Scenarios of ui-guide-<framework>.html: form state, Tour, TableOfContents, FloatingPanel and the shared helpers.
import assert from 'node:assert/strict';
import { lastTold, soon } from '../ui-kit-inputs-page.mjs';

const button = (where, name) => where.getByRole('button', { name, exact: true });
const says = (page, of, want) => soon(async () => (await page.locator(`[data-of="${of}"]`).textContent()).trim(), want, of);
const line = (page, at) => page.getByRole('group', { name: `Line ${at}`, exact: true });
const title = (page, at) => line(page, at).getByRole('textbox', { name: 'Title' });
const titles = (page) => page.getByRole('textbox', { name: 'Title' }).evaluateAll((all) => all.map((one) => `${one.name}=${one.value}`));
const holds = (locator) => locator.evaluate((el) => el.contains(document.activeElement));
/** Whether the open step stands within a hand of what it is about, and not over it. */
const beside = (page, selector) =>
  page.evaluate((selector) => {
    const [a, b] = ['.fs-tour', selector].map((one) => document.querySelector(one).getBoundingClientRect());
    const gap = Math.max(a.top - b.bottom, b.top - a.bottom);
    return gap >= 0 && gap < 24;
  }, selector);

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
    assert.deepEqual(JSON.parse(await lastTold(page, 'saved')).lines, [{ title: 'Oak frames', size: 'm', count: '8' }, { title: 'Sills', size: 's' }]);
    await button(line(page, 1), 'Remove').click();
    await says(page, 'changed', 'lines');
    await button(page, 'Reset').click();
    await says(page, 'dirty', 'Saved');
    assert.deepEqual(await titles(page), ['lines.0.title=Oak frames', 'lines.1.title=Sills'], 'a reset goes back to what was kept');
  },
  async 'form: after a save a reset gives each number of a row back as a number, and removing every row leaves focus in the form'(page) {
    const count = (at) => line(page, at).getByRole('textbox', { name: 'Count' });
    for (const [at, typed, next] of [[1, '12', '13'], [2, '5', '6']]) {
      await count(at).fill(typed);
      await count(at).press('Tab');
      await button(page, 'Save').click();
      await says(page, 'dirty', 'Saved');
      await count(at).fill('20');
      await count(at).press('Tab');
      await says(page, 'changed', `lines.${at - 1}.count`);
      await button(page, 'Reset').click();
      await soon(() => count(at).inputValue(), typed);
      await count(at).press('ArrowUp');
      await soon(() => count(at).inputValue(), next, 'a step counts from it');
      await button(page, 'Reset').click();
      await says(page, 'dirty', 'Saved');
    }
    await button(line(page, 2), 'Remove').click();
    await says(page, 'changed', 'lines');
    await button(line(page, 1), 'Remove').press('Enter');
    await soon(() => page.evaluate(() => document.activeElement.textContent.trim()), 'Add a line');
  },
  async 'tour: it goes from part to part, reads each out and ends where it began'(page) {
    const at = (name) => page.getByRole('dialog', { name, exact: true });
    await button(page, 'Show me around').click();
    await at('Start here').waitFor();
    await soon(() => holds(at('Start here')), true, 'focus is in the tour');
    const lit = (selector) => page.evaluate((selector) => {
      const box = document.querySelector(selector).getBoundingClientRect();
      const style = document.querySelector('.fs-tour').style;
      return Math.abs(Number.parseFloat(style.getPropertyValue('--_x')) - box.x) < 2 && Math.abs(Number.parseFloat(style.getPropertyValue('--_y')) - box.y) < 2 && box.top >= 0 && box.bottom <= innerHeight;
    }, selector);
    await soon(() => lit('#new-order'), true, 'the target is lit');
    await soon(() => beside(page, '#new-order'), true, 'the step stands beside it');
    await page.mouse.click(5, 700);
    await button(at('Start here'), 'Next').click();
    await at('Orders that are done').waitFor();
    await soon(() => lit('#far'), true, 'the page went to the next target');
    await soon(() => beside(page, '#far'), true, 'the step went with it');
    await soon(() => at('Orders that are done').getByRole('status').textContent(), 'Orders that are done');
    await at('Orders that are done').getByText('2 of 3', { exact: true }).waitFor();
    await button(at('Orders that are done'), 'Back').press('Enter');
    await soon(() => page.evaluate(() => document.activeElement.textContent.trim()), 'Next', 'Back is gone, so focus goes on');
    await page.keyboard.press('Enter');
    await soon(() => holds(at('Orders that are done')), true);
    await button(at('Orders that are done'), 'Next').click();
    await button(at('That is all'), 'Done').click();
    await soon(() => page.getByRole('dialog').count(), 0);
    assert.equal(await lastTold(page, 'tour'), 'finished');
    await button(page, 'Show me around').click();
    await at('Start here').waitFor();
    await page.keyboard.press('Escape');
    await soon(() => page.getByRole('dialog').count(), 0);
    await soon(() => page.evaluate(() => document.activeElement.id), 'new-order');
  },
  async 'floating panel: it moves and changes size by pointer and by keys, and the page stays usable'(page) {
    const panel = page.getByRole('dialog', { name: 'Notes' });
    const box = async () => Object.values(await panel.boundingBox()).map(Math.round).join(' ');
    await button(page, 'Notes').click();
    await soon(box, '20 60 300 240');
    await soon(() => page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Note');
    const drag = async (x, y, dx, dy) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx / 2, y + dy / 2);
      await page.mouse.move(x + dx, y + dy);
    };
    await drag(150, 80, 100, 40);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await soon(box, '20 60 300 240', 'Escape puts it back and leaves it open');
    await drag(150, 80, 100, 40);
    await page.mouse.up();
    await soon(box, '120 100 300 240');
    assert.equal(await lastTold(page, 'place'), '120 100 300 240');
    await drag(120 + 300 - 8, 100 + 240 - 8, 50, -30);
    await page.mouse.up();
    await soon(box, '120 100 350 210');
    await button(panel, 'Move').press('ArrowRight');
    await button(panel, 'Move').press('Shift+ArrowUp');
    await button(panel, 'Resize').press('ArrowDown');
    await soon(box, '130 50 350 220');
    await panel.getByRole('status').getByText('350 by 220 pixels, 130 from the side, 50 from the top').waitFor();
    for (let n = 0; n < 5; n++) await button(panel, 'Move').press('Shift+ArrowLeft');
    await soon(box, '0 50 350 220', 'it stays inside the window');
    await page.getByRole('checkbox', { name: 'Rush' }).click();
    await says(page, 'changed', 'rush');
    assert.equal(await panel.count(), 1, 'a press on the page leaves it open');
    await button(panel, 'Close').click();
    await soon(() => panel.count(), 0);
    await button(page, 'Notes').click();
    await soon(box, '0 50 350 220', 'it opens where it was');
    await button(panel, 'Close').click();
  },
  async 'helpers: a shortcut, the clipboard, a size, and an open state'(page) {
    const more = button(page, 'More');
    const remark = page.getByRole('textbox', { name: 'Remark' });
    const open = (want, why) => soon(() => more.getAttribute('aria-expanded'), want, why);
    await more.click();
    await open('true', 'the component writes the state');
    await page.keyboard.press('n');
    await open('false', 'the shortcut changes it');
    await remark.focus();
    await page.keyboard.press('n');
    assert.equal(await remark.inputValue(), 'n', 'a letter goes into the field that has the focus');
    await open('false');
    await page.keyboard.press('ControlOrMeta+j');
    await open('false', 'a shortcut that is off does nothing');
    await more.click();
    await remark.focus();
    await page.keyboard.press('ControlOrMeta+j');
    await open('false', 'and works in a field once it is on');
    await button(page, 'Copy the number').click();
    await says(page, 'copied', 'copied');
    await page.getByText('Order number copied', { exact: true }).waitFor({ state: 'attached' });
    await says(page, 'size', '200 by 20');
    await button(page, 'Wider').click();
    await says(page, 'size', '320 by 20');
  },
  async 'table of contents: it lists the headings and follows the reader'(page) {
    const nav = page.getByRole('navigation', { name: 'On this page' });
    const rows = () => nav.getByRole('link').evaluateAll((all) => all.map((one) => `${one.getAttribute('href')} ${one.dataset.depth ?? 0}`));
    const now = () => nav.locator('[aria-current="location"]').textContent();
    await soon(rows, ['#cut 0', '#glue-the-corners 0', '#mix-the-glue 1', '#set-the-glass 0']);
    await nav.getByRole('link', { name: 'Glue the corners' }).click();
    await soon(now, 'Glue the corners');
    assert.equal(await lastTold(page, 'went'), 'glue-the-corners');
    assert.equal(new URL(page.url()).hash, '#glue-the-corners');
    await page.mouse.move(5, 300);
    await page.mouse.wheel(0, -500);
    await soon(now, 'Cut the frame');
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await soon(now, 'Set the glass');
    await page.evaluate(() => document.querySelector('#article h3').replaceChildren('Heat the glue'));
    await soon(async () => (await nav.getByRole('link').allTextContents())[2], 'Heat the glue');
  },
};
