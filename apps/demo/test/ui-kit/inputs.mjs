// Scenarios of ui-inputs-<framework>.html.
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { composedEnter, drop, file, lastTold, paste, soon, told, translate } from '../ui-kit-inputs-page.mjs';
import { settle } from '../ui-basics-page.mjs';

const button = (where, name) => where.getByRole('button', { name, exact: true });
const box = (where, name) => where.getByRole('textbox', { name, exact: true });
const number = (page, name) => page.locator('#number').getByLabel(name, { exact: true });
const thumb = (where, name) => where.getByRole('slider', { name, exact: true });
const says = (slider) => slider.getAttribute('aria-valuetext');
const paste1 = async (page, field, text) => {
  await field.focus();
  // What the page does not take over, the browser puts in.
  if (!(await paste(field, { text }))) await page.keyboard.insertText(text);
};

// ---- TagsInput
const tagBox = (page, name) => box(page, name).locator('xpath=..');
const tags = (page, name) => tagBox(page, name).getByRole('listitem').allTextContents();
const said = (page, name) => tagBox(page, name).getByRole('status').textContent();

// ---- The form
const form = (page) => page.getByRole('form', { name: 'Everything' });
const entries = (page) => form(page).evaluate((el) => [...new FormData(el)].map(([name, value]) => `${name}=${typeof value === 'string' ? value : value.name}`));
const STARTS = ['between=20', 'between=80', 'topics=news'];

// ---- FileUpload
const uploads = (page) => page.locator('#files');
const input = (page, at) => uploads(page).locator('input[type=file]').nth(at);
const picked = (page) => uploads(page).getByRole('button', { name: /^Remove / }).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label').slice(7)));

// ---- ColorPicker
const colorButton = (page, name) => page.getByRole('group', { name, exact: true }).getByRole('button', { name: /^Color: / });
const accent = (page) => colorButton(page, 'Accent');
const panel = (page) => page.getByRole('dialog', { name: 'Color', exact: true });
const openColor = async (page, trigger = accent(page)) => {
  await trigger.click();
  await panel(page).waitFor();
  await settle(page);
};
const closeColor = async (page) => {
  await page.keyboard.press('Escape');
  await panel(page).waitFor({ state: 'hidden' });
};

// ---- Slider and Rating
const middle = async (locator) => {
  const at = await locator.boundingBox();
  return { x: at.x + at.width / 2, y: at.y + at.height / 2 };
};
/** Where the thumb stands at the two ends, by keyboard. */
const ends = async (page, slider) => {
  await slider.focus();
  await page.keyboard.press('Home');
  await settle(page);
  const from = await middle(slider);
  await page.keyboard.press('End');
  await settle(page);
  return { from, to: await middle(slider) };
};
const drag = async (page, from, to) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const part of [0.25, 0.5, 0.75, 1]) {
    await page.mouse.move(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part);
    // Moves within one frame may arrive as one.
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
};
const stars = (page, name) => page.getByRole('radiogroup', { name, exact: true });
const star = (page, name, label) => stars(page, name).getByRole('radio', { name: label, exact: true });
const score = (page, name) => stars(page, name).getByRole('radio', { checked: true }).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')).join());

