// A phone number, a signature and a QR code made with other libraries (src/outside/), on the strict policy of
// ui-kit-suite.mjs, Trusted Types included.
import assert from 'node:assert/strict';
import { becomes, described, focused, reported } from '../ui-kit-page.mjs';

const number = (page) => page.getByRole('textbox', { name: 'Number' });
const country = (page) => page.getByRole('combobox', { name: 'Country' });
const name = (page) => page.getByRole('textbox', { name: 'Signature' });
const button = (page, text) => page.getByRole('button', { name: text, exact: true });
const status = (page) => page.locator('.signature [role=status]').textContent();
const sent = async (page) => (await reported(page)).filter((one) => one.startsWith('sent=')).map((one) => JSON.parse(one.slice(5)));
/** What the form would send. Empty for nothing. */
const value = (page, key) => page.evaluate((key) => new FormData(document.querySelector('[aria-label=Receipt]')).get(key) ?? '', key);

async function stroke(page, from = 0.2) {
  const box = await page.locator('.signature canvas').boundingBox();
  const at = (x, y) => page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 6 });
  await at(from, 0.3);
  await page.mouse.down();
  await at(from + 0.2, 0.7);
  await at(from + 0.4, 0.3);
  await page.mouse.up();
}
/** Where the ink is, as parts of the pad: left, right, top, bottom. */
const ink = (page) => page.locator('.signature canvas').evaluate((canvas) => {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  let [left, right, top, bottom] = [width, 0, height, 0];
  for (let at = 3; at < data.length; at += 4) {
    if (data[at] < 128) continue;
    const x = ((at - 3) / 4) % width;
    const y = Math.floor((at - 3) / 4 / width);
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  }
  return right ? [left / width, right / width, top / height, bottom / height].map((part) => Math.round(part * 50) / 50) : [];
});

