// A control of another library in a Field and in a Grid cell: an element with `contenteditable`, and a Tiptap editor
// under a Toolbar of the kit (src/outside/). Runs on the strict policy of ui-kit-suite.mjs, Trusted Types included.
import assert from 'node:assert/strict';
import { axe, settle } from '../ui-basics-page.mjs';
import { announced, becomes, described, focused, reported } from '../ui-kit-page.mjs';

const at = (page, form, name) => page.getByRole('form', { name: form }).getByRole('textbox', { name, exact: true });
const button = (page, form, name) => page.getByRole('form', { name: form }).getByRole('button', { name, exact: true });
const tool = (page, field, name) => page.locator('.rich-text', { has: page.getByRole('textbox', { name: field, exact: true }) }).getByRole('button', { name, exact: true });
const sent = async (page) => (await reported(page)).filter((one) => one.startsWith('sent=')).map((one) => JSON.parse(one.slice(5)));
const html = (page, name) => page.evaluate((name) => new FormData(document.querySelector('[aria-label=Editor]')).get(name), name);

/** The text of a box. WebKit ends its last paragraph with a line break. */
const written = async (box) => (await box.innerText()).trim();

const notes = (page, row) => page.locator('#cells [role=row]').nth(row).getByRole('gridcell').nth(1);
const inCell = (page) => page.locator('#cells [role=textbox]');
const saved = (page, id) => page.evaluate((id) => window.store.get(id).notes, id);

