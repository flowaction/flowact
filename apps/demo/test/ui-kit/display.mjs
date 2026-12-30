// Scenarios of ui-display-<framework>.html.
import assert from 'node:assert/strict';
import { focusName, loadAxe, settle } from '../ui-basics-page.mjs';

const log = (page, name) => page.evaluate((name) => window.log.filter((one) => one.startsWith(`${name}=`)).map((one) => one.slice(name.length + 1)), name);
const last = async (page, name) => (await log(page, name)).at(-1);
/** Waits until `read` gives `wanted`. */
async function becomes(read, wanted, what) {
  let now;
  for (const end = Date.now() + 4000; Date.now() < end; await new Promise((done) => setTimeout(done, 40))) {
    now = await read();
    if (JSON.stringify(now) === JSON.stringify(wanted)) return;
  }
  assert.deepEqual(now, wanted, what ?? 'it never came to that');
}
const said = (page, name, wanted, what) => becomes(() => last(page, name), wanted, what ?? `${name} reported`);

// Carousel
const carousel = (page, name) => page.getByRole('region', { name, exact: true }).or(page.locator(`[aria-roledescription][aria-label="${name}"]`)).first();
/** The texts of the slides that are wholly in view, left to right or top to bottom, once the row has come to rest. */
const inView = (page, name) =>
  carousel(page, name).evaluate(async (root) => {
    const slides = [...root.querySelectorAll('[aria-roledescription][aria-label]')];
    const view = slides[0].parentElement.parentElement;
    const at = () => slides.map((slide) => Math.round(slide.getBoundingClientRect().x + slide.getBoundingClientRect().y)).join();
    for (let was = ''; was !== at(); await new Promise((done) => setTimeout(done, 60))) was = at();
    const box = view.getBoundingClientRect();
    return slides
      .map((slide) => [slide.textContent.trim(), slide.getBoundingClientRect()])
      .filter(([, r]) => r.left >= box.left - 2 && r.right <= box.right + 2 && r.top >= box.top - 2 && r.bottom <= box.bottom + 2)
      .sort(([, a], [, b]) => a.x - b.x || a.y - b.y)
      .map(([text]) => text);
  });
const shows = (page, name, slides, what) => becomes(() => inView(page, name), slides, what ?? `${name} shows`);
const next = (page, name) => carousel(page, name).getByRole('button', { name: 'Next slide' });
const previous = (page, name) => carousel(page, name).getByRole('button', { name: 'Previous slide' });
const dot = (page, name, n) => carousel(page, name).getByRole('tab', { name: `Page ${n}`, exact: true });
/** Puts focus on the slides of a carousel, as Tab does. */
const focusSlides = (page, name) => carousel(page, name).evaluate((root) => root.querySelector('[aria-roledescription][aria-label]').parentElement.parentElement.focus());

/** The page again, with timers the test moves by hand. */
async function clocked(page) {
  await page.clock.install({ time: new Date('2026-12-24T12:00:00Z') });
  await page.reload();
  await carousel(page, 'Slide show').scrollIntoViewIfNeeded();
  await shows(page, 'Slide show', ['Dunes']);
}

