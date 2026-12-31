// Scenarios of ui-entry-<framework>.html: Banner, MaskedInput, Mention, SortableList and TreeSelect.
import assert from 'node:assert/strict';
import { lastTold, soon, told } from '../ui-kit-inputs-page.mjs';
import { axe, settle } from '../ui-basics-page.mjs';

const button = (where, name) => where.getByRole('button', { name, exact: true });
const box = (where, name) => where.getByRole('textbox', { name, exact: true });
const shows = (page, field, want, what) => soon(() => field.inputValue(), want, what);

// ---- Mention
const list = (page, name = 'Suggestions') => page.getByRole('listbox', { name, exact: true });
const names = (page, name) => list(page, name).getByRole('option').evaluateAll((all) => all.map((one) => one.querySelector('.fs-item-label')?.firstChild.textContent ?? one.textContent));
const active = (field) => field.evaluate((el) => document.getElementById(el.getAttribute('aria-activedescendant') ?? '')?.querySelector('.fs-item-label').firstChild.textContent);
const shut = (page, name) => list(page, name).waitFor({ state: 'hidden' });

// ---- SortableList
const rows = (page, name = 'Rooms') => page.getByRole('list', { name, exact: true }).getByRole('listitem');
const order = (page, name) => rows(page, name).evaluateAll((all) => all.map((row) => row.lastElementChild.textContent.trim().split(' ')[0]).join(' '));
const grip = (page, label, name = 'Rooms') => button(rows(page, name), `Move ${label}`);
const news = (page) => page.locator('#sort [role=status]').first().textContent();
const focused = (page) => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
const middle = async (locator) => {
  const at = await locator.boundingBox();
  return { x: at.x + at.width / 2, y: at.y + at.height / 2 };
};
const dragTo = async (page, from, y, steps = 6) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x, from.y + ((y - from.y) * i) / steps);
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
};

// ---- TreeSelect
const field = (where, name) => where.getByRole('combobox', { name, exact: true });
const tree = (page) => page.getByRole('tree', { name: 'Options', exact: true });
const item = (page, name) => tree(page).getByRole('treeitem', { name, exact: true });
const row = (page, name) => item(page, name).locator('.fs-tree-row').first();
const openTree = async (page, name) => {
  await field(page, name).click();
  await tree(page).waitFor();
  await settle(page);
};
const treeShut = (page) => tree(page).waitFor({ state: 'hidden' });
const entries = (page) => page.getByRole('form', { name: 'Everything' }).evaluate((el) => [...new FormData(el)].map(([name, value]) => `${name}=${value}`));