export const SCENARIOS = {
  async 'phone: the number shapes itself while typed, and the form sends one E.164 text'(page) {
    await number(page).click();
    await page.keyboard.type('01012345678');
    await becomes(() => number(page).inputValue(), '010-1234-5678');
    await becomes(() => value(page, 'phone'), '+821012345678');
    await name(page).fill('Ada Lane');
    await button(page, 'Send').click();
    await becomes(async () => (await sent(page)).map((one) => [Object.keys(one).sort(), one.phone]), [[['phone', 'signature'], '+821012345678']]);
  },

  async 'phone: a digit put in the middle keeps the caret, and the caret keys work'(page) {
    await number(page).click();
    await page.keyboard.type('0101234567');
    // Home does not move the caret in Firefox and Safari on a Mac.
    await number(page).evaluate((el) => el.setSelectionRange(0, 0));
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowRight');
    await page.keyboard.type('99');
    await becomes(async () => (await number(page).inputValue()).replace(/\D/g, ''), '010991234567');
    assert.equal(await number(page).evaluate((el) => el.value.slice(0, el.selectionStart).replace(/\D/g, '')), '01099');
  },

  async 'phone: a country is found by name, code and letters, and is told in words'(page) {
    for (const [typed, found] of [['germ', 'Germany (DE) +49'], ['+81', 'Japan (JP) +81'], ['(FR)', 'France (FR) +33']]) {
      await country(page).click();
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.type(typed);
      await becomes(() => page.getByRole('option').first().textContent().then((text) => text.trim()), found);
      await page.keyboard.press('Enter');
      await becomes(() => country(page).inputValue(), found);
    }
  },

  async 'phone: a number pasted with its plus sets the country'(page) {
    await number(page).fill('+44 20 7946 0958');
    await becomes(() => country(page).inputValue(), 'United Kingdom (GB) +44');
    await becomes(() => value(page, 'phone'), '+442079460958');
  },

  async 'phone: half a number is refused at the box, and a reset empties it'(page) {
    await number(page).fill('0101');
    await name(page).fill('Ada');
    await button(page, 'Send').click();
    await becomes(() => focused(number(page)), true);
    await becomes(() => described(number(page)), ['Enter the whole phone number.']);
    assert.deepEqual(await sent(page), []);
    await button(page, 'Reset').click();
    await becomes(() => number(page).inputValue(), '');
    await becomes(() => value(page, 'phone'), '');
    await becomes(() => name(page).inputValue(), '');
    await becomes(() => value(page, 'signature'), '');
  },

  async 'signature: drawn strokes are the value, undo takes one back, clear takes all'(page) {
    await stroke(page);
    await becomes(() => status(page), 'Drawn, 1 stroke.');
    const one = await value(page, 'signature');
    assert.match(one, /^<svg [^]*<path/);
    await stroke(page, 0.5);
    await becomes(() => status(page), 'Drawn, 2 strokes.');
    await button(page, 'Undo stroke').focus();
    await page.keyboard.press('Enter');
    await becomes(() => status(page), 'Drawn, 1 stroke.');
    await becomes(() => value(page, 'signature'), one);
    await button(page, 'Clear').click();
    await becomes(() => status(page), 'Nothing signed yet.');
    await becomes(() => value(page, 'signature'), '');
    assert.deepEqual(await ink(page), []);
    await becomes(() => focused(button(page, 'Clear')), true);
  },

  async 'signature: a window of another size keeps all strokes, at their place'(page) {
    await stroke(page, 0.5);
    const before = await ink(page);
    assert.ok(before[1] > 0.85, String(before));
    await page.setViewportSize({ width: 390, height: 844 });
    await becomes(() => page.locator('.signature canvas').evaluate((el) => Math.abs(el.width - el.clientWidth * devicePixelRatio) < 2 && el.clientWidth < 380), true);
    const near = (one) => one.every((part, at) => Math.abs(part - before[at]) <= 0.04);
    assert.ok(near(await ink(page)), `${await ink(page)} for ${before}`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await becomes(() => page.locator('.signature canvas').evaluate((el) => el.clientWidth > 500), true);
    await becomes(async () => near(await ink(page)), true);
    assert.equal(await status(page), 'Drawn, 1 stroke.');
  },

  async 'signature: a typed name is one as well, with the keyboard alone, and its text is never markup'(page) {
    await page.locator('.fs-label', { hasText: 'Signature' }).click();
    await becomes(() => focused(name(page)), true);
    assert.equal(await name(page).getAttribute('aria-required'), 'true');
    assert.deepEqual(await described(name(page)), ['Draw in the box, or type your name under it.']);
    await page.keyboard.type('Ada <b>&');
    await becomes(() => status(page), 'Typed: Ada <b>&.');
    await becomes(async () => (await value(page, 'signature')).includes('>Ada &lt;b&gt;&amp;</text>'), true);
    await becomes(() => page.locator('.signature-pad img').evaluate((img) => img.naturalWidth > 0), true);
    await stroke(page);
    await becomes(() => name(page).inputValue(), '');
    await becomes(() => page.locator('.signature-pad img').count(), 0);
    await page.getByText('is not an electronic signature in law').waitFor();
  },

  async 'signature: a required one that is empty is refused at the box for the name'(page) {
    await number(page).fill('01012345678');
    await button(page, 'Send').click();
    await becomes(() => focused(name(page)), true);
    await becomes(async () => (await described(name(page))).includes('This field is required.'), true);
  },

  async 'a form that is turned off takes nothing and sends nothing'(page) {
    await button(page, 'Turn off').click();
    await becomes(() => name(page).isDisabled(), true);
    await becomes(() => number(page).isDisabled(), true);
    await stroke(page);
    assert.equal(await status(page), 'Nothing signed yet.');
    assert.deepEqual([await value(page, 'phone'), await value(page, 'signature')], ['', '']);
  },

  async 'qr: one image with a name and a light ground, beside the address as a link'(page) {
    const image = page.getByRole('img', { name: 'QR code of the address beside it' });
    await becomes(() => image.evaluate((img) => img.naturalWidth > 0), true);
    const corner = await image.evaluate((img) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 160 });
      const pen = canvas.getContext('2d');
      pen.drawImage(img, 0, 0, 160, 160);
      return [...pen.getImageData(2, 2, 1, 1).data];
    });
    assert.deepEqual(corner, [255, 255, 255, 255]);
    const link = page.locator('#qr a');
    assert.equal(await link.getAttribute('href'), 'https://example.com/deliveries/1204');
    const before = await image.getAttribute('src');
    const address = page.getByRole('textbox', { name: 'Address' });
    await address.fill('https://example.com/other');
    await becomes(() => link.getAttribute('href'), 'https://example.com/other');
    await becomes(async () => (await image.getAttribute('src')) !== before, true);
    await address.fill('javascript:alert(1)');
    await becomes(() => link.count(), 0);
    await becomes(() => image.count(), 0);
  },
};
