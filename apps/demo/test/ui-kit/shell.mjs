// Scenarios of ui-shell-<framework>.html: the frame of an app and what moves around in it.
import assert from 'node:assert/strict';
import { drawn, focusName, press, settle } from '../ui-basics-page.mjs';

const WAIT = { timeout: 3000 };
const text = async (locator) => (await locator.innerText()).trim();
/** Waits until `read` gives `wanted`, and says what it gave last when it never does. */
async function becomes(read, wanted, what) {
  const until = Date.now() + 3000;
  let last;
  do {
    last = await read();
    if (JSON.stringify(last) === JSON.stringify(wanted)) return;
    await new Promise((done) => setTimeout(done, 40));
  } while (Date.now() < until);
  assert.deepEqual(last, wanted, what);
}
const seen = (locator, what) => locator.waitFor({ state: 'visible', ...WAIT }).catch(() => assert.fail(`${what} is not on screen`));
const unseen = (locator, what) => locator.waitFor({ state: 'hidden', ...WAIT }).catch(() => assert.fail(`${what} is still on screen`));
/** The last value the page reported under a name. */
const last = (page, name) => page.evaluate((name) => window.log.filter((one) => one.startsWith(`${name}=`)).at(-1)?.slice(name.length + 1), name);
const reports = (page, name, wanted) => becomes(() => last(page, name), wanted, `reported ${name}`);
const count = (page, name) => page.evaluate((name) => window.log.filter((one) => one.startsWith(`${name}=`)).length, name);
/** An element that stopped moving, so its box is the one a person sees. */
async function rested(locator) {
  let before;
  let still = 0;
  for (let turn = 0; turn < 60; turn++) {
    const box = await locator.boundingBox();
    still = before && box && ['x', 'y', 'width', 'height'].every((side) => Math.abs(box[side] - before[side]) < 0.5) ? still + 1 : 0;
    if (still === 2) return box;
    before = box;
    // Frames, not only time: a busy machine may draw none in 60 ms.
    await locator.page().evaluate(() => new Promise((done) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), 40)));
  }
  assert.fail('it never came to rest');
}
async function drag(page, from, by) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let step = 1; step <= 6; step++) await page.mouse.move(from.x + ((by.x ?? 0) * step) / 6, from.y + ((by.y ?? 0) * step) / 6);
  // A hand that rests before it lets go throws nothing.
  await page.waitForTimeout(200);
  await page.mouse.up();
}
/** Nothing of a window that closed holds the page. */
async function free(page) {
  await becomes(() => page.evaluate(() => [getComputedStyle(document.body).pointerEvents, getComputedStyle(document.body).overflow, getComputedStyle(document.documentElement).overflow, document.querySelectorAll('[inert]').length]), ['auto', 'visible', 'visible', 0], 'the page stays locked');
}
async function onTouch({ browser, base, fw }, run) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, locale: 'en-US', hasTouch: true });
  try {
    await page.goto(`${base}/ui-shell-${fw}.html`);
    await page.waitForFunction(drawn, null, { timeout: 8000 });
    await settle(page);
    await run(page);
  } finally {
    await page.close();
  }
}