export const SCENARIOS = {
  // ---- In a form
  async 'form: an empty send says what is missing and focuses the first field'(page) {
    await button(page, 'Send').click();
    await soon(() => page.evaluate(() => document.activeElement.labels?.[0]?.textContent.trim().replace(/\W+$/, '')), 'Seats');
    await soon(() => form(page).getByText('This field is required.', { exact: true }).count(), 5, 'seats, login, resume, paint and stars are missing');
    assert.deepEqual(await told(page, 'form'), []);
  },

  async 'form: empty and disabled controls send nothing, filled ones what they show'(page) {
    assert.deepEqual(await entries(page), STARTS);
    await box(form(page), 'Seats').fill('3');
    await box(form(page), 'Login code').click();
    await page.keyboard.type('1234');
    await box(form(page), 'Topics').fill('more');
    await page.keyboard.press('Enter');
    await form(page).locator('input[type=file]').setInputFiles([file('cv.pdf', 'application/pdf')]);
    await openColor(page, form(page).getByRole('button', { name: /Choose a color/ }).first());
    await box(panel(page), 'Color value').fill('#ff0000');
    await page.keyboard.press('Enter');
    await closeColor(page);
    await form(page).getByRole('radio', { name: '4 stars', exact: true }).click();
    await button(page, 'Send').click();
    await soon(() => told(page, 'form'), ['seats=3&between=20&between=80&login=1234&topics=news&topics=more&resume=cv.pdf&paint=#ff0000&stars=4']);
  },

  async 'form: a reset brings the first values back, twice in a row'(page) {
    for (const round of [1, 2]) {
      await box(form(page), 'Seats').fill('3');
      await box(form(page), 'Login code').click();
      await page.keyboard.type('1234');
      await box(form(page), 'Topics').fill('more');
      await page.keyboard.press('Enter');
      await thumb(form(page), 'Minimum').press('ArrowRight');
      await form(page).locator('input[type=file]').setInputFiles([file('cv.pdf', 'application/pdf')]);
      await openColor(page, form(page).getByRole('button', { name: /Choose a color/ }).first());
      await box(panel(page), 'Color value').fill('#ff0000');
      await page.keyboard.press('Enter');
      await closeColor(page);
      await form(page).getByRole('radio', { name: '4 stars', exact: true }).click();
      await soon(async () => (await entries(page)).length, 9, `round ${round}: not all were filled`);
      await button(page, 'Reset').click();
      await soon(() => entries(page), STARTS, `round ${round}`);
      await settle(page);
      assert.deepEqual(await entries(page), STARTS, `round ${round}, a moment later`);
      assert.equal(await form(page).getByRole('button', { name: 'Remove cv.pdf' }).count(), 0);
      assert.equal(await form(page).getByRole('radio', { checked: true }).count(), 0);
      assert.equal(await box(form(page), 'Seats').inputValue(), '');
    }
  },

  async 'form: a disabled field takes its control along'(page) {
    const tag = box(form(page), 'Off in a field');
    assert.ok(await tag.isDisabled());
    assert.equal(await form(page).getByRole('button', { name: 'Remove kept' }).count(), 0, 'its tag can be removed');
    const color = form(page).getByRole('button', { name: /#30a46c/ });
    assert.ok(await color.isDisabled());
    assert.equal(await button(form(page), 'Clear').count(), 0, 'its color can be cleared');
    assert.equal(await page.getByRole('group', { name: 'Color off in a field' }).getAttribute('aria-disabled'), 'true');
  },

  async 'an app that refuses a change keeps its value on screen'(page) {
    const kept = page.locator('#kept');
    const refused = () => told(page, 'refused-value');
    await kept.getByLabel('Kept number', { exact: true }).press('ArrowUp');
    await soon(async () => (await refused()).at(-1), '6');
    await soon(() => kept.getByLabel('Kept number', { exact: true }).inputValue(), '5');
    await thumb(kept, 'Kept slider').press('ArrowRight');
    await soon(async () => (await refused()).at(-1), '31');
    await soon(() => says(thumb(kept, 'Kept slider')), '30');
    await box(kept, 'Kept code').click();
    await page.keyboard.press('End');
    await page.keyboard.type('3');
    await soon(async () => (await refused()).at(-1), '123');
    await soon(() => box(kept, 'Kept code').inputValue(), '12');
    await star(page, 'Kept score', '4 stars').click();
    await soon(async () => (await refused()).at(-1), '4');
    await soon(() => score(page, 'Kept score'), '2 stars');
    await box(kept, 'Kept tags').fill('new');
    await page.keyboard.press('Enter');
    await soon(async () => (await refused()).at(-1), 'kept,new');
    await soon(() => tags(page, 'Kept tags'), ['kept']);
    const color = colorButton(page, 'Kept color');
    await openColor(page, color);
    await panel(page).getByRole('option', { name: 'Red' }).click();
    await soon(async () => (await refused()).at(-1), '#e5484d');
    await settle(page);
    assert.equal(await color.getAttribute('aria-label'), 'Color: #30a46c');
  },

  // ---- TagsInput
  async 'tags: Enter and the separator add one, a duplicate stays in the field'(page) {
    const skills = box(page, 'Skills');
    await skills.click();
    await page.keyboard.type('one,two');
    await page.keyboard.press('Enter');
    await soon(() => tags(page, 'Skills'), ['type', 'color', 'one', 'two']);
    assert.deepEqual(await told(page, 'skills'), ['type+color+one', 'type+color+one+two']);
    assert.equal(await skills.inputValue(), '');
    await page.keyboard.type('one');
    await page.keyboard.press('Enter');
    await soon(() => said(page, 'Skills'), 'one is already there');
    assert.equal(await skills.inputValue(), 'one');
    assert.equal((await told(page, 'skills')).length, 2);
  },

  async 'tags: a pasted list is split, and what does not fit stays'(page) {
    await paste1(page, box(page, 'Skills'), 'a, b\nc,type');
    await soon(() => tags(page, 'Skills'), ['type', 'color', 'a', 'b', 'c']);
    assert.equal(await box(page, 'Skills').inputValue(), 'type');
    assert.equal((await told(page, 'skills')).length, 1, 'a paste is one change');
    await paste1(page, box(page, 'Three at most'), 'a;b c;d');
    await soon(() => tags(page, 'Three at most'), ['a', 'b', 'c']);
    assert.match(await said(page, 'Three at most'), /No more than 3/);
    assert.equal(await box(page, 'Three at most').inputValue(), 'd');
  },

  async 'tags: a check of the app refuses one or writes it its way'(page) {
    const letters = box(page, 'Letters only');
    await letters.click();
    await page.keyboard.type('R2');
    await page.keyboard.press('Enter');
    await soon(() => said(page, 'Letters only'), 'R2 is not allowed');
    assert.deepEqual(await tags(page, 'Letters only'), []);
    await letters.fill('Loud');
    await page.keyboard.press('Enter');
    await letters.fill('Loud');
    await page.keyboard.press('Enter');
    await soon(() => tags(page, 'Letters only'), ['loud', 'loud'], 'lower case, and twice where that is allowed');
  },

  async 'tags: leaving the field adds what was typed, unless told not to'(page) {
    await box(page, 'Skills').fill('typed');
    await page.keyboard.press('Tab');
    await soon(() => tags(page, 'Skills'), ['type', 'color', 'typed']);
    await box(page, 'Letters only').fill('half');
    await page.keyboard.press('Tab');
    await settle(page);
    assert.deepEqual(await tags(page, 'Letters only'), []);
    assert.equal(await box(page, 'Letters only').inputValue(), 'half');
  },

  async 'tags: Backspace and the arrows walk and remove by keyboard'(page) {
    const at = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
    const skills = box(page, 'Skills');
    await skills.fill('one');
    await page.keyboard.press('Enter');
    await soon(() => tags(page, 'Skills'), ['type', 'color', 'one']);
    await page.keyboard.press('ArrowLeft');
    await soon(at, 'Remove one');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await soon(at, 'Remove type');
    await page.keyboard.press('Delete');
    await soon(() => tags(page, 'Skills'), ['color', 'one']);
    await soon(at, 'Remove color', 'the focus was lost');
    await page.keyboard.press('End');
    await soon(at, 'Skills');
    await page.keyboard.press('Backspace');
    await soon(() => tags(page, 'Skills'), ['color']);
    assert.equal(await at(), 'Skills');
  },

  async 'tags: a key right after a removal decides where the focus goes'(page) {
    const at = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
    await button(tagBox(page, 'Skills'), 'Remove type').focus();
    // Both in one task, before the page can draw.
    await page.evaluate(() => {
      for (const key of ['Delete', 'End']) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    });
    await soon(() => tags(page, 'Skills'), ['color']);
    await settle(page);
    assert.equal(await at(), 'Skills');
  },

  async 'tags: the Enter that ends a composition adds none'(page, { browserName }) {
    const skills = box(page, 'Skills');
    await skills.fill('ka');
    await composedEnter(skills);
    await settle(page);
    assert.deepEqual(await told(page, 'skills'), []);
    if (browserName === 'chromium') {
      await skills.fill('');
      const keys = await page.context().newCDPSession(page);
      await keys.send('Input.imeSetComposition', { text: '한', selectionStart: 1, selectionEnd: 1 });
      await keys.send('Input.dispatchKeyEvent', { type: 'keyDown', windowsVirtualKeyCode: 229, key: 'Enter' });
      await keys.send('Input.insertText', { text: '한' });
      assert.deepEqual(await told(page, 'skills'), []);
      assert.equal(await skills.inputValue(), '한');
    }
    await page.keyboard.press('Enter');
    await soon(async () => (await told(page, 'skills')).length, 1, 'the next Enter added none');
  },

  async 'tags: a comma right after a composition ends the tag'(page) {
    const skills = box(page, 'Skills');
    await skills.fill('ka');
    await composedEnter(skills);
    await page.keyboard.insertText(',');
    await soon(() => told(page, 'skills'), ['type+color+ka']);
    assert.equal(await skills.inputValue(), '');
  },

  async 'tags: another window in front adds no half typed tag'(page) {
    const skills = box(page, 'Skills');
    await skills.click();
    await page.keyboard.type('hal');
    await skills.evaluate((el) => el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    await settle(page);
    assert.deepEqual(await told(page, 'skills'), []);
    assert.equal(await skills.inputValue(), 'hal');
    await page.keyboard.press('Tab');
    await soon(() => told(page, 'skills'), ['type+color+hal'], 'leaving the field adds it');
  },

  async 'tags: a tag typed twice shows which one is there already'(page) {
    const skills = box(page, 'Skills');
    const looks = () => tagBox(page, 'Skills').getByRole('listitem').evaluateAll((all) => all.map((one) => getComputedStyle(one).backgroundColor));
    const [plain] = await looks();
    // `new` is added and the list is drawn again; the mark has to stay on `color`.
    await paste1(page, skills, 'new,color');
    await soon(() => tags(page, 'Skills'), ['type', 'color', 'new']);
    await soon(async () => (await looks()).map((one) => one !== plain), [false, true, false]);
    await page.keyboard.type('s');
    await soon(async () => (await looks()).every((one) => one === plain), true, 'the mark outlived the edit');
  },

  async 'tags: the buttons remove one or all, and leave the typed text alone'(page) {
    const skills = box(page, 'Skills');
    await skills.fill('typing');
    await button(tagBox(page, 'Skills'), 'Remove type').click();
    await soon(() => tags(page, 'Skills'), ['color']);
    assert.equal(await skills.inputValue(), 'typing');
    await button(tagBox(page, 'Skills'), 'Clear all').click();
    await soon(() => lastTold(page, 'skills'), '');
    await soon(() => tags(page, 'Skills'), []);
    assert.ok(await skills.evaluate((el) => el === document.activeElement));
    assert.equal(await button(tagBox(page, 'Skills'), 'Clear all').count(), 0);
    for (const name of ['Fixed tags', 'Tags off']) assert.equal(await tagBox(page, name).getByRole('button').count(), 0, name);
  },

  // ---- FileUpload
  async 'files: every reason for a refusal is said and reported'(page) {
    await input(page, 0).setInputFiles([file('ok.txt', 'text/plain'), file('big.txt', 'text/plain', 200_000), file('bad.zip', 'application/zip'), file('empty.txt', 'text/plain', 0), file('draft.txt', 'text/plain')]);
    await soon(() => told(page, 'refused'), ['file-too-large+file-type+file-too-small+Finish the draft first.']);
    for (const text of ['big.txt: Larger than 100 kB.', 'bad.zip: This type is not accepted. Use image/*,.pdf,.txt,.csv.', 'empty.txt: Smaller than 1 byte.', 'draft.txt: Finish the draft first.']) await uploads(page).getByText(text).waitFor();
    assert.equal(await lastTold(page, 'files'), 'logo.svg+plan.pdf+notes.txt+waiting.csv+ok.txt');
    await input(page, 0).setInputFiles([file('six.txt', 'text/plain'), file('seven.txt', 'text/plain')]);
    await soon(() => lastTold(page, 'refused'), 'too-many-files');
    await uploads(page).getByText('seven.txt: No more than 6 files.').waitFor();
    assert.equal(await uploads(page).getByText(/^big\.txt: /).count(), 0, 'an old refusal stayed');
  },

  async 'files: the same file again is left out, and it says so'(page) {
    const zone = uploads(page).getByText(/^Drop/).first();
    const twice = { ...file('twice.txt', 'text/plain'), lastModified: 1000 };
    await drop(zone, [twice, twice]);
    await soon(() => lastTold(page, 'files'), 'logo.svg+plan.pdf+notes.txt+waiting.csv+twice.txt');
    await soon(() => told(page, 'refused'), ['duplicate-file'], 'twice in one drop');
    await drop(zone, [twice]);
    await soon(() => told(page, 'refused'), ['duplicate-file', 'duplicate-file'], 'in a second drop');
    await uploads(page).getByText('twice.txt: This file is already there.').waitFor();
    await drop(zone, [{ ...twice, lastModified: 2000 }]);
    await soon(() => lastTold(page, 'files'), 'logo.svg+plan.pdf+notes.txt+waiting.csv+twice.txt+twice.txt', 'a later version is another file');
  },

  async 'files: one is removed, and without multiple a new one takes the place'(page) {
    await button(page, 'Remove plan.pdf').click();
    await soon(() => told(page, 'files'), ['logo.svg+notes.txt+waiting.csv']);
    await soon(() => picked(page), ['logo.svg', 'notes.txt', 'waiting.csv']);
    assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'the focus was lost');
    for (const name of ['a.png', 'b.png']) await input(page, 1).setInputFiles([file(name, 'image/png')]);
    await button(page, 'Remove b.png').waitFor();
    assert.equal(await button(page, 'Remove a.png').count(), 0);
  },

  async 'files: pictures show themselves, and how the upload stands shows too'(page) {
    const row = (name) => uploads(page).getByRole('listitem').filter({ hasText: name });
    await soon(() => row('logo.svg').locator('img').evaluate((el) => el.naturalWidth > 0), true, 'no preview');
    assert.equal(await row('plan.pdf').locator('img').count(), 0);
    assert.match(await row('logo.svg').textContent(), /Uploaded/);
    assert.match(await row('notes.txt').textContent(), /The connection was lost\./);
    const bar = page.getByRole('progressbar', { name: 'Uploading plan.pdf' });
    assert.equal(await bar.evaluate((el) => Number(el.getAttribute('aria-valuenow') ?? el.value)), 40);
  },

  async 'files: a real drag and drop brings them in'(page, { browserName }) {
    const zone = uploads(page).getByText(/^Drop/).first();
    if (browserName !== 'chromium') await drop(zone, [file('dropped.txt', 'text/plain')]);
    else {
      const folder = mkdtempSync(join(tmpdir(), 'fs-drop-'));
      try {
        writeFileSync(join(folder, 'dropped.txt'), 'a');
        await zone.scrollIntoViewIfNeeded();
        const at = await middle(zone);
        const pointer = await page.context().newCDPSession(page);
        for (const type of ['dragEnter', 'dragOver', 'drop']) await pointer.send('Input.dispatchDragEvent', { type, ...at, data: { items: [], files: [join(folder, 'dropped.txt')], dragOperationsMask: 1 } });
        await soon(async () => (await told(page, 'files')).length, 1);
      } finally {
        rmSync(folder, { recursive: true });
      }
    }
    await soon(() => told(page, 'files'), ['logo.svg+plan.pdf+notes.txt+waiting.csv+dropped.txt']);
    await drop(uploads(page).getByRole('button', { name: 'Files off' }), [file('late.txt', 'text/plain')]);
    await settle(page);
    assert.equal(await button(page, 'Remove late.txt').count(), 0, 'a disabled one took a file');
  },

  // ---- ColorPicker
  async 'color: a swatch, a typed color and the keys change it'(page) {
    await openColor(page);
    await panel(page).getByRole('option', { name: 'Red' }).click();
    await soon(() => lastTold(page, 'accent'), '#e5484d');
    await soon(() => accent(page).getAttribute('aria-label'), 'Color: #e5484d');
    const text = box(panel(page), 'Color value');
    await text.fill('green');
    await page.keyboard.press('Enter');
    await soon(() => lastTold(page, 'accent'), '#008000');
    assert.equal(await lastTold(page, 'accent-end'), '#008000');
    await text.fill('no color');
    await page.keyboard.press('Enter');
    await settle(page);
    assert.equal(await lastTold(page, 'accent'), '#008000', 'a wrong text changed it');
    const before = (await told(page, 'accent')).length;
    await thumb(panel(page), 'Hue').press('ArrowRight');
    await soon(async () => (await told(page, 'accent')).length > before, true, 'the hue key did nothing');
    const hue = await lastTold(page, 'accent');
    assert.match(hue, /^#[0-9a-f]{6}$/);
    await thumb(panel(page), 'Saturation and brightness').press('ArrowLeft');
    await soon(async () => (await lastTold(page, 'accent')) !== hue, true, 'the area key did nothing');
  },

  async 'color: Escape closes it and the focus goes back'(page) {
    await accent(page).focus();
    await page.keyboard.press('Enter');
    await panel(page).waitFor();
    await soon(() => panel(page).evaluate((el) => el.contains(document.activeElement)), true, 'the focus did not go in');
    await closeColor(page);
    await soon(() => accent(page).evaluate((el) => el === document.activeElement), true);
    await openColor(page);
    await page.mouse.click(4, 4);
    await panel(page).waitFor({ state: 'hidden' });
  },

  async 'color: cleared means none, and any first pick counts'(page) {
    const clear = button(page.locator('#color'), 'Clear');
    await clear.click();
    await soon(() => told(page, 'accent'), ['null']);
    assert.deepEqual(await told(page, 'accent-end'), ['null']);
    await soon(() => accent(page).getAttribute('aria-label'), 'Color: Choose a color');
    assert.equal(await clear.count(), 0);
    await openColor(page);
    await panel(page).getByRole('option', { name: 'Blue' }).click();
    await soon(() => lastTold(page, 'accent'), '#0091ff');
  },

  async 'color: read only and disabled ones do not change'(page) {
    const fixed = colorButton(page, 'Fixed color');
    assert.ok(await colorButton(page, 'Color off').isDisabled());
    await openColor(page, fixed);
    await thumb(panel(page), 'Hue').press('ArrowRight');
    await settle(page);
    assert.equal(await fixed.getAttribute('aria-label'), 'Color: #30a46c');
  },

  // ---- Slider
  async 'slider: a drag reports while it moves and once when it ends'(page) {
    const volume = thumb(page, 'Volume');
    await volume.scrollIntoViewIfNeeded();
    const { from, to } = await ends(page, volume);
    const before = (await told(page, 'volume-end')).length;
    await drag(page, to, { x: from.x + (to.x - from.x) / 4, y: from.y });
    await soon(() => says(volume), '25');
    assert.equal((await told(page, 'volume-end')).length, before, 'ended while it is held');
    // A slow machine joins moves, so which steps it saw differs.
    assert.ok((await told(page, 'volume')).some((one) => one > 25 && one < 100), 'nothing reported on the way');
    await page.mouse.up();
    await soon(async () => (await told(page, 'volume-end')).slice(before), ['25']);
    await page.mouse.click(from.x + (to.x - from.x) * 0.75, from.y);
    await soon(() => says(volume), '75', 'a press on the track did not move it');
  },

  async 'slider: the keys step, jump and stop at the ends'(page) {
    const warmth = thumb(page, 'Warmth');
    const after = async (key, text) => {
      await warmth.press(key);
      await soon(() => says(warmth), text, key);
    };
    await after('ArrowRight', '21.5 °C');
    await after('ArrowDown', '21 °C');
    await after('PageUp', '26 °C');
    await after('PageDown', '21 °C');
    await after('Home', '10 °C');
    await after('ArrowLeft', '10 °C');
    await after('End', '30 °C');
    await thumb(page, 'Fixed slider').press('ArrowRight');
    await settle(page);
    assert.equal(await says(thumb(page, 'Fixed slider')), '30');
    assert.ok(await thumb(page, 'Slider off').isDisabled());
  },

  async 'slider: a vertical one goes up with the pointer and the keys'(page) {
    const depth = thumb(page, 'Depth');
    await depth.scrollIntoViewIfNeeded();
    assert.equal(await depth.getAttribute('aria-orientation'), 'vertical');
    await depth.press('ArrowUp');
    await soon(() => says(depth), '31');
    const { from, to } = await ends(page, depth);
    assert.ok(from.y > to.y + 40, 'its end is not above its start');
    await drag(page, to, { x: to.x, y: to.y + (from.y - to.y) / 2 });
    await page.mouse.up();
    await soon(async () => Math.abs(Number(await says(depth)) - 50) <= 1, true);
  },

  async 'slider: the thumbs of a range have names, stay in order and apart'(page) {
    const budget = page.getByRole('group', { name: 'Budget', exact: true });
    const [low, high] = [thumb(budget, 'Minimum'), thumb(budget, 'Maximum')];
    assert.deepEqual([await says(low), await says(high)], ['€20.00', '€60.00']);
    await low.press('End');
    await soon(() => lastTold(page, 'budget'), '50+60', 'two steps of five stay between them');
    await high.press('ArrowLeft');
    await settle(page);
    assert.equal(await lastTold(page, 'budget'), '50+60');
    await high.press('ArrowRight');
    await soon(() => lastTold(page, 'budget-end'), '50+65');
    const hours = page.getByRole('group', { name: 'Hours', exact: true });
    assert.equal(await says(thumb(hours, 'Earliest hour')), '8');
    assert.equal(await page.getByRole('group', { name: 'Dates', exact: true }).getByRole('slider').count(), 3);
  },

  async 'slider and tags: right to left turns the arrows around'(page) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await thumb(page, 'Volume').press('ArrowLeft');
    await soon(() => says(thumb(page, 'Volume')), '41');
    await box(page, 'Skills').press('ArrowRight');
    await soon(() => page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Remove color');
  },

  // ---- NumberInput
  async 'number: a typed number goes back between the limits when focus leaves'(page) {
    const guests = number(page, 'Guests');
    await guests.fill('99');
    await page.keyboard.press('Tab');
    await soon(() => guests.inputValue(), '12');
    await soon(() => lastTold(page, 'guests-end'), '12');
    const seats = box(form(page), 'Seats');
    await seats.fill('0');
    await page.keyboard.press('Tab');
    await soon(() => seats.inputValue(), '1');
    await guests.fill('');
    await page.keyboard.press('Tab');
    await soon(() => lastTold(page, 'guests'), 'null');
    assert.equal(await guests.inputValue(), '');
    await guests.click();
    await page.keyboard.type('a7b');
    await page.keyboard.press('Tab');
    await soon(() => lastTold(page, 'guests'), '7');
  },

  async 'number: the press that changes what was typed does not send the form'(page) {
    const seats = box(form(page), 'Seats');
    const error = (text) => soon(() => form(page).getByText(text, { exact: true }).count(), 1, text);
    await seats.fill('0');
    await page.keyboard.press('Enter');
    await error('Must be 1 or more.');
    assert.equal(await seats.inputValue(), '1');
    await seats.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('1,5');
    await button(page, 'Send').click();
    await error('Enter a valid value.');
    assert.equal(await seats.inputValue(), '', 'not 15');
    await button(page, 'Send').click();
    await soon(() => form(page).getByText('Enter a valid value.', { exact: true }).count(), 0, 'the next press is another matter');
    await seats.fill('1,500');
    await page.keyboard.press('Tab');
    await soon(async () => (await entries(page)).find((one) => one.startsWith('seats')), 'seats=1500');
  },

  async 'number: without a step the typed number stays, and a press adds one'(page) {
    const cost = number(page, 'Cost');
    const start = await cost.inputValue();
    await cost.fill('19.99');
    await page.keyboard.press('Tab');
    await soon(() => cost.inputValue(), start.replace('20.00', '19.99'));
    assert.deepEqual([await lastTold(page, 'cost'), await lastTold(page, 'cost-end')], ['19.99', '19.99']);
    await cost.press('ArrowUp');
    await soon(() => lastTold(page, 'cost'), '20', 'the keys go to the next whole number');
    await cost.press('ArrowUp');
    await soon(() => lastTold(page, 'cost'), '21');
    await cost.fill('80');
    await page.keyboard.press('Tab');
    await soon(() => lastTold(page, 'cost'), '50', 'the limit still holds');
    const weight = number(page, 'Weight');
    await weight.fill('2.34567');
    await page.keyboard.press('Tab');
    await settle(page);
    assert.equal(await weight.inputValue(), '2.34567', 'without a format every digit shows');
    const price = number(page, 'Price');
    await price.fill('3,7');
    await page.keyboard.press('Tab');
    await soon(async () => (await price.inputValue()).startsWith('3,50'), true, 'a step of the app still rounds');
  },

  async 'number: the keys step, by more with Page Up, and stop at the limit'(page) {
    const guests = number(page, 'Guests');
    await guests.press('ArrowUp');
    await soon(() => lastTold(page, 'guests'), '3');
    await guests.press('ArrowDown');
    await soon(() => lastTold(page, 'guests'), '2');
    await guests.press('PageUp');
    await soon(() => lastTold(page, 'guests'), '12');
    await guests.press('ArrowUp');
    await settle(page);
    assert.equal(await guests.inputValue(), '12');
    await number(page, 'Fixed number').press('ArrowUp');
    await settle(page);
    assert.equal(await number(page, 'Fixed number').inputValue(), '7');
  },

  async 'number: a held button goes on, and ends once'(page) {
    const more = page.locator('#number').getByRole('button', { name: 'Increase', exact: true }).first();
    await more.scrollIntoViewIfNeeded();
    const at = await middle(more);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await soon(async () => (await told(page, 'guests')).length >= 4, true, 'it stopped after the first step');
    assert.deepEqual(await told(page, 'guests-end'), []);
    await page.mouse.up();
    await soon(async () => (await told(page, 'guests-end')).length, 1);
    const all = await told(page, 'guests');
    await page.waitForTimeout(300); // longer than a step of a held button
    assert.deepEqual(await told(page, 'guests'), all, 'it went on after the button was let go');
    assert.deepEqual(all, all.map((_, i) => String(3 + i)));
    const plus = page.locator('#number').getByRole('button', { name: 'Plus', exact: true });
    await plus.click();
    await soon(() => number(page, 'Copies').inputValue(), '2');
  },

  async 'number: the wheel steps only where asked for, and only in focus'(page) {
    const wheel = async (name) => {
      await number(page, name).hover();
      await page.mouse.wheel(0, -100);
      await page.waitForTimeout(150); // a wheel answers later than the call
    };
    await wheel('Discount');
    assert.equal(await number(page, 'Discount').inputValue(), '25%');
    await number(page, 'Guests').focus();
    await wheel('Guests');
    assert.equal(await number(page, 'Guests').inputValue(), '2');
    await number(page, 'Discount').focus();
    await wheel('Discount');
    await soon(() => number(page, 'Discount').inputValue(), '30%');
  },

  async 'number: is typed and shown the way its language writes it'(page) {
    const price = number(page, 'Price');
    const plain = async () => (await price.inputValue()).replace(/\s/g, ' ');
    assert.equal(await plain(), '1.234,50 €');
    for (const [typed, want] of [['12,5', '12,50 €'], ['2.000,5', '2.000,50 €'], ['3.000', '3.000,00 €']]) {
      await price.click();
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type(typed);
      await page.keyboard.press('Tab');
      await soon(plain, want, typed);
    }
    const discount = number(page, 'Discount');
    await discount.fill('40');
    await page.keyboard.press('Tab');
    await soon(() => discount.inputValue(), '40%');
    assert.equal(await number(page, 'Year').inputValue(), '2026');
  },

  // ---- OtpInput
  async 'code: takes only its characters and tells when it is full'(page) {
    const code = box(page, 'Code');
    await code.click();
    await page.keyboard.type('12a345');
    await soon(() => lastTold(page, 'code'), '12345');
    assert.deepEqual(await told(page, 'code-full'), []);
    await page.keyboard.type('6');
    await soon(() => told(page, 'code-full'), ['123456']);
    await page.keyboard.press('Backspace');
    await soon(() => lastTold(page, 'code'), '12345');
    assert.equal(await code.getAttribute('autocomplete'), 'one-time-code');
    await box(page, 'Letters').click();
    await page.keyboard.type('a1b');
    await soon(() => box(page, 'Letters').inputValue(), 'ab');
    await box(page, 'Hex').click();
    await page.keyboard.press('End');
    await page.keyboard.type('g0');
    await soon(() => box(page, 'Hex').inputValue(), 'ff0');
  },

  async 'code: a pasted code loses its signs and fills the boxes'(page) {
    await paste1(page, box(page, 'Code'), '12-34 56');
    await soon(() => told(page, 'code-full'), ['123456']);
    await soon(() => box(page, 'Code').inputValue(), '123456');
    assert.equal((await box(page, 'Code').locator('xpath=ancestor::*[contains(., "1")][1]').textContent()).replace(/\s/g, ''), '123456');
    const pin = box(page, 'Pin').locator('xpath=ancestor::*[contains(., "•")][1]');
    assert.equal((await pin.textContent()).replace(/\s/g, ''), '••', 'a masked code shows');
  },

  // ---- Rating
  async 'rating: a press picks, the same press again clears'(page) {
    await star(page, 'Score', '3 stars').click();
    await soon(() => score(page, 'Score'), '3 stars');
    await star(page, 'Score', '3 stars').click();
    await soon(() => told(page, 'score'), ['3', 'null']);
    await soon(() => score(page, 'Score'), '');
    await star(page, 'Hearts', '2 sur 3').click();
    await settle(page);
    assert.equal(await score(page, 'Hearts'), '2 sur 3', 'one that is not clearable was cleared');
  },

  async 'rating: the arrows change it, and Tab stops once'(page) {
    await star(page, 'Score', '2 stars').click();
    await page.keyboard.press('ArrowRight');
    await soon(() => told(page, 'score'), ['2', '3']);
    await page.keyboard.press('ArrowLeft');
    await soon(() => lastTold(page, 'score'), '2');
    await page.keyboard.press('Tab');
    assert.equal(await stars(page, 'Score').evaluate((el) => el.contains(document.activeElement)), false, 'Tab stops at every star');
  },

  async 'rating: half steps by pointer and by key'(page) {
    assert.equal(await score(page, 'Half steps'), '3.5 stars');
    const whole = await star(page, 'Half steps', '2 stars').boundingBox();
    // The two halves share a star: the left one stands just before the right one.
    await page.mouse.click(whole.x - whole.width / 2, whole.y + whole.height / 2);
    await soon(() => score(page, 'Half steps'), '1.5 stars');
    await page.mouse.click(whole.x + whole.width / 2, whole.y + whole.height / 2);
    await soon(() => score(page, 'Half steps'), '2 stars');
    await page.keyboard.press('ArrowRight');
    await soon(() => score(page, 'Half steps'), '2.5 stars');
  },

  async 'rating: read only is one picture with its score, disabled cannot be pressed'(page) {
    assert.equal(await page.getByRole('img', { name: 'Average, 4.2 out of 5 stars', exact: true }).count(), 1, 'its name and its score');
    assert.ok(await star(page, 'Rating off', '3 stars').isDisabled());
  },

  async 'focus() of the element a ref holds reaches the control'(page, { fw }) {
    if (fw !== 'react') return 'only React hands out the element of these';
    for (const kind of ['.fs-slider', '.fs-otp', '.fs-rating', '.fs-color']) {
      const reached = await page.locator(kind).first().evaluate((el) => {
        el.focus();
        return el !== document.activeElement && el.contains(document.activeElement);
      });
      assert.ok(reached, kind);
    }
  },

  async 'a page the browser translated goes on working'(page) {
    await translate(page);
    const skills = box(page, 'Skills');
    await skills.fill('one');
    await page.keyboard.press('Enter');
    await soon(() => tags(page, 'Skills'), ['type', 'color', 'one']);
    await thumb(page, 'Volume').press('ArrowRight');
    await soon(() => lastTold(page, 'volume'), '41');
    // By keys: Firefox takes `fill` as a composition and tells of it twice in one task, before the app can draw.
    await box(page, 'Code').pressSequentially('123456');
    await soon(() => told(page, 'code-full'), ['123456']);
    await input(page, 0).setInputFiles([file('bad.zip', 'application/zip')]);
    await uploads(page).getByText(/^bad\.zip: /).waitFor();
    await button(page, 'Remove plan.pdf').click();
    await soon(() => lastTold(page, 'files'), 'logo.svg+notes.txt+waiting.csv');
    await button(page.locator('#color'), 'Clear').click();
    await soon(() => told(page, 'accent'), ['null']);
    await button(page, 'Send').click();
    await soon(() => page.evaluate(() => document.activeElement.tagName), 'INPUT');
    await button(page, 'Reset').click();
    await settle(page);
  },
};