// TreeView
const tree = (page, name) => page.getByRole('tree', { name, exact: true });
const item = (page, name, label) => tree(page, name).getByRole('treeitem', { name: label, exact: true });
const row = (page, name, label) => item(page, name, label).getByText(label, { exact: true }).first();
/** The labels of the items on screen, in order. */
const items = (page, name) => tree(page, name).getByRole('treeitem').evaluateAll((all) => all.filter((one) => one.checkVisibility()).map((one) => document.getElementById(one.getAttribute('aria-labelledby')).innerText.trim()));
const checks = (page, name) => tree(page, name).getByRole('treeitem').evaluateAll((all) => Object.fromEntries(all.map((one) => [document.getElementById(one.getAttribute('aria-labelledby')).innerText.trim(), one.getAttribute('aria-checked')])));
/** Presses the box inside a row. The item itself carries the state. */
const box = (page, name, label) => item(page, name, label).locator('.fs-check').first().click();
const onItem = (page, label) => becomes(() => page.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-labelledby'))?.innerText.trim()), label, 'focus');
const keys = async (page, ...all) => {
  for (const key of all) {
    await page.keyboard.press(key);
    await settle(page);
  }
};

// Stepper
const stepper = (page, name) => page.getByRole('group', { name, exact: true }).filter({ has: page.getByRole('list') });
/** The number that shows is a part of the name. */
const step = (page, name, label) => stepper(page, name).getByRole('button', { name: new RegExp(`^(\\d )?${label}$`) });
const current = (page, name) => stepper(page, name).locator('[aria-current=step]').evaluateAll((all) => all.map((one) => one.closest('li').textContent.replace(/\s+/g, ' ').trim()));
const onStep = (page, label) => becomes(() => page.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-labelledby'))?.textContent.trim().replace(/^\d /, '')), label, 'focus');

/** One rule reads the text of a whole branch as the text of its item, which a nested tree cannot meet. */
const NESTED = 'the behaviour library nests a branch in its item; the first scenario runs every other rule';
export const SKIP = { 'has no accessibility violation': NESTED, 'forced colors have no accessibility violation': NESTED };

export const SCENARIOS = {
  async 'no accessibility violation apart from the names of a nested tree item'(page, { browserName }) {
    await loadAxe(page);
    const run = () =>
      page.evaluate(async () => {
        const { violations } = await window.axe.run({ resultTypes: ['violations'], rules: { region: { enabled: false } } });
        const allowed = (id, target) => id === 'label-content-name-mismatch' && document.querySelector(target).matches('[role=treeitem][aria-expanded=true]');
        return violations.flatMap(({ id, nodes }) => nodes.map((node) => node.target.join(' ')).filter((target) => !allowed(id, target)).map((target) => `${id}: ${target}`));
      });
    assert.deepEqual(await run(), []);
    // What the rule above is left out for: an open branch is named by its own text, without that of its items.
    assert.equal(await page.getByRole('tree', { name: 'Files', exact: true }).getByRole('treeitem', { name: 'src', exact: true, expanded: true }).count(), 1);
    if (browserName !== 'chromium') return;
    await page.emulateMedia({ forcedColors: 'active' });
    await settle(page);
    assert.deepEqual(await run(), [], 'in forced colors');
  },

  async 'carousel: the arrows and the dots turn the page and the app hears it'(page) {
    await shows(page, 'Places', ['Dunes']);
    assert.equal(await previous(page, 'Places').getAttribute('aria-disabled'), 'true', 'nothing before the first');
    await next(page, 'Places').click();
    await said(page, 'page', '2');
    await shows(page, 'Places', ['Forest']);
    await dot(page, 'Places', 5).click();
    await said(page, 'page', '5');
    await shows(page, 'Places', ['Meadow']);
    assert.equal(await dot(page, 'Places', 5).getAttribute('aria-selected'), 'true');
    await previous(page, 'Places').click();
    await shows(page, 'Places', ['Canyon']);
  },

  async 'carousel: arrow keys, Home and End'(page) {
    await focusSlides(page, 'Places');
    await page.keyboard.press('ArrowRight');
    await shows(page, 'Places', ['Forest']);
    await page.keyboard.press('End');
    await shows(page, 'Places', ['Harbor']);
    await page.keyboard.press('ArrowRight');
    await shows(page, 'Places', ['Harbor'], 'without loop it ends there');
    await page.keyboard.press('Home');
    await shows(page, 'Places', ['Dunes']);
  },

  async 'carousel: right to left turns the keys around'(page) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await settle(page);
    await focusSlides(page, 'Places');
    await page.keyboard.press('ArrowLeft');
    await shows(page, 'Places', ['Forest']);
    await next(page, 'Places').click();
    await shows(page, 'Places', ['Glacier']);
  },

  async 'carousel: a mouse drags the slides, unless drag is off'(page) {
    /** `far` is a share of the width. More than half turns the page however slowly a busy machine moves the mouse. */
    const drag = async (name, start, far) => {
      const slides = carousel(page, name);
      await slides.scrollIntoViewIfNeeded();
      const { x, y, width } = await slides.boundingBox();
      await page.mouse.move(x + width * start, y + 60);
      await page.mouse.down();
      for (let n = 1; n <= 8; n++) await page.mouse.move(x + width * (start - (n * far) / 8), y + 60);
      await page.mouse.up();
    };
    await drag('Places', 0.85, 0.7);
    await said(page, 'page', '2');
    await shows(page, 'Places', ['Forest']);
    const current = () => carousel(page, 'Centered').locator('[role=tab][aria-selected=true]').getAttribute('aria-label');
    // Starts and ends on the slide in the middle: a press that ends on a neighbour goes there, drag or not.
    await drag('Centered', 0.7, 0.4);
    await settle(page);
    await shows(page, 'Centered', ['Forest'], 'drag is off');
    assert.equal(await current(), 'Page numéro 2');
  },

  async 'carousel: an upright one moves by the up and down keys'(page) {
    await focusSlides(page, 'Upright');
    await page.keyboard.press('ArrowDown');
    await shows(page, 'Upright', ['Forest']);
    await page.keyboard.press('ArrowRight');
    await shows(page, 'Upright', ['Forest'], 'the sideways keys are not its own');
    await next(page, 'Upright').click();
    await shows(page, 'Upright', ['Glacier']);
    await page.keyboard.press('Home');
    assert.equal(await dot(page, 'Upright', 3).getAttribute('aria-selected'), 'true', 'a key on a button is not for the slides');
  },

  async 'carousel: several in view by its own width, and a page turns them all'(page) {
    await page.evaluate(() => (document.querySelector('#carousel').style.width = '760px'));
    await shows(page, 'Several', ['Dunes', 'Forest', 'Glacier']);
    assert.equal(await carousel(page, 'Several').getByRole('tab').count(), 2, 'two pages of three');
    await next(page, 'Several').click();
    await shows(page, 'Several', ['Canyon', 'Meadow', 'Harbor']);
    await page.evaluate(() => (document.querySelector('#carousel').style.width = '380px'));
    await becomes(() => inView(page, 'Several').then((all) => all.length), 1, 'one in a narrow box');
  },

  async 'carousel: loop goes round both ways'(page) {
    const first = await inView(page, 'Several');
    await previous(page, 'Several').click();
    await becomes(() => inView(page, 'Several').then((all) => all.at(-1)), 'Harbor', 'back from the first');
    await next(page, 'Several').click();
    await shows(page, 'Several', first, 'on from the last');
  },

  async 'carousel: a slide show turns by itself and waits under the mouse'(page) {
    await clocked(page);
    await page.clock.runFor(2100);
    await shows(page, 'Slide show', ['Forest']);
    await carousel(page, 'Slide show').getByText('Forest').hover();
    await page.clock.runFor(9000);
    await shows(page, 'Slide show', ['Forest'], 'held under the mouse');
    await page.mouse.move(2, 2);
    await page.clock.runFor(2100);
    await shows(page, 'Slide show', ['Glacier'], 'on once the mouse is gone');
  },

  async 'carousel: the keyboard stops a slide show, its button starts it again'(page) {
    await clocked(page);
    const toggle = carousel(page, 'Slide show').getByRole('button', { name: /slide show/ });
    assert.match(await toggle.textContent(), /Stop/);
    await carousel(page, 'Several').getByRole('tab').last().focus();
    for (let n = 0; n < 6 && !(await toggle.evaluate((el) => el === document.activeElement)); n++) await page.keyboard.press('Tab');
    await becomes(async () => (await toggle.textContent()).trim(), 'Start the slide show');
    await page.clock.runFor(9000);
    await shows(page, 'Slide show', ['Dunes'], 'stopped');
    await page.keyboard.press('Enter');
    await becomes(async () => (await toggle.textContent()).trim(), 'Stop the slide show');
  },

  async 'carousel: a slide show does not start for less motion'(page) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await clocked(page);
    await page.clock.runFor(9000);
    await shows(page, 'Slide show', ['Dunes']);
    assert.match(await carousel(page, 'Slide show').getByRole('button', { name: /slide show/ }).textContent(), /Start/);
  },

  async 'carousel: each slide says its name or its place, in the words of the app'(page) {
    const names = (name) => carousel(page, name).locator('[aria-roledescription][aria-label]').evaluateAll((all) => all.slice(0, 2).map((one) => `${one.getAttribute('aria-roledescription')}: ${one.getAttribute('aria-label')}`));
    assert.deepEqual(await names('Places'), ['slide: Photo of Dunes', 'slide: Photo of Forest']);
    assert.deepEqual(await names('Centered'), ['image: 1 sur 6', 'image: 2 sur 6']);
    assert.equal(await carousel(page, 'Centered').getAttribute('aria-roledescription'), 'carrousel');
    assert.equal(await carousel(page, 'Centered').getByRole('button').count(), 0, 'no arrows');
  },

  async 'tag: Enter, Delete and a click remove it and focus goes to its neighbour'(page) {
    const cross = (name) => page.getByRole('button', { name: `Remove ${name}`, exact: true });
    await cross('Research').focus();
    await page.keyboard.press('Enter');
    await said(page, 'remove', 'Research');
    await becomes(() => focusName(page), 'button:Remove Backend');
    await page.keyboard.press('Delete');
    await becomes(() => focusName(page), 'button:Remove Mobile');
    await cross('Mobile').click();
    await becomes(() => focusName(page), 'button:Remove Design', 'after the last one, the one before');
    await page.keyboard.press('Backspace');
    await said(page, 'remove', 'Design');
    assert.deepEqual(await log(page, 'remove'), ['Research', 'Backend', 'Mobile', 'Design']);
    await becomes(() => page.getByRole('button', { name: /^Remove/ }).count(), 0);
  },

  async 'tag: removing one leaves focus that moved on where it is'(page) {
    const docs = await item(page, 'Files', 'docs').elementHandle();
    await page.getByRole('button', { name: 'Remove Research', exact: true }).evaluate((cross, docs) => {
      cross.focus();
      cross.click();
      docs.focus();
    }, docs);
    await said(page, 'remove', 'Research');
    await settle(page);
    assert.ok(await docs.evaluate((el) => el === document.activeElement), 'the tag beside it took the focus');
  },

  async 'tag: a disabled one ignores the keys and the mouse'(page) {
    const kept = page.getByRole('button', { name: 'Enlever Kept' });
    assert.ok(await kept.isDisabled());
    await kept.click({ force: true });
    await kept.evaluate((el) => ['Delete', 'Backspace'].forEach((key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))));
    await settle(page);
    assert.ok(await kept.isVisible());
    assert.deepEqual(await log(page, 'remove'), []);
    assert.ok(await page.getByRole('button', { name: 'Locked' }).isDisabled());
  },

  async 'tag: a selectable one is a button that stays pressed'(page) {
    const liked = page.getByRole('button', { name: 'Liked' });
    assert.equal(await liked.getAttribute('aria-pressed'), 'false');
    await liked.click();
    await said(page, 'liked', 'true');
    await becomes(() => liked.getAttribute('aria-pressed'), 'true');
    // Safari does not focus a button that was clicked.
    await liked.press('Space');
    await said(page, 'liked', 'false');
    assert.equal(await page.getByRole('button', { name: 'Starred' }).getAttribute('aria-pressed'), 'true');
  },

  async 'image: the placeholder while it loads, the fallback when it fails'(page) {
    let answer;
    const asked = new Promise((done) => (answer = done));
    await page.route('**/missing-picture.png', async (route) => {
      await asked;
      await route.fulfill({ status: 404, body: '' });
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Wait', { exact: true }).waitFor({ timeout: 4000 });
    assert.equal(await page.getByText('No picture', { exact: true }).isVisible(), false);
    answer();
    await page.getByText('No picture', { exact: true }).waitFor({ timeout: 4000 });
    assert.equal(await page.getByText('Wait', { exact: true }).isVisible(), false);
  },

  async 'image: a failed one keeps its name, a second picture takes its place'(page) {
    const image = (name) => page.locator('#image').getByRole('img', { name, exact: true });
    const drawn = (name) => image(name).evaluate((el) => el.naturalWidth > 0 && getComputedStyle(el).opacity === '1');
    await becomes(() => drawn('Hills'), true, 'a picture that loads');
    await becomes(() => drawn('Second try'), true, 'the second picture');
    assert.equal(await image('Lost picture').count(), 1, 'said once');
    await page.locator('#image').getByText('Lost picture').waitFor({ timeout: 2000 });
  },

  async 'indicator: a cut number, a zero, a word, and what is said'(page) {
    const marks = await page.locator('#indicator .ui-row > *').evaluateAll((all) => all.map((one) => [...one.querySelectorAll('[aria-hidden=true]')].map((mark) => mark.textContent.trim()).filter(Boolean).join()));
    assert.deepEqual(marks, ['3', '99+', '9+', marks[3], '0', '', '', 'New']);
    const text = await page.locator('#indicator').ariaSnapshot();
    for (const label of ['3 unread messages', '120 updates', 'Ten or more', 'Online', 'Nothing new', 'New feature']) assert.ok(text.includes(label), `${label} is said`);
    assert.doesNotMatch(text, /99\+|Never read/, 'the label stands in for the number, and nothing is said without a mark');
  },

  async 'progress circle: a known value, one in the app’s words, an unknown one'(page) {
    const ring = (name) => page.getByRole('progressbar', { name, exact: true });
    assert.equal(await ring('Upload').getAttribute('aria-valuenow'), '35');
    assert.equal((await ring('Upload').textContent()).trim(), '35%');
    assert.equal(await ring('Disk').getAttribute('aria-valuetext'), '3/4');
    assert.equal(await ring('Disk').getAttribute('aria-valuemax'), '4');
    assert.equal(await ring('Waiting').getAttribute('aria-valuenow'), null);
    assert.equal(await ring('Own size').getAttribute('aria-valuenow'), '0', 'zero is not unknown');
    assert.equal((await ring('Own size').boundingBox()).width, 52);
  },

  async 'item: its link covers it and its buttons stay usable'(page) {
    const card = page.getByRole('list', { name: 'People' }).getByRole('listitem').first();
    await card.getByRole('button', { name: 'Invite' }).click();
    await said(page, 'invite', 'Ada Lovelace');
    assert.equal(await page.evaluate(() => location.hash), '', 'the button does not follow the link');
    const { x, y, width, height } = await card.boundingBox();
    const link = await card.getByRole('link').boundingBox();
    const beside = x + width * 0.6;
    assert.ok(beside > link.x + link.width, 'the press is beside the text of the link');
    await page.mouse.click(beside, y + height / 2);
    await becomes(() => page.evaluate(() => location.hash), '#people');
  },

  async 'lists: the label of a value, the change of a number and the time of an event are read'(page) {
    assert.deepEqual(await page.locator('#data-list dl').first().locator('dt,dd').allTextContents().then((all) => all.map((one) => one.trim())), ['Order', '2041', 'Delivery address', '12 Harbor Street']);
    assert.match(await page.locator('#stat').ariaSnapshot(), /Response time/);
    const events = page.getByRole('list', { name: 'Activity', exact: true }).getByRole('listitem');
    assert.equal(await events.count(), 3);
    assert.equal(await events.nth(1).locator('time').getAttribute('datetime'), '2026-11-10T14:20');
  },

  async 'tree: the arrow keys open, enter, leave and close a branch'(page) {
    assert.deepEqual(await items(page, 'Files'), ['src', 'app.ts', 'parts', 'secret.ts', 'docs', 'readme.md']);
    await item(page, 'Files', 'src').focus();
    await keys(page, 'ArrowRight');
    await onItem(page, 'app.ts');
    await keys(page, 'ArrowDown', 'ArrowRight', 'ArrowRight');
    await onItem(page, 'button.ts');
    await keys(page, 'ArrowLeft', 'ArrowLeft');
    await onItem(page, 'parts');
    assert.equal(await item(page, 'Files', 'parts').getAttribute('aria-expanded'), 'false');
    await keys(page, 'End');
    await onItem(page, 'readme.md');
    await keys(page, 'Home', 'ArrowLeft');
    await becomes(() => items(page, 'Files'), ['src', 'docs', 'readme.md']);
    assert.equal(await tree(page, 'Files').locator('[tabindex="0"]').count(), 1, 'one Tab stop');
  },

  async 'tree: right to left turns the keys around'(page) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await item(page, 'Files', 'docs').focus();
    await keys(page, 'ArrowLeft');
    await becomes(() => item(page, 'Files', 'docs').getAttribute('aria-expanded'), 'true');
    await keys(page, 'ArrowRight');
    assert.equal(await item(page, 'Files', 'docs').getAttribute('aria-expanded'), 'false');
  },

  async 'tree: typing goes to a label, Enter selects, a disabled item stays out'(page) {
    await item(page, 'Files', 'src').focus();
    await keys(page, 'r');
    await onItem(page, 'readme.md');
    await keys(page, 'Enter');
    await said(page, 'picked', 'readme');
    await becomes(() => item(page, 'Files', 'readme.md').getAttribute('aria-selected'), 'true');
    assert.equal(await item(page, 'Files', 'app.ts').getAttribute('aria-selected'), 'false', 'one at a time');
    assert.equal(await item(page, 'Files', 'secret.ts').getAttribute('aria-disabled'), 'true');
    await row(page, 'Files', 'secret.ts').click({ force: true });
    await item(page, 'Files', 'secret.ts').focus();
    await keys(page, 'Enter');
    assert.deepEqual(await log(page, 'picked'), ['readme']);
    await item(page, 'Off', 'readme.md').getByText('readme.md').click({ force: true });
    assert.equal(await item(page, 'Off', 'readme.md').getAttribute('aria-selected'), 'false', 'a tree that is off');
  },

  async 'tree: several at once, and a press that does not open the branch'(page) {
    await row(page, 'Several files', 'readme.md').click();
    await said(page, 'several', 'docs+readme');
    await row(page, 'Several files', 'src').click();
    await said(page, 'several', 'docs+readme+src');
    await row(page, 'Several files', 'readme.md').click();
    await said(page, 'several', 'docs+src', 'a second press takes it out');
    await item(page, 'Several files', 'src').focus();
    assert.equal(await item(page, 'Several files', 'src').getAttribute('aria-expanded'), 'false');
    await keys(page, 'Shift+ArrowDown');
    await said(page, 'several', 'docs+src+readme', 'Shift and an arrow key take all from the last press to here');
  },

  async 'tree: a branch is checked in part, whole or not'(page) {
    const all = await checks(page, 'Checked files');
    assert.deepEqual([all.src, all.parts, all['button.ts'], all['card.ts'], all.docs], ['mixed', 'mixed', 'true', 'false', 'false']);
    await item(page, 'Checked files', 'card.ts').focus();
    await keys(page, 'Space');
    await said(page, 'checked', 'button+card');
    await becomes(async () => (await checks(page, 'Checked files')).parts, 'true');
    await item(page, 'Checked files', 'parts').focus();
    await keys(page, 'Space');
    await said(page, 'checked', '');
    await becomes(async () => (await checks(page, 'Checked files')).src, 'false');
    await box(page, 'Checked files', 'docs');
    await said(page, 'checked', 'guide', 'the box takes the mouse');
  },

  async 'tree: children come on demand, and a failure can be tried again'(page) {
    await row(page, 'Remote', 'Users').click();
    await becomes(() => item(page, 'Remote', 'Users').getAttribute('aria-busy'), 'true', 'busy while it loads');
    await becomes(() => items(page, 'Remote'), ['Users', 'users 1', 'users 2', 'users 3', 'Archive']);
    assert.equal(await item(page, 'Remote', 'Users').getAttribute('aria-busy'), null);
    const failed = tree(page, 'Remote').getByText('Could not load').last();
    const archive = tree(page, 'Remote').getByText('Archive', { exact: true });
    await archive.click();
    await failed.waitFor({ timeout: 3000 });
    await archive.click();
    await becomes(() => items(page, 'Remote').then((all) => all.length), 8, 'the second try');
    assert.equal(await failed.isVisible(), false);
  },

  async 'tree: links are the app’s to follow'(page) {
    assert.equal(await tree(page, 'Pages').getByRole('link').count() > 0 || (await tree(page, 'Pages').locator('a[href]').count()) > 0, true);
    const now = () => tree(page, 'Pages').locator('[aria-current=page]').evaluateAll((all) => all.map((one) => one.textContent.trim()));
    assert.deepEqual(await now(), ['Theme'], 'its branch is open');
    await row(page, 'Pages', 'News').click();
    await said(page, 'go', 'news');
    await becomes(now, ['News']);
    await item(page, 'Pages', 'Install').focus();
    await keys(page, 'Enter');
    await said(page, 'go', 'install', 'Enter follows too');
    assert.equal(await page.evaluate(() => location.hash), '', 'preventDefault kept the address');
  },

  async 'tree: a link that is off goes nowhere'(page) {
    await row(page, 'Pages', 'Old pages').click({ force: true });
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => location.hash), '');
    assert.deepEqual(await log(page, 'go'), []);
  },

  async 'tree: it sends its values with a form and a reset puts them back'(page) {
    const send = async () => {
      const before = (await log(page, 'form')).length;
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await becomes(async () => (await log(page, 'form')).length, before + 1);
      return last(page, 'form');
    };
    assert.equal(await send(), 'files=docs', 'the outermost whole branch');
    await item(page, 'Form files', 'readme.md').focus();
    await keys(page, 'Space');
    await row(page, 'Form file', 'readme.md').click();
    assert.equal(await send(), 'files=docs&files=readme&file=readme');
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await settle(page);
    assert.equal(await send(), 'files=docs');
    await page.evaluate(() => {
      const set = document.createElement('fieldset');
      const form = document.querySelector('#tree-form');
      form.append(set);
      set.append(...form.querySelectorAll('[role=tree]'));
      set.disabled = true;
    });
    assert.equal(await send(), '', 'a disabled fieldset sends nothing');
  },

  async 'stepper: only the next step can be reached, Next and Back move'(page) {
    const panel = () => stepper(page, 'Checkout').getByText(/ content\s*$/).allTextContents().then((all) => all.map((one) => one.trim()));
    await becomes(panel, ['Address content']);
    assert.equal(await stepper(page, 'Checkout').getByRole('button', { name: '1 Address', exact: true }).count(), 1, 'its number is in its name');
    assert.equal(await step(page, 'Checkout', 'Gift wrap').getAttribute('aria-disabled'), 'true');
    await step(page, 'Checkout', 'Review').click({ force: true });
    assert.deepEqual(await log(page, 'step'), [], 'the last step is locked');
    await stepper(page, 'Checkout').getByRole('button', { name: 'Next', exact: true }).click();
    await said(page, 'step', 'payment');
    await becomes(panel, ['Payment content']);
    await step(page, 'Checkout', 'Gift wrap').click();
    await said(page, 'step', 'gift');
    await stepper(page, 'Checkout').getByRole('button', { name: 'Back', exact: true }).click();
    await said(page, 'step', 'payment');
    await step(page, 'Checkout', 'Address').click();
    await becomes(panel, ['Address content'], 'back to a finished one');
    assert.equal(await stepper(page, 'Checkout').getByRole('button', { name: 'Back', exact: true }).getAttribute('aria-disabled'), 'true');
  },

  async 'stepper: the arrow keys go between the steps, locked ones too'(page) {
    await step(page, 'Checkout', 'Address').focus();
    await keys(page, 'ArrowRight', 'ArrowRight');
    await onStep(page, 'Gift wrap');
    await keys(page, 'Enter');
    assert.deepEqual(await log(page, 'step'), [], 'Enter on a locked one');
    await keys(page, 'End', 'ArrowRight');
    await onStep(page, 'Address');
    await keys(page, 'ArrowRight', 'Enter');
    await said(page, 'step', 'payment');
    await onStep(page, 'Payment');
  },

  async 'stepper: an upright one takes up and down and keeps what was typed'(page) {
    await step(page, 'Setup', 'Address').focus();
    await keys(page, 'ArrowUp');
    await onStep(page, 'Address');
    await keys(page, 'ArrowDown');
    await onStep(page, 'Payment');
    const note = (name) => page.getByRole('textbox', { name: `${name} note`, includeHidden: true });
    await note('Address').fill('ring twice');
    await stepper(page, 'Setup').getByRole('button', { name: 'Suite' }).click();
    await note('Payment').waitFor({ timeout: 2000 });
    assert.equal(await note('Address').isVisible(), false);
    await stepper(page, 'Setup').getByRole('button', { name: 'Retour' }).click();
    await note('Address').waitFor({ timeout: 2000 });
    assert.equal(await note('Address').inputValue(), 'ring twice');
  },

  async 'stepper: a step says what is wrong, loading, done or optional'(page) {
    const note = (name, label) =>
      step(page, name, label).evaluate((el) => {
        const said = document.getElementById(el.getAttribute('aria-describedby'));
        return said ? said.innerText.replace(/\s+/g, ' ').trim() : '';
      });
    assert.match(await note('Release', 'Test'), /^Error\. ?2 tests failed$/);
    assert.match(await note('Release', 'Pack'), /^Loading\.$/);
    assert.match(await note('Release', 'Ship'), /^Completed\.$/);
    assert.match(await note('Checkout', 'Gift wrap'), /^Optional$/);
    assert.match(await note('Setup', 'Gift wrap'), /^Au choix$/);
    assert.equal(await step(page, 'Release', 'Announce').getAttribute('aria-disabled'), 'true');
    await step(page, 'Release', 'Ship').click();
    await becomes(() => current(page, 'Release').then((all) => all.length), 1, 'any order');
    assert.match((await current(page, 'Release'))[0], /Ship/);
    assert.equal(await stepper(page, 'Progress only').getByRole('button').count(), 0, 'steps that only show');
    assert.match((await current(page, 'Progress only'))[0], /Gift wrap/);
  },

  async 'a page the browser translated still works'(page) {
    await page.evaluate(() => {
      const texts = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
      const all = [];
      while (texts.nextNode()) if (texts.currentNode.data.trim()) all.push(texts.currentNode);
      for (const text of all) {
        const font = document.createElement('font');
        text.replaceWith(font);
        font.append(text.data);
      }
    });
    await step(page, 'Checkout', 'Payment').click();
    await said(page, 'step', 'payment');
    await page.getByRole('button', { name: 'Remove Design' }).click();
    await said(page, 'remove', 'Design');
    await item(page, 'Files', 'docs').focus();
    await keys(page, 'ArrowRight');
    await becomes(() => item(page, 'Files', 'docs').getAttribute('aria-expanded'), 'true');
    await carousel(page, 'Slide show').getByRole('button', { name: /slide show/ }).click();
    await next(page, 'Places').click();
    await said(page, 'page', '2');
  },
};