/** Safari on a Mac goes to links with Option and Tab. */
const tab = (browserName) => (browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');

const shell = (page) => page.locator('#shell').getByRole('navigation', { name: 'Main', exact: true });
const wide = (page) => shell(page).evaluate((el) => Math.round(el.getBoundingClientRect().width));
const place = (page) => text(page.locator('#details main b'));
const palette = (page) => page.locator('#palette');
const field = (page) => palette(page).getByRole('combobox', { name: 'Commands' });
const rows = async (page) => (await palette(page).getByRole('option').allInnerTexts()).map((one) => one.split('\n')[0].trim());
const site = (page, name = 'Site') => page.getByRole('navigation', { name, exact: true });
const drawer = (page, name) => page.getByRole('dialog', { name, exact: true });

export const SCENARIOS = {
  // Sidebar
  async 'sidebar: a link reports its page, keeps the address to the app and is the current one'(page) {
    await shell(page).getByRole('link', { name: 'Home' }).click();
    await reports(page, 'page', 'home');
    await becomes(() => shell(page).locator('[aria-current=page]').allInnerTexts().then((all) => all.map((one) => one.trim())), ['Home'], 'the current page');
    assert.ok(!page.url().includes('#home'), 'the browser followed the link');
    assert.equal(await shell(page).getByRole('link', { name: 'Billing' }).getAttribute('aria-disabled'), 'true');
    const before = await count(page, 'page');
    await shell(page).getByRole('link', { name: 'Billing' }).click({ force: true });
    await settle(page);
    assert.equal(await count(page, 'page'), before, 'a disabled page was opened');
  },

  async 'sidebar: on paper the page inside is not cut to one screen'(page) {
    const main = page.locator('.fs-shell-main').first();
    await page.emulateMedia({ media: 'print' });
    assert.deepEqual(await main.evaluate((el) => [el, el.parentElement].map((one) => getComputedStyle(one).overflowY)), ['visible', 'visible']);
    await page.emulateMedia({ media: null });
    assert.equal(await main.evaluate((el) => getComputedStyle(el).overflowY), 'auto');
  },

  async 'sidebar: rows and groups fold by keyboard, and the page inside keeps its parents open'(page) {
    const files = shell(page).getByRole('button', { name: 'Pages in Files' });
    assert.equal(await files.getAttribute('aria-expanded'), 'true', 'the row above the page is folded');
    await files.focus();
    await page.keyboard.press('Enter');
    await becomes(() => files.getAttribute('aria-expanded'), 'false');
    await unseen(shell(page).getByRole('link', { name: 'Recent' }), 'a folded row');
    assert.match(await focusName(page), /Pages in Files/);
    assert.match(await last(page, 'expanded'), /"files":false/);
    const archive = shell(page).getByRole('button', { name: 'Archive' });
    await archive.click();
    await seen(shell(page).getByRole('link', { name: 'Old files' }), 'the row of the unfolded group');
  },

  async 'sidebar: the shortcut and the button leave icons, which say their name and open a menu'(page) {
    assert.equal(await wide(page), 256);
    await page.keyboard.press('ControlOrMeta+b');
    await reports(page, 'open', 'false');
    await becomes(async () => (await wide(page)) < 60, true, 'the width of the icons');
    await shell(page).getByRole('link', { name: 'Home' }).hover();
    await seen(page.getByRole('tooltip', { name: 'Home' }).or(page.locator('.fs-tooltip', { hasText: 'Home' })).first(), 'the name of the icon');
    await shell(page).getByRole('link', { name: 'Inbox 12' }).hover();
    await seen(page.locator('.fs-tooltip', { hasText: 'Inbox 12' }).first(), 'the count the icon has no room for');
    await page.mouse.move(900, 5);
    await shell(page).getByRole('button', { name: 'Settings' }).focus();
    await page.keyboard.press('Enter');
    await seen(page.getByRole('menuitem', { name: 'Members' }), 'the menu of the icon');
    await page.getByRole('menuitem', { name: 'Members' }).click();
    await reports(page, 'page', 'members');
    await unseen(page.getByRole('menuitem', { name: 'Members' }), 'the menu');
    assert.ok(!page.url().includes('members'), 'the browser followed the link of the menu');
    const toggle = page.locator('#details main').getByRole('button', { name: 'Toggle sidebar' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    await toggle.click();
    await becomes(() => wide(page), 256);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await shell(page).getByRole('link', { name: 'Members' }).getAttribute('aria-current'), 'page');
  },

  async 'sidebar: the handle resizes by pointer and by keyboard, and closes it when it is pushed far'(page) {
    const handle = page.getByRole('separator', { name: 'Resize sidebar' }).first();
    await handle.scrollIntoViewIfNeeded();
    const at = async () => {
      const box = await rested(handle);
      return { x: box.x + box.width / 2, y: box.y + 200 };
    };
    await drag(page, await at(), { x: 60 });
    await becomes(() => wide(page), 316, 'the width after a drag');
    await reports(page, 'width', '316');
    await handle.focus();
    await page.keyboard.press('ArrowLeft');
    await becomes(() => wide(page), 300, 'the width after a key');
    assert.equal(await handle.getAttribute('aria-valuenow'), '300');
    await drag(page, await at(), { x: -280 });
    await becomes(async () => (await wide(page)) < 60, true, 'closed by the drag');
    await reports(page, 'open', 'false');
  },

  async 'sidebar: one at each side, each with a button of its own'(page) {
    const toggle = page.locator('#details main').getByRole('button', { name: 'Toggle details' });
    await toggle.click();
    const outline = page.getByRole('navigation', { name: 'Details' }).getByRole('link', { name: 'Outline' });
    await seen(outline, 'the sidebar at the end');
    assert.equal(await wide(page), 256, 'the other sidebar moved');
    await toggle.click();
    await unseen(outline, 'the sidebar at the end');
  },

  async 'sidebar: the actions of a row and of a group are buttons beside them'(page) {
    const before = await count(page, 'page');
    await shell(page).getByRole('link', { name: 'Files', exact: true }).hover();
    await shell(page).getByRole('button', { name: 'Actions for Files' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await reports(page, 'row', 'delete');
    await shell(page).getByRole('button', { name: 'Add a page' }).click();
    await reports(page, 'group', 'add');
    assert.equal(await count(page, 'page'), before, 'the row under the action was pressed too');
  },

  async 'sidebar: an app that holds the state decides about every change'(page) {
    const side = page.locator('#owned').getByRole('navigation', { name: 'Owned' });
    const width = () => side.evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const apply = page.locator('#owned').locator(press('Apply'));
    await becomes(width, 220);
    const team = side.getByRole('button', { name: 'Team' });
    await team.click();
    await reports(page, 'asked', '{"expanded":{"team":true}}');
    await settle(page);
    assert.equal(await team.getAttribute('aria-expanded'), 'false', 'it unfolded by itself');
    await page.locator('#owned').getByRole('separator', { name: 'Resize sidebar' }).focus();
    await page.keyboard.press('ArrowRight');
    await reports(page, 'asked', '{"width":236}');
    await settle(page);
    assert.equal(await width(), 220, 'it resized by itself');
    await apply.click();
    await becomes(width, 236);
    await seen(side.getByRole('link', { name: 'People' }), 'the row the app unfolded');
    await page.locator('#owned').getByRole('button', { name: 'Toggle sidebar' }).click();
    await reports(page, 'asked', '{"open":false}');
    await settle(page);
    assert.equal(await width(), 236, 'it closed by itself');
    await apply.click();
    await unseen(side.getByRole('link', { name: 'Board' }), 'the sidebar the app closed');
  },

  async 'sidebar: on a narrow screen it opens over the page, and a link closes it'(page) {
    await page.setViewportSize({ width: 500, height: 800 });
    const toggle = page.locator('#details main').getByRole('button', { name: 'Toggle sidebar' });
    await toggle.click();
    const sheet = drawer(page, 'Main');
    await seen(sheet, 'the sheet');
    await rested(sheet);
    await page.keyboard.press('Escape');
    await unseen(sheet, 'the sheet');
    await becomes(() => toggle.evaluate((el) => el === document.activeElement), true, 'focus back on the button');
    await toggle.click();
    await rested(sheet);
    await sheet.getByRole('link', { name: 'Home' }).click();
    await unseen(sheet, 'the sheet');
    await becomes(() => place(page), 'home');
    await free(page);
  },

  // Command
  async 'command: a search finds by label and keyword, marks the letters and says when nothing is left'(page) {
    await field(page).fill('create');
    await becomes(() => rows(page), ['New file']);
    await field(page).fill('dow');
    await becomes(async () => (await rows(page))[0], 'Download');
    await becomes(() => palette(page).locator('mark').allInnerTexts().then((all) => all.join('').toLowerCase()), 'dow', 'the marked letters');
    await field(page).fill('zzqq');
    await seen(palette(page).getByText('No results'), 'the text of an empty list');
    await seen(page.getByRole('option', { name: 'Recent file' }), 'what stands before a search');
    assert.equal(await page.getByRole('combobox', { name: 'Failed commands' }).count(), 1);
    await seen(page.getByText('Try again later'), 'the text of an error');
  },

  async 'command: the keyboard moves one mark, skips disabled rows and runs the marked one'(page) {
    await field(page).focus();
    const marked = () => palette(page).locator('[role=option][aria-selected=true]').allInnerTexts().then((all) => all.map((one) => one.split('\n')[0].trim()));
    await page.keyboard.press('Home');
    const way = [];
    for (let step = 0; step < 6; step++) {
      way.push(...(await marked()));
      await page.keyboard.press('ArrowDown');
      await settle(page);
    }
    assert.deepEqual(way, ['New file', 'Download', 'Open the docs', 'Change theme', 'Profile', 'New file']);
    await field(page).fill('prof');
    await becomes(marked, ['Profile']);
    await page.keyboard.press('Enter');
    await reports(page, 'command', 'profile');
  },

  async 'command: Enter that ends an input method runs nothing'(page) {
    await field(page).fill('prof');
    await settle(page);
    const before = await count(page, 'command');
    await field(page).evaluate((el) => {
      el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, isComposing: true, bubbles: true, cancelable: true }));
    });
    await settle(page);
    assert.equal(await count(page, 'command'), before);
  },

  async 'command: a row opens a page of rows, and Back and Backspace leave it'(page) {
    await palette(page).getByRole('option', { name: 'Change theme' }).click();
    await becomes(() => rows(page), ['Light', 'Dark', 'Accent']);
    await reports(page, 'pages', 'theme');
    await palette(page).getByRole('option', { name: 'Accent' }).click();
    await becomes(() => rows(page), ['Blue', 'Plum']);
    await palette(page).getByRole('button', { name: 'Back' }).click();
    await becomes(() => rows(page), ['Light', 'Dark', 'Accent']);
    assert.match(await focusName(page), /combobox:Commands|input:Commands/, 'focus left the field');
    await page.keyboard.press('Backspace');
    await becomes(async () => (await rows(page)).length, 6);
  },

  async 'command: a row whose work takes time is busy until it ends'(page) {
    const row = palette(page).getByRole('option', { name: 'Download' });
    await row.click();
    await becomes(() => row.getAttribute('aria-busy'), 'true');
    await row.click({ force: true });
    await becomes(async () => (await row.getAttribute('aria-busy')) === 'true', false, 'busy');
    assert.equal(await count(page, 'command'), 1, 'a busy row ran again');
  },

  async 'command: the end of the list asks for more, once per end'(page) {
    const list = page.getByRole('listbox', { name: 'Endless commands' });
    const size = () => list.getByRole('option').count();
    await list.scrollIntoViewIfNeeded();
    assert.equal(await size(), 20);
    for (const next of [40, 60]) {
      await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await becomes(size, next, 'the rows after the end was reached');
    }
    assert.equal(await count(page, 'more'), 2);
  },

  async 'command dialog: the shortcut opens it on its field, a row closes it and focus goes back'(page) {
    const before = page.getByRole('textbox', { name: 'Find in Formatting' });
    await before.click();
    await page.keyboard.press('ControlOrMeta+k');
    const window = drawer(page, 'Command palette');
    await seen(window, 'the palette');
    await becomes(() => window.getByRole('combobox').evaluate((el) => el === document.activeElement), true, 'focus in the field');
    await page.keyboard.type('prof');
    await becomes(() => window.getByRole('option').count(), 1);
    await page.keyboard.press('Enter');
    await reports(page, 'command', 'profile');
    await unseen(window, 'the palette');
    await becomes(() => before.evaluate((el) => el === document.activeElement), true, 'focus back');
    await page.keyboard.press('ControlOrMeta+k');
    await seen(window, 'the palette');
    await page.keyboard.press('ControlOrMeta+k');
    await unseen(window, 'the palette');
    await free(page);
  },

  async 'command dialog: it stays while the work of a row runs, and then closes'(page) {
    await page.click(press('Open the palette'));
    const window = drawer(page, 'Command palette');
    const row = window.getByRole('option', { name: 'Download' });
    await row.click();
    await becomes(() => row.getAttribute('aria-busy'), 'true', 'the row is busy in the window');
    await unseen(window, 'the palette');
    await page.click(press('Controlled palette'));
    const held = drawer(page, 'Controlled palette');
    await held.getByRole('option', { name: 'Profile' }).click();
    await settle(page);
    assert.ok(await held.isVisible(), 'closeOnSelect false did not keep it open');
    await page.keyboard.press('Escape');
    await unseen(held, 'the palette');
  },

  // Menubar
  async 'menubar: arrow keys go from menu to menu, and Escape gives focus back'(page) {
    const bar = page.getByRole('menubar', { name: 'Application' });
    await bar.getByRole('menuitem', { name: 'File' }).click();
    await seen(page.getByRole('menuitem', { name: 'New' }), 'the first menu');
    await page.keyboard.press('ArrowRight');
    const ruler = page.getByRole('menuitemcheckbox', { name: 'Ruler' });
    await seen(ruler, 'the second menu');
    await unseen(page.getByRole('menuitem', { name: 'New' }), 'the first menu');
    assert.equal(await ruler.getAttribute('aria-checked'), 'true');
    await page.keyboard.press('Escape');
    await unseen(ruler, 'the second menu');
    await becomes(() => bar.getByRole('menuitem', { name: 'View' }).evaluate((el) => el === document.activeElement), true, 'focus back on View');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await reports(page, 'menubar', 'Delete');
    assert.ok(await bar.getByRole('menuitem', { name: 'Help' }).evaluate((el) => el.getAttribute('aria-disabled') === 'true' || el.disabled));
  },

  async 'sidebar: a phone never sees the wide one, not even before the script measured the window'(page) {
    const shown = () => page.locator('#shell .fs-shell').first().evaluate((el) => {
      // The state the page has before that: wide, on a narrow window.
      const side = document.createElement('nav');
      side.className = 'fs-side';
      el.append(side);
      const drawn = getComputedStyle(side).display;
      side.remove();
      return drawn;
    });
    assert.notEqual(await shown(), 'none');
    await page.setViewportSize({ width: 500, height: 800 });
    assert.equal(await shown(), 'none');
  },

  // NavigationMenu
  async 'navigation menu: the pointer opens a panel, another takes over, and a link closes it'(page) {
    const nav = site(page);
    await nav.getByRole('button', { name: 'Products' }).hover();
    const grid = nav.getByRole('link', { name: /^Grid/ });
    await seen(grid, 'the panel');
    await nav.getByRole('button', { name: 'Resources' }).hover();
    const read = nav.getByRole('link', { name: /Read it/ });
    await seen(read, 'the second panel');
    await unseen(grid, 'the first panel');
    await rested(read);
    await read.click();
    await reports(page, 'nav', '#news');
    await unseen(read, 'the panel');
    assert.ok(!page.url().includes('#news'), 'the browser followed the link');
  },

  async 'navigation menu: the keyboard opens a panel, goes into it and comes back'(page) {
    const nav = site(page, 'Section');
    const products = nav.getByRole('button', { name: 'Products' });
    await products.focus();
    await page.keyboard.press('Enter');
    const gantt = nav.getByRole('link', { name: /^Gantt/ });
    await seen(gantt, 'the panel');
    assert.equal(await products.getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Tab');
    await becomes(() => gantt.evaluate((el) => el === document.activeElement), true, 'focus in the panel');
    await page.keyboard.press('Escape');
    await unseen(gantt, 'the panel');
    await becomes(() => products.evaluate((el) => el === document.activeElement), true, 'focus back on the button');
  },

  async 'navigation menu: an item that is a link too has a button beside it, and folds in place when narrow'(page) {
    const nav = site(page, 'Folded');
    const docs = nav.getByRole('link', { name: 'Docs' });
    const more = nav.locator('summary[aria-label="More in Docs"]');
    await more.click();
    await seen(nav.getByRole('link', { name: 'Guides' }), 'the links under the item');
    await docs.click();
    await reports(page, 'nav', '#docs');
    await becomes(() => docs.getAttribute('aria-current'), 'page');
    const guides = nav.getByRole('link', { name: 'Guides' });
    await guides.click();
    await reports(page, 'nav', '#guides');
    await unseen(guides, 'the fold after its link was followed');
    await becomes(() => more.evaluate((el) => el === document.activeElement), true, 'focus on what opens it again');
    await becomes(() => more.getAttribute('aria-current'), 'true');
    await page.setViewportSize({ width: 500, height: 800 });
    await seen(site(page).locator('summary').first(), 'the folds of the first menu on a narrow screen');
  },

  async 'navigation menu: a closed panel says that the page is in it'(page) {
    const products = site(page).getByRole('button', { name: 'Products' });
    const looks = () => products.evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(await products.getAttribute('aria-current'), null);
    const before = await looks();
    await products.hover();
    const grid = site(page).getByRole('link', { name: /^Grid/ });
    await rested(grid);
    await grid.click();
    await unseen(grid, 'the panel');
    await page.mouse.move(5, 790);
    await becomes(() => products.getAttribute('aria-current'), 'true');
    await becomes(async () => (await looks()) !== before, true, 'it looks as if the page were elsewhere');
  },

  async 'navigation menu: every chevron stands where the others do, close to its text'(page) {
    const marks = (name) =>
      site(page, name).evaluate((nav) =>
        [...nav.querySelectorAll('.fs-nav-chev')].map((mark) => {
          const item = mark.closest('li');
          const range = document.createRange();
          range.selectNodeContents(item.firstElementChild.matches('details') ? item.querySelector('summary') : item.firstElementChild);
          const label = [...item.querySelectorAll('*')].flatMap((el) => [...el.childNodes]).find((node) => node.nodeType === 3 && node.data.trim());
          range.selectNodeContents(label);
          const [box, words, row] = [mark.getBoundingClientRect(), range.getBoundingClientRect(), item.getBoundingClientRect()];
          return { end: Math.round(row.right - box.right), gap: Math.round(box.left - words.right), off: Math.round(Math.abs(box.y + box.height / 2 - (words.y + words.height / 2))), turned: getComputedStyle(mark).rotate };
        }),
      );
    for (const name of ['Site', 'Section', 'Folded']) {
      const all = await marks(name);
      assert.equal(all.length, 3, name);
      assert.ok(all.every((one) => Math.abs(one.end - all[0].end) <= 1 && one.off <= 2 && one.turned === all[0].turned), `${name}: ${JSON.stringify(all)}`);
      if (name === 'Site') assert.ok(all.every((one) => one.gap >= 4 && one.gap <= 12), `${name}: ${JSON.stringify(all)}`);
    }
  },

  async 'links: a router draws them everywhere'(page, { fw }) {
    if (fw === 'svelte' || fw === 'angular') return 'linkAs is of React and Vue; the others use onNavigate';
    const routed = (locator) => locator.evaluate((el) => el.hasAttribute('data-router'));
    assert.ok(await routed(page.locator('#owned').getByRole('link', { name: 'Board' })), 'Sidebar');
    assert.ok(await routed(site(page).getByRole('link', { name: 'Overview' })), 'NavigationMenu');
    await site(page).getByRole('button', { name: 'Products' }).hover();
    assert.ok(await routed(site(page).getByRole('link', { name: /^Grid/ })), 'NavigationMenu panel');
    await page.mouse.move(5, 5);
    await page.getByRole('menubar', { name: 'Application' }).getByRole('menuitem', { name: 'File' }).click();
    const docs = page.getByRole('menuitem', { name: 'Open the docs' });
    await seen(docs, 'the menu');
    assert.ok(await routed(docs), 'Menubar');
    await page.keyboard.press('Escape');
    await page.getByRole('combobox', { name: 'Recent commands' }).fill('docs');
    const row = page.getByRole('listbox', { name: 'Recent commands' }).getByRole('option', { name: 'Open the docs' });
    await seen(row, 'the row');
    assert.ok(await routed(row), 'Command');
    await page.locator('#owned').getByRole('link', { name: 'Board' }).click();
    await reports(page, 'page', 'board');
  },

  // Drawer
  async 'drawer: it is a named window that a drag, Escape or its button closes'(page) {
    const open = page.locator(press('Drawer'));
    await open.click();
    const window = drawer(page, 'Move goal');
    await seen(window, 'the drawer');
    let box = await rested(window);
    await drag(page, { x: box.x + box.width / 2, y: box.y + 12 }, { y: 40 });
    await becomes(async () => Math.abs((await window.boundingBox()).y - box.y) < 2, true, 'a small drag moved it for good');
    await rested(window);
    await drag(page, { x: box.x + box.width / 2, y: box.y + 12 }, { y: box.height - 20 });
    await unseen(window, 'the drawer');
    await reports(page, 'drawer', 'false');
    await open.click();
    await rested(window);
    await page.keyboard.press('Escape');
    await unseen(window, 'the drawer');
    await becomes(() => open.evaluate((el) => el === document.activeElement), true, 'focus back on the button');
    await open.click();
    await rested(window);
    await window.locator(press('Done')).click();
    await unseen(window, 'the drawer');
    await free(page);
  },

  async 'drawer: one over another closes first, and both keep their names'(page) {
    await page.click(press('Drawer'));
    const [under, over] = [drawer(page, 'Move goal'), drawer(page, 'Nested')];
    await rested(under);
    await under.locator(press('Open another')).click();
    await seen(over, 'the second drawer');
    await rested(over);
    const names = await page.evaluate(() => [...document.querySelectorAll('[role=dialog],dialog[open]')].filter((el) => el.checkVisibility()).map((el) => document.getElementById(el.getAttribute('aria-labelledby'))?.textContent.trim() ?? el.getAttribute('aria-label')));
    assert.deepEqual(names.sort(), ['Move goal', 'Nested']);
    await page.keyboard.press('Escape');
    await unseen(over, 'the second drawer');
    assert.ok(await under.isVisible(), 'Escape closed both');
    await page.keyboard.press('Escape');
    await unseen(under, 'the first drawer');
    await free(page);
  },

  async 'drawer: it rests at its sizes, by drag and by the button that is its handle'(page) {
    await page.click(press('Snap points'));
    const window = drawer(page, 'Places');
    await seen(window, 'the drawer');
    const top = async () => (await window.boundingBox()).y;
    const near = (wanted, what) => becomes(async () => Math.abs((await top()) - wanted) <= 30, true, what);
    await near(700, 'first');
    const handle = window.getByRole('button', { name: 'Resize', exact: true });
    await handle.focus();
    await page.keyboard.press('Enter');
    await reports(page, 'snap', '0.6');
    await near(360, 'second');
    const box = await rested(handle);
    await drag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, { y: -280 });
    await reports(page, 'snap', '1');
    await becomes(async () => (await top()) < 60, true, 'the whole of it');
    await rested(window);
    assert.ok(await window.getByText('24. A line').evaluate((el) => (el.scrollIntoView(), el.getBoundingClientRect().bottom <= innerHeight)), 'its end cannot be reached');
  },

  async 'drawer: below a size the page behind stays usable, above it does not'(page) {
    await page.click(press('Over a live page'));
    const window = drawer(page, 'Player');
    await seen(window, 'the drawer');
    await rested(window);
    await shell(page).getByRole('link', { name: 'Home' }).click();
    await reports(page, 'page', 'home');
    assert.ok(await window.isVisible(), 'the press on the page closed it');
    assert.ok(await page.evaluate(() => (scrollTo(0, 100), scrollY > 0)), 'the page does not scroll');
    await window.getByRole('button', { name: 'Resize', exact: true }).click();
    await reports(page, 'snap', '1');
    await rested(window);
    assert.ok(await page.evaluate(() => document.querySelector('#root').closest('[inert],[aria-hidden=true]') !== null || document.querySelector('#shell').matches('[inert] *,[aria-hidden=true] *') || document.querySelector('dialog:modal') !== null), 'the page behind is still open to a screen reader');
    await page.keyboard.press('Escape');
    await unseen(window, 'the drawer');
    await free(page);
  },

  async 'drawer: it comes from every side, and one that must stay stays'(page) {
    for (const [name, title, at] of [
      ['Start drawer', 'Pages', (box) => box.x === 0 && box.height === 900],
      ['End drawer', 'Details', (box) => Math.abs(box.x + box.width - 1280) <= 1 && box.height === 900],
      ['Top drawer', 'Hidden title', (box) => box.y === 0 && box.width === 1280],
    ]) {
      await page.click(press(name));
      await seen(drawer(page, title), name);
      const box = await rested(drawer(page, title));
      assert.ok(at(box), `${name}: ${JSON.stringify(box)}`);
      await page.keyboard.press('Escape');
      await unseen(drawer(page, title), name);
    }
    await page.click(press('Kept drawer'));
    const kept = drawer(page, 'Only its button closes it');
    await rested(kept);
    await page.keyboard.press('Escape');
    await reports(page, 'drawer', 'kept');
    assert.ok(await kept.isVisible());
    await kept.locator(press('Done')).click();
    await unseen(kept, 'the drawer');
  },

  // HoverCard
  async 'hover card: it opens on hover and on keyboard focus, and never when it is off'(page, { browserName }) {
    const card = page.getByText('Draws calendars');
    const kim = page.getByRole('link', { name: '@kim' });
    await kim.hover();
    await seen(card, 'the card');
    await card.hover();
    await page.waitForTimeout(500);
    assert.ok(await card.isVisible(), 'it closed under the pointer');
    await page.mouse.move(5, 5);
    await unseen(card, 'the card');
    await kim.scrollIntoViewIfNeeded();
    await page.locator(press('Controlled drawer')).focus();
    await page.keyboard.press(tab(browserName));
    await becomes(() => kim.evaluate((el) => el === document.activeElement), true, 'Tab goes to the link');
    await seen(card, 'the card on focus');
    await page.keyboard.press('Escape');
    await unseen(card, 'the card');
    await page.getByRole('link', { name: '@off' }).hover();
    await page.waitForTimeout(900);
    assert.equal(await page.getByText('Never', { exact: true }).count(), 0);
  },

  // Resizable
  async 'panels: the keyboard and a drag resize them, and Enter folds the list'(page) {
    const handle = page.getByRole('separator', { name: 'Resize the list' });
    await handle.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await reports(page, 'commit', '40/60');
    await seen(page.getByText('40 / 60'), 'the sizes');
    assert.equal(await handle.getAttribute('aria-valuenow'), '40');
    const box = await handle.boundingBox();
    const group = await handle.evaluate((el) => el.parentElement.getBoundingClientRect().width);
    const before = await count(page, 'commit');
    await drag(page, { x: box.x + box.width / 2, y: box.y + 20 }, { x: group / 10 });
    await reports(page, 'commit', '50/50');
    assert.equal(await count(page, 'commit'), before + 1, 'one drag saves once');
    await handle.focus();
    await page.keyboard.press('Enter');
    await reports(page, 'commit', '0/100');
  },

  async 'panels: a name keeps the sizes over a visit'(page) {
    const handle = page.getByRole('separator', { name: 'Resize the kept panel' });
    const now = () => handle.getAttribute('aria-valuenow');
    await becomes(now, '50');
    await handle.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await becomes(now, '60');
    await page.reload();
    await page.waitForFunction(drawn, null, { timeout: 8000 });
    await becomes(now, '60', 'after a reload');
  },

  // ScrollArea
  async 'scroll area: a named region the keyboard scrolls, that can stay at its end'(page) {
    const area = page.getByRole('region', { name: 'Both ways' });
    await area.focus();
    await page.keyboard.press('PageDown');
    await becomes(() => area.evaluate((el) => el.scrollTop > 0), true, 'the keyboard scrolls it');
    await becomes(async () => Number(await last(page, 'Both ways')) > 0, true, 'reported');
    const log = page.getByRole('region', { name: 'From the end' });
    const rest = () => log.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop < 2);
    await becomes(rest, true, 'at its end');
    await log.evaluate((el) => el.querySelector('.pad').append(Object.assign(document.createElement('div'), { textContent: 'One more line', style: 'height:60px' })));
    await becomes(rest, true, 'at its end after a new line');
  },

  // Toolbar
  async 'toolbar: one stop for Tab, arrow keys inside, and the disabled button says why'(page) {
    const bar = page.getByRole('toolbar', { name: 'Formatting' });
    await bar.getByRole('button', { name: 'Undo' }).focus();
    const way = [];
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press('ArrowRight');
      way.push((await focusName(page)).split(':')[1]);
    }
    assert.deepEqual(way, ['Delete', 'Left', 'Center', 'Right', 'Insert', 'Docs', 'Find in Formatting', 'Undo']);
    await page.keyboard.press('Enter');
    await reports(page, 'tool', 'undo');
    await bar.getByRole('button', { name: 'Delete' }).hover();
    await seen(page.locator('.fs-tooltip', { hasText: 'Nothing to delete' }).first(), 'why it is disabled');
    await page.mouse.move(5, 5);
    await bar.getByRole('button', { name: 'Insert' }).click();
    await page.getByRole('menuitem', { name: 'Table' }).click();
    await reports(page, 'tool', 'Table');
    const off = page.getByRole('toolbar', { name: 'Off' }).getByRole('button', { name: 'Undo' });
    const before = await count(page, 'tool');
    await off.click({ force: true });
    assert.equal(await count(page, 'tool'), before, 'a toolbar that is off works');
  },

  // Touch
  async 'touch: a tap opens menus and rows, and a hover card stays shut'(_page, on) {
    await onTouch(on, async (page) => {
      await site(page).getByRole('button', { name: 'Products' }).tap();
      const grid = site(page).getByRole('link', { name: /^Grid/ });
      await seen(grid, 'the panel');
      await rested(grid);
      await grid.tap();
      await reports(page, 'nav', '#grid');
      await unseen(grid, 'the panel');
      if (on.browserName === 'chromium') assert.equal(await shell(page).getByRole('button', { name: 'Actions for Files' }).evaluate((el) => getComputedStyle(el.parentElement).opacity), '1', 'the actions of a row need a pointer to show');
      await palette(page).getByRole('option', { name: 'Profile' }).tap();
      await reports(page, 'command', 'profile');
      await page.getByRole('link', { name: '@lee' }).tap();
      await page.waitForTimeout(400);
      assert.equal(await page.getByText('At once', { exact: true }).count(), 0, 'the card opened on touch');
    });
  },

  async 'touch: a tap that closes a window reaches nothing behind it'(_page, on) {
    await onTouch(on, async (page) => {
      await page.setViewportSize({ width: 500, height: 800 });
      await page.locator('#details main').getByRole('button', { name: 'Toggle sidebar' }).tap();
      const sheet = drawer(page, 'Main');
      await seen(sheet, 'the sheet');
      await rested(sheet);
      await page.evaluate(() => {
        window.through = 0;
        document.querySelector('#root').addEventListener('click', (event) => event.target.closest('dialog,[role=dialog]') || window.through++);
      });
      await sheet.getByRole('link', { name: 'Home' }).tap();
      await unseen(sheet, 'the sheet');
      await settle(page);
      assert.equal(await page.evaluate(() => window.through), 0);
      await becomes(() => place(page), 'home');
      await free(page);
    });
  },

  async 'touch: a finger pulls a drawer shut and moves the handles'(_page, on) {
    if (on.browserName !== 'chromium') return 'only Chrome lets a test move a finger';
    await onTouch(on, async (page) => {
      const cdp = await page.context().newCDPSession(page);
      const pull = async (from, by) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        for (let step = 1; step <= 8; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((by.x ?? 0) * step) / 8, y: from.y + ((by.y ?? 0) * step) / 8 }] });
        // A finger that rests before it lifts throws nothing.
        await page.waitForTimeout(300);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      const middle = (box) => ({ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + Math.min(box.height / 2, 60)) });
      await page.locator(press('Drawer')).tap();
      const window = drawer(page, 'Move goal');
      await seen(window, 'the drawer');
      const box = await rested(window);
      await pull({ x: 500, y: Math.round(box.y + 12) }, { y: box.height - 20 });
      await unseen(window, 'the drawer');
      await page.locator(press('Snap points')).tap();
      const places = drawer(page, 'Places');
      await seen(places, 'the drawer with sizes');
      const low = await rested(places);
      await pull({ x: 500, y: Math.round(low.y + 12) }, { y: -260 });
      await reports(page, 'snap', '0.6');
      await page.keyboard.press('Escape');
      await unseen(places, 'the drawer with sizes');
      await page.locator(press('Start drawer')).tap();
      const pages = drawer(page, 'Pages');
      await seen(pages, 'the drawer at the start');
      const side = await rested(pages);
      await pull({ x: Math.round(side.width - 12), y: 400 }, { x: -side.width + 40 });
      await unseen(pages, 'the drawer at the start');
      const list = page.getByRole('separator', { name: 'Resize the list' });
      await list.scrollIntoViewIfNeeded();
      await pull(middle(await list.boundingBox()), { x: 60 });
      await becomes(async () => Number(await list.getAttribute('aria-valuenow')) > 32, true, 'the panels');
      const rail = page.getByRole('separator', { name: 'Resize sidebar' }).first();
      await rail.scrollIntoViewIfNeeded();
      await pull(middle(await rail.boundingBox()), { x: 60 });
      await becomes(async () => (await wide(page)) > 300, true, 'the sidebar');
    });
  },
};