export const SCENARIOS = {
  async 'has no accessibility violation'(page, { name }) {
    // The buttons fade in, and half of a color has half of its contrast.
    await page.evaluate(() => Promise.all(document.getAnimations().map((one) => one.finished)));
    await axe(page, name);
  },

  async 'a press on the label focuses the box, which has the name, the help and the required state'(page) {
    const reason = at(page, 'Plain', 'Reason');
    await page.locator('#plain label').first().click();
    await becomes(() => focused(reason), true);
    assert.deepEqual(await described(reason), ['Seen by the team.']);
    assert.equal(await reason.getAttribute('aria-required'), 'true');
    assert.equal(await reason.getAttribute('aria-invalid'), null);
  },

  async 'an error of the app is read with the box and draws it wrong'(page) {
    const [reason, remark] = [at(page, 'Plain', 'Reason'), at(page, 'Plain', 'Remark')];
    assert.deepEqual(await described(remark), ['Too short.']);
    assert.equal(await remark.getAttribute('aria-invalid'), 'true');
    const color = (one) => one.evaluate((el) => getComputedStyle(el).borderTopColor);
    assert.notEqual(await color(remark), await color(reason));
  },

  async 'a refused submit says so at the empty box, focuses it, and typing takes the error away'(page) {
    const reason = at(page, 'Plain', 'Reason');
    await button(page, 'Plain', 'Send').click();
    await becomes(() => focused(reason), true);
    await becomes(() => described(reason), ['Seen by the team.', 'This field is required.']);
    assert.equal(await reason.getAttribute('aria-invalid'), 'true');
    assert.deepEqual(await sent(page), []);
    await page.keyboard.type('Rain');
    await becomes(() => described(reason), ['Seen by the team.']);
    assert.equal(await reason.getAttribute('aria-invalid'), null);
  },

  async 'the form sends the value under the name of the Field, and nothing for an empty box'(page) {
    await at(page, 'Plain', 'Reason').click();
    await page.keyboard.type('Rain');
    await button(page, 'Plain', 'Send').click();
    await becomes(() => sent(page), [{ reason: 'Rain' }]);
  },

  async 'a reset brings back the text it started with'(page) {
    const [reason, stored] = [at(page, 'Plain', 'Reason'), at(page, 'Editor', 'Stored notes')];
    await reason.click();
    await page.keyboard.type('Rain');
    await button(page, 'Plain', 'Reset').click();
    await becomes(() => reason.textContent(), '');
    await button(page, 'Plain', 'Send').click();
    await becomes(() => described(reason), ['Seen by the team.', 'This field is required.']);
    await stored.click();
    await page.keyboard.type(' Then Grace.');
    await becomes(() => html(page, 'stored').then((text) => text.includes('Grace')), true);
    await button(page, 'Editor', 'Start over').click();
    await becomes(() => written(stored), 'Call Ada first.');
    await becomes(() => html(page, 'stored'), '<p>Call <em>Ada</em> first.</p>');
  },

  async 'a disabled Field turns the control off, and its value is not sent'(page) {
    const reason = at(page, 'Plain', 'Reason');
    await reason.click();
    await page.keyboard.type('Rain');
    await button(page, 'Plain', 'Turn off').click();
    await becomes(() => reason.getAttribute('aria-disabled'), 'true');
    assert.equal(await reason.evaluate((el) => el.isContentEditable), false);
    assert.equal(await at(page, 'Editor', 'Description').evaluate((el) => el.isContentEditable), false);
    await button(page, 'Plain', 'Send').click();
    await becomes(() => sent(page), [{}]);
    await button(page, 'Plain', 'Turn off').click();
    await becomes(() => reason.getAttribute('aria-disabled'), null);
    assert.equal(await reason.evaluate((el) => el.isContentEditable), true);
    await button(page, 'Plain', 'Send').click();
    await becomes(() => sent(page), [{ reason: 'Rain' }]);
  },

  async 'nothing is left in the form when the control goes'(page) {
    const count = () => page.evaluate(() => document.querySelector('[aria-label=Plain]').querySelectorAll('.fs-store').length);
    assert.equal(await count(), 2);
    await button(page, 'Plain', 'Hide the remark').click();
    await becomes(count, 1);
  },

  async 'editor: written, formatted and sent by keys alone'(page) {
    const text = at(page, 'Editor', 'Description');
    await text.focus();
    await page.keyboard.press('ControlOrMeta+b');
    await page.keyboard.type('Dry');
    await page.keyboard.press('ControlOrMeta+b');
    await page.keyboard.type(' wood');
    await page.keyboard.press('Enter');
    // From the text to its buttons, along them, and a press that goes back to the text.
    await page.keyboard.press('Tab');
    await becomes(() => focused(tool(page, 'Description', 'Bold')), true);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await becomes(() => focused(tool(page, 'Description', 'Bulleted list')), true);
    await page.keyboard.press('Space');
    await becomes(() => focused(text), true);
    await becomes(() => tool(page, 'Description', 'Bulleted list').getAttribute('aria-pressed'), 'true');
    await page.keyboard.type('Two long');
    await becomes(() => html(page, 'description'), '<p><strong>Dry</strong> wood</p><ul><li><p>Two long</p></li></ul>');
    // Out of the list with Tab, to the next field.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await becomes(() => focused(at(page, 'Editor', 'Stored notes')), true);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await becomes(() => focused(button(page, 'Editor', 'Save')), true);
    await page.keyboard.press('Enter');
    await becomes(() => sent(page), [{ description: '<p><strong>Dry</strong> wood</p><ul><li><p>Two long</p></li></ul>', stored: '<p>Call <em>Ada</em> first.</p>' }]);
  },

  async 'editor: an empty one is refused and takes the focus, and its error goes with the first letter'(page) {
    const text = at(page, 'Editor', 'Description');
    await button(page, 'Editor', 'Save').click();
    await becomes(() => focused(text), true);
    await becomes(() => described(text), ['What has to be done, and why.', 'This field is required.']);
    assert.match(await announced(page), /^(|This field is required\.)$/);
    await page.keyboard.type('x');
    await becomes(() => text.getAttribute('aria-invalid'), null);
  },

  async 'editor: a script in a stored text does not run'(page) {
    assert.equal(await written(at(page, 'Editor', 'Stored notes')), 'Call Ada first.');
    await settle(page);
    assert.equal(await page.evaluate(() => window.hacked), undefined);
    assert.equal(await page.locator('#editor :is(img,script)').evaluateAll((all) => all.filter((el) => !el.classList.contains('ProseMirror-separator')).length), 0);
  },

  async 'grid: Enter opens the editor with the name of the column, and Escape keeps the old value'(page) {
    const before = await saved(page, '1');
    await notes(page, 1).click();
    await page.keyboard.press('Enter');
    await becomes(() => focused(inCell(page)), true);
    await becomes(() => inCell(page).getAttribute('aria-label'), 'Notes');
    await page.keyboard.type(' Gone');
    await page.keyboard.press('Enter');
    await page.keyboard.type('soon');
    assert.match(await inCell(page).innerText(), /Gone\s+soon/);
    await page.keyboard.press('Escape');
    await becomes(() => inCell(page).count(), 0);
    assert.equal(await saved(page, '1'), before);
    assert.equal((await notes(page, 1).innerText()).trim(), 'Ask for dry wood. Two long Two short');
    await becomes(() => page.evaluate(() => document.activeElement.closest('#cells') !== null), true);
  },

  async 'grid: the buttons work by keys in the cell, and Ctrl or Cmd with Enter saves'(page) {
    await notes(page, 2).click();
    await page.keyboard.press('Enter');
    await becomes(() => focused(inCell(page)), true);
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowRight');
    const names = () => page.locator('#cells .rich-text').getByRole('button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')));
    await page.keyboard.press('Space');
    await becomes(() => focused(inCell(page)), true);
    await page.keyboard.type(' Cut once.');
    assert.deepEqual(await names(), ['Bold', 'Italic', 'Heading', 'Bulleted list', 'Numbered list', 'Quote']);
    assert.equal(await inCell(page).getAttribute('aria-label'), 'Notes');
    await page.keyboard.press('ControlOrMeta+Enter');
    await becomes(() => saved(page, '2'), '<p>Measure twice.<em> Cut once.</em></p>');
    await becomes(() => inCell(page).count(), 0);
  },

  async 'grid: a letter starts a new text, and Tab behind the buttons saves it'(page) {
    await notes(page, 3).click();
    await page.keyboard.type('Brass');
    await becomes(() => written(inCell(page)), 'Brass');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await becomes(() => saved(page, '3'), '<p>Brass</p>');
  },
};