export const SCENARIOS = {
  // ---- Banner
  async 'banner: a live one is a status, the others are not'(page) {
    assert.equal(await page.locator('#banner [role=status]').count(), 1);
    const widths = await page.locator('#banner .fs-banner').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().width - one.parentElement.getBoundingClientRect().width)));
    assert.deepEqual(new Set(widths), new Set([0]));
  },

  // ---- MaskedInput
  async 'mask: a value is shown in shape and typed over in shape'(page) {
    const phone = box(page, 'Phone');
    assert.equal(await phone.inputValue(), '02-1234-5678');
    assert.equal(await box(page, 'Fixed mask').inputValue(), '(555) 123');
    assert.equal(await phone.getAttribute('inputmode'), 'numeric');
    await phone.click();
    await phone.press('ControlOrMeta+a');
    await phone.pressSequentially('031x9876 5432');
    await shows(page, phone, '03-1987-6543');
    assert.equal(await lastTold(page, 'phone'), '03-1987-6543');
  },
  async 'mask: Backspace goes past the fixed characters and the caret stays where the text changes'(page) {
    const phone = box(page, 'Phone');
    await phone.focus();
    await phone.evaluate((el) => el.setSelectionRange(3, 3));
    await phone.press('Backspace');
    await shows(page, phone, '02-1234-5678');
    assert.equal(await phone.evaluate((el) => el.selectionStart), 2);
    await phone.press('Backspace');
    await shows(page, phone, '01-2345-678');
    await phone.pressSequentially('9');
    await shows(page, phone, '09-1234-5678');
    await settle(page);
    assert.equal(await phone.evaluate((el) => el.selectionStart), 2);
    const plate = box(page, 'Plate');
    await plate.focus();
    await plate.pressSequentially('1ab7');
    await shows(page, plate, 'ab-7');
    await plate.press('Backspace');
    await plate.press('Backspace');
    await plate.press('Backspace');
    await shows(page, plate, 'a');
  },

  // ---- Mention
  async 'mention: the list opens at the trigger, narrows, and puts a name in the text'(page, { name }) {
    const note = box(page, 'Note');
    await note.focus();
    await note.pressSequentially('Ask @');
    await list(page).waitFor();
    assert.deepEqual(await names(page), ['Ana Silva', 'André Costa', 'Bo Lind', 'Cem Away', 'Chloe Martin']);
    const [area, at] = [await note.boundingBox(), await list(page).boundingBox()];
    assert.ok(at.x > area.x + 20 && at.x < area.x + 90, `beside the text, ${at.x - area.x}`);
    assert.ok(at.y > area.y + 10 && at.y < area.y + 60, `under its line, ${at.y - area.y}`);
    assert.equal(await active(note), 'Ana Silva');
    await axe(page, `${name} with a list`);
    await note.pressSequentially('andre');
    await soon(() => names(page), ['André Costa']);
    await note.press('Enter');
    await shows(page, note, 'Ask @André Costa ');
    await shut(page);
    assert.deepEqual(await told(page, 'mention'), ['andre']);
    assert.equal(await lastTold(page, 'note'), 'Ask @André Costa ');
    await note.pressSequentially('today');
    await shows(page, note, 'Ask @André Costa today');
    assert.equal(await list(page).isVisible(), false);
  },
  async 'mention: arrows pass a name that is off, Escape closes and the next trigger opens again'(page) {
    const note = box(page, 'Note');
    await note.focus();
    await note.pressSequentially('@');
    await list(page).waitFor();
    for (const want of ['André Costa', 'Bo Lind', 'Chloe Martin', 'Ana Silva']) {
      await note.press('ArrowDown');
      assert.equal(await active(note), want);
    }
    await note.press('ArrowUp');
    assert.equal(await active(note), 'Chloe Martin');
    await note.press('Escape');
    await shut(page);
    await note.pressSequentially('a');
    await settle(page);
    assert.equal(await list(page).isVisible(), false, 'it stays closed for this word');
    await note.pressSequentially(' x@b');
    await settle(page);
    assert.equal(await list(page).isVisible(), false, 'an address is not a mention');
    await note.pressSequentially(' @bo');
    await list(page).waitFor();
    await list(page).getByRole('option', { name: 'Bo Lind' }).click();
    await shows(page, note, '@a x@b @Bo Lind ');
    assert.equal(await focused(page), 'Note');
    await note.pressSequentially('@zz');
    await soon(() => names(page), ['No matches']);
    await note.press('Enter');
    await shows(page, note, '@a x@b @Bo Lind @zz\n');
  },
  async 'mention: the app searches, and other words and triggers work'(page) {
    const searched = box(page, 'Searched');
    await searched.focus();
    await searched.pressSequentially('@');
    await searched.pressSequentially('ch');
    await soon(() => names(page), ['Chloe Martin']);
    assert.equal(await lastTold(page, 'search'), 'ch');
    await searched.press('Tab');
    await shows(page, searched, '@Chloe Martin ');
    const hash = box(page, 'Hash');
    await hash.focus();
    await hash.pressSequentially('#b');
    await soon(() => names(page, 'Personnes'), ['Bo Lind']);
    assert.equal(await page.locator('#mention [role=status]').nth(3).textContent(), '1 noms');
    await box(page, 'Note').focus();
    await shut(page, 'Personnes');
  },
  async 'mention: in a dialog the list lies on top, and Escape closes only the list'(page) {
    await button(page, 'Open the dialog').click();
    const inside = box(page, 'In a dialog');
    await inside.focus();
    await inside.pressSequentially('@bo');
    await list(page).waitFor();
    const on = await middle(list(page).getByRole('option'));
    assert.ok(await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('[role=option]')), on));
    await inside.press('Escape');
    await shut(page);
    assert.ok(await inside.isVisible());
    await inside.press('Escape');
    await inside.waitFor({ state: 'hidden' });
  },
  async 'mention: the list follows text that an input method is still composing'(page, { browserName }) {
    if (browserName !== 'chromium') return 'composed input is driven through the Chrome DevTools Protocol';
    const cdp = await page.context().newCDPSession(page);
    const compose = (text, selectionStart = text.length) => cdp.send('Input.imeSetComposition', { text, selectionStart, selectionEnd: text.length });
    const enter = () => cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Process', code: 'Enter', windowsVirtualKeyCode: 229 });
    const note = box(page, 'Team');
    await note.focus();
    await note.pressSequentially('@');
    await list(page).waitFor();
    // Korean: letters join into syllables, and the last one is composed until something else is typed.
    for (const text of ['ㄱ', '기', '김']) {
      await compose(text);
      await shows(page, note, `@${text}`);
      await soon(() => names(page), ['김민준'], text);
    }
    await enter();
    await settle(page);
    assert.equal(await note.inputValue(), '@김', 'Enter belongs to the input method');
    assert.ok(await list(page).isVisible());
    await cdp.send('Input.insertText', { text: '김' });
    await note.press('Enter');
    await shows(page, note, '@김민준 ');
    await shut(page);
    assert.deepEqual(await told(page, 'mention'), ['minjun']);
    // Japanese: the reading finds the name, and so does what it is converted to. The part in conversion is selected.
    await note.pressSequentially('@');
    await compose('さと');
    await soon(() => names(page), ['佐藤さくら']);
    await compose('佐藤', 0);
    await settle(page);
    assert.ok(await list(page).isVisible(), 'the list stays while a part is converted');
    await enter();
    await settle(page);
    assert.equal(await note.inputValue(), '@김민준 @佐藤');
    await cdp.send('Input.insertText', { text: '佐藤' });
    await soon(() => names(page), ['佐藤さくら']);
    await note.press('Enter');
    await shows(page, note, '@김민준 @佐藤さくら ');
    // A press on a name ends the composition, and the name still stands there once.
    await note.pressSequentially('@');
    await compose('김');
    await list(page).getByRole('option', { name: '김민준' }).click();
    await shows(page, note, '@김민준 @佐藤さくら @김민준 ');
    await shut(page);
    assert.deepEqual(await told(page, 'mention'), ['minjun', 'sato', 'minjun']);
    assert.equal(await lastTold(page, 'note'), '@김민준 @佐藤さくら @김민준 ');
  },
  async 'mention: a pick can be undone'(page) {
    const hash = box(page, 'Hash');
    await hash.focus();
    await hash.pressSequentially('#bo');
    await list(page, 'Personnes').waitFor();
    await hash.press('Enter');
    await shows(page, hash, '#Bo Lind ');
    await hash.press('ControlOrMeta+z');
    await soon(async () => (await hash.inputValue()).includes('Lind'), false);
  },

  // ---- SortableList
  async 'sort: Space picks up, the arrows move, Space drops, and focus stays on the handle'(page) {
    await grip(page, 'Hall').focus();
    await page.keyboard.press('Space');
    assert.equal(await news(page), 'Hall picked up, position 1 of 4');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    assert.equal(await news(page), 'Hall, position 3 of 4');
    assert.equal(await order(page), 'Hall Kitchen Bath Attic', 'the app is not told yet');
    await page.keyboard.press('Space');
    await soon(() => order(page), 'Kitchen Bath Hall Attic');
    assert.deepEqual(await told(page, 'rooms'), ['kitchen+bath+hall+attic']);
    await soon(() => focused(page), 'Move Hall');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Home');
    await page.keyboard.press('Escape');
    assert.equal(await news(page), 'Hall is back where it was');
    assert.equal(await order(page), 'Kitchen Bath Hall Attic');
    assert.equal((await told(page, 'rooms')).length, 1);
  },
  async 'sort: a drag shows where the row goes and drops it there, both ways'(page) {
    const from = await middle(grip(page, 'Hall'));
    const last = await middle(rows(page).nth(3));
    await dragTo(page, from, last.y);
    const lifted = await middle(rows(page).nth(0));
    assert.ok(Math.abs(lifted.y - last.y) < 3, `the row is under the pointer, ${lifted.y - last.y}`);
    await page.mouse.up();
    await soon(() => order(page), 'Kitchen Bath Attic Hall');
    await settle(page);
    const tops = await rows(page).evaluateAll((all) => all.map((one) => one.style.transform));
    assert.deepEqual(tops, ['', '', '', '']);
    await dragTo(page, await middle(grip(page, 'Hall')), (await middle(rows(page).nth(1))).y);
    await page.mouse.up();
    await soon(() => order(page), 'Kitchen Hall Bath Attic');
    await dragTo(page, await middle(grip(page, 'Kitchen')), last.y);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await settle(page);
    assert.equal(await order(page), 'Kitchen Hall Bath Attic', 'Escape lets go of it');
  },
  async 'sort: without a drag, a press picks up and a press on another handle drops there'(page) {
    await grip(page, 'Attic').click();
    await grip(page, 'Kitchen').click();
    await soon(() => order(page), 'Hall Attic Kitchen Bath');
    await grip(page, 'Hall').click();
    await page.locator('#sort h2').first().click();
    assert.equal(await news(page), 'Hall is back where it was');
  },
  async 'sort: a row that is off keeps its handle, and an app that refuses keeps its order'(page) {
    assert.ok(await grip(page, 'First', 'Fixed first').isDisabled());
    assert.ok(await grip(page, 'Second', 'Order off').isDisabled());
    await grip(page, 'Second', 'Fixed first').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await soon(() => told(page, 'fixed'), ['second+first']);
    await settle(page);
    assert.equal(await order(page, 'Fixed first'), 'First Second');
  },

  // ---- TreeSelect
  async 'tree: it opens at the value, and a press chooses and closes'(page, { name }) {
    const place = field(page, 'Place');
    assert.equal(await place.inputValue(), 'Lyon');
    await openTree(page, 'Place');
    assert.equal(await place.getAttribute('aria-expanded'), 'true');
    assert.equal(await item(page, 'Lyon').getAttribute('aria-selected'), 'true');
    // An open branch holds its children, whose texts are not part of its name.
    await axe(page, `${name} with a tree`, ['label-content-name-mismatch']);
    assert.equal(await tree(page).getAttribute('id'), await place.getAttribute('aria-controls'));
    const [at, under] = [await place.evaluate((el) => el.parentElement.getBoundingClientRect().toJSON()), await page.getByRole('dialog', { name: 'Options' }).boundingBox()];
    assert.ok(Math.abs(at.left - under.x) < 2 && Math.abs(at.width - under.width) < 2 && under.y >= at.bottom, JSON.stringify([at, under]));
    await row(page, 'Moon').click();
    await treeShut(page);
    await shows(page, place, 'Moon');
    assert.deepEqual(await told(page, 'place'), ['moon']);
    await soon(() => focused(page), 'Place');
    await openTree(page, 'Place');
    await row(page, 'Moon').click();
    await treeShut(page);
    await shows(page, place, 'Moon', 'the chosen one again only closes');
    await button(page.locator('#tree'), 'Clear').click();
    await shows(page, place, '');
    assert.equal(await lastTold(page, 'place'), '');
    assert.equal(await focused(page), 'Place');
  },
  async 'tree: keys open it, choose and leave it, and a press on the field closes it again'(page) {
    const place = field(page, 'Place');
    await place.focus();
    await page.keyboard.press('ArrowDown');
    await tree(page).waitFor();
    await soon(() => page.evaluate(() => document.activeElement.getAttribute('role')), 'treeitem');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await treeShut(page);
    await shows(page, place, 'Nice');
    await page.keyboard.press('Enter');
    await tree(page).waitFor();
    await page.keyboard.press('Escape');
    await treeShut(page);
    await soon(() => focused(page), 'Place');
    await openTree(page, 'Place');
    await place.click();
    await treeShut(page);
    await settle(page);
    assert.equal(await tree(page).count(), 0);
  },
  async 'tree: several values keep it open, and only leaves can be asked for'(page) {
    await openTree(page, 'Places');
    await item(page, 'Asia').locator('.fs-check').first().click();
    await soon(() => lastTold(page, 'places'), 'japan');
    await item(page, 'Moon').locator('.fs-check').click();
    await shows(page, field(page, 'Places'), 'Japan, Moon');
    assert.ok(await tree(page).isVisible());
    await page.keyboard.press('Escape');
    await treeShut(page);
    await openTree(page, 'Leaf only');
    await row(page, 'Europe').click();
    await row(page, 'Malta').click();
    await treeShut(page);
    await shows(page, field(page, 'Leaf only'), 'Malta');
    assert.deepEqual(await told(page, 'leaf'), ['malta']);
  },
  async 'tree: off or read-only it does not open, and labelFor names what is not there'(page) {
    const unknown = field(page, 'Unknown');
    assert.equal(await unknown.inputValue(), 'Mars');
    await unknown.click();
    await unknown.press('ArrowDown');
    await settle(page);
    assert.equal(await tree(page).count(), 0);
    assert.ok(await field(page, 'Tree off').isDisabled());
    assert.ok(await page.getByLabel('Off in a field').isDisabled());
  },

  // ---- In a form
  async 'form: a Field names, requires and sends each one, and a reset brings the start back'(page) {
    assert.deepEqual(await entries(page), ['date=', 'message=hello', 'home=moon', 'last=']);
    await button(page, 'Send').click();
    await page.getByText('This field is required.').nth(1).waitFor();
    assert.deepEqual(await told(page, 'form'), []);
    const date = page.getByLabel('Date');
    await date.focus();
    await date.pressSequentially('2026');
    await button(page, 'Send').click();
    await page.getByText('Use the requested format.').first().waitFor();
    await date.focus();
    await date.press('End');
    await date.pressSequentially('1231');
    await shows(page, date, '2026-12-31');
    await page.getByLabel('Where').click();
    await tree(page).waitFor();
    await item(page, 'Moon').locator('.fs-check').click();
    await page.keyboard.press('Escape');
    await treeShut(page);
    await button(page, 'Send').click();
    await soon(() => told(page, 'form'), ['date=2026-12-31&message=hello&where=moon&home=moon&last=']);
    await page.getByLabel('Home').click();
    await tree(page).waitFor();
    await row(page, 'Asia').click();
    await treeShut(page);
    await shows(page, page.getByLabel('Home'), 'Asia');
    await button(page, 'Reset').click();
    await soon(() => entries(page), ['date=', 'message=hello', 'home=moon', 'last=']);
    await shows(page, page.getByLabel('Home'), 'Moon');
    await shows(page, page.getByLabel('Where'), '');
  },

  async 'taking the page away leaves nothing behind'(page) {
    await box(page, 'Note').focus();
    await page.keyboard.type('@');
    await list(page).waitFor();
    await page.evaluate(() => window.demo.unmount());
    await settle(page);
    assert.equal(await page.locator('.fs-mention-list,.fs-popover,.fs-store').count(), 0);
  },
};
