// Scenarios of ui-tiles-<framework>.html: TileLayout by pointer, touch, keys and menu, what it says, and what stays.
import assert from 'node:assert/strict';
import { soon, told } from '../ui-kit-inputs-page.mjs';
import { axe, settle } from '../ui-basics-page.mjs';

const START = 'sales 0,0 6x3 | orders 6,0 6x3 | tasks 0,3 4x4 | team 4,3 8x4';
const list = (page, name = 'Dashboard') => page.getByRole('list', { name, exact: true });
const card = (page, id, name) => list(page, name).locator(`[data-tile=${id}]`);
const handle = (page, label, name) => list(page, name).getByRole('button', { name: `Move ${label}`, exact: true });
const more = (page, label, name) => list(page, name).getByRole('button', { name: `Arrange ${label}`, exact: true });
const item = (page, name) => page.getByRole('menuitem', { name, exact: true });
const corner = (page, id, name) => card(page, id, name).locator('.fs-tile-size');
/** The cards as they stand on screen, in the order of the page, in cells. */
const stands = (page, name) =>
  list(page, name).evaluate((ul) => {
    const at = ul.getBoundingClientRect();
    const css = getComputedStyle(ul);
    const gap = parseFloat(css.columnGap);
    const wide = (at.width + gap) / css.gridTemplateColumns.split(' ').length;
    const high = parseFloat(css.gridAutoRows) + gap;
    const rtl = css.direction === 'rtl';
    return [...ul.querySelectorAll(':scope > [data-tile]')]
      .map((li) => {
        const box = li.getBoundingClientRect();
        const cell = (px, size) => Math.round((px / size) * 10) / 10;
        return `${li.dataset.tile} ${cell(rtl ? at.right - box.right : box.left - at.left, wide)},${cell(box.top - at.top, high)} ${cell(box.width + gap, wide)}x${cell(box.height + gap, high)}`;
      })
      .join(' | ');
  });
const news = (page, name) => list(page, name).locator('xpath=..').locator('[role=status]').textContent();
const focused = (page) => page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim());
const middle = async (locator) => {
  const at = await locator.boundingBox();
  return { x: at.x + at.width / 2, y: at.y + at.height / 2 };
};
/** The size of a cell with its gap, in px. */
const cell = (page, name) =>
  list(page, name).evaluate((ul) => {
    const css = getComputedStyle(ul);
    return { x: (ul.getBoundingClientRect().width + parseFloat(css.columnGap)) / css.gridTemplateColumns.split(' ').length, y: parseFloat(css.gridAutoRows) + parseFloat(css.rowGap) };
  });
const pull = async (page, from, dx, dy, steps = 8) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps);
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
};
const rest = (page) => page.waitForFunction(() => !document.getAnimations().some((one) => one.playState === 'running' && one.effect.target?.dataset?.tile));

export const SCENARIOS = {
  async 'the cards stand in columns, in reading order, with the options of the app'(page) {
    assert.equal(await stands(page), START);
    assert.equal(await stands(page, 'Own'), 'head 0,0 6x2 | left 0,2 3x3 | right 3,2 3x3');
    assert.equal((await cell(page, 'Own')).y, 56);
    assert.equal(await page.locator('#dashboard').count(), 1);
    assert.ok(await list(page, 'Own').getByRole('button', { name: 'Déplacer Left' }).isVisible());
    assert.equal(await card(page, 'head', 'Own').getByRole('button').count(), 0, 'a fixed card has no handle and no menu');
    assert.equal(await list(page, 'Read-only').getByRole('button').count(), 0);
    assert.equal(await corner(page, 'left', 'Read-only').count(), 0);
  },

  async 'keys: Enter picks up, arrows move, Shift resizes, Enter keeps, and the focus and the content stay'(page) {
    const input = page.getByRole('textbox', { name: 'Note on Sales' }).first();
    await input.fill('keep me');
    await card(page, 'tasks').locator('.fs-tile-body').evaluate((el) => (el.scrollTop = 120));
    await handle(page, 'Sales').focus();
    const hint = await handle(page, 'Sales').evaluate((el) => document.getElementById(el.getAttribute('aria-describedby')).textContent);
    assert.match(hint, /^Press Enter to pick up/);
    await page.keyboard.press('Enter');
    assert.equal(await news(page), 'Sales picked up, row 1, column 1 of 12');
    await page.keyboard.press('ArrowRight');
    assert.equal(await news(page), 'Sales, row 1, column 2 of 12');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    assert.equal(await news(page), 'Sales, row 8, column 1 of 12');
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal(await news(page), 'Sales, 7 columns by 3 rows');
    await page.keyboard.press('Shift+ArrowUp');
    assert.equal(await news(page), 'Sales, 7 columns by 2 rows');
    assert.deepEqual(await told(page, 'layout'), [], 'the app is not told yet');
    await page.keyboard.press('Enter');
    assert.match(await news(page), /^Sales dropped at row \d, column 1 of 12$/);
    const [now] = await told(page, 'layout');
    await rest(page);
    await soon(() => stands(page), now);
    assert.match(now, /^tasks 0,0 4x4 \| orders 6,0 6x3 \| team 4,3 8x4 \| sales 0,7 7x2$/);
    await soon(() => focused(page), 'Move Sales');
    assert.equal(await input.inputValue(), 'keep me', 'the content was not mounted again');
    assert.equal(await card(page, 'tasks').locator('.fs-tile-body').evaluate((el) => el.scrollTop), 120, 'what scrolls in a card stays where it was');
  },
  async 'keys: Escape and Tab put it back, and a step that leads nowhere says so'(page) {
    await handle(page, 'Orders').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    assert.equal(await news(page), 'Orders cannot go further');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    assert.equal(await news(page), 'Orders is back where it was');
    await rest(page);
    assert.equal(await stands(page), START);
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Tab');
    await rest(page);
    assert.equal(await stands(page), START);
    assert.equal(await focused(page), 'Arrange Orders', 'Tab goes on');
    assert.deepEqual(await told(page, 'layout'), []);
  },

  async 'drag: the head carries the card, the landing place shows, the others give way, and a drop keeps it'(page) {
    const size = await cell(page);
    const head = card(page, 'orders').locator('.fs-tile-title');
    const from = await middle(head);
    await pull(page, from, -5.8 * size.x, 0.2 * size.y);
    const at = await middle(head);
    assert.ok(Math.abs(at.x - from.x + 5.8 * size.x) < 2 && Math.abs(at.y - from.y - 0.2 * size.y) < 2, 'the card is under the pointer');
    const landing = await list(page).locator('.fs-tile-landing').evaluate((el) => [el.offsetLeft, el.offsetTop, el.getAttribute('aria-hidden')]);
    assert.deepEqual(landing, [0, 0, 'true']);
    await rest(page);
    assert.match(await stands(page), /sales 0,3 6x3/, 'Sales gave way');
    assert.equal(await news(page), 'Orders, row 1, column 1 of 12');
    await page.mouse.up();
    await soon(() => told(page, 'layout'), ['orders 0,0 6x3 | sales 0,3 6x3 | tasks 0,6 4x4 | team 4,6 8x4']);
    await rest(page);
    await soon(() => stands(page), (await told(page, 'layout'))[0]);
    assert.equal(await page.locator('.fs-tile-landing,.is-lifted,.is-dragging').count(), 0);
  },
  async 'drag: the corner resizes, no smaller than the card allows'(page) {
    const size = await cell(page);
    await pull(page, await middle(corner(page, 'tasks')), 1.1 * size.x, -0.9 * size.y);
    assert.equal(await news(page), 'Tasks, 5 columns by 3 rows');
    await page.mouse.up();
    await soon(async () => (await told(page, 'layout')).at(-1), 'sales 0,0 6x3 | orders 6,0 6x3 | tasks 0,3 5x3 | team 4,6 8x4');
    await rest(page);
    await pull(page, await middle(corner(page, 'tasks')), -4 * size.x, -2.9 * size.y);
    await page.mouse.up();
    await soon(async () => (await told(page, 'layout')).at(-1).split(' | ').find((one) => one.startsWith('tasks')), 'tasks 0,3 3x2');
  },
  async 'drag: Escape lets go, a press without a move does nothing, and what is in a card is not a handle'(page) {
    const size = await cell(page);
    await pull(page, await middle(handle(page, 'Sales')), 4 * size.x, 2 * size.y);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await rest(page);
    assert.equal(await stands(page), START);
    assert.equal(await news(page), 'Sales is back where it was');
    await card(page, 'sales').locator('.fs-tile-title').click();
    await pull(page, await middle(card(page, 'sales').locator('p').first()), 4 * size.x, size.y);
    await page.mouse.up();
    assert.equal(await stands(page), START);
    assert.deepEqual(await told(page, 'layout'), []);
  },
  async 'touch: the handle drags, and a finger on the head scrolls the page'(page, { browserName }) {
    if (browserName !== 'chromium') return 'touch is sent through the protocol of Chrome';
    const size = await cell(page);
    const client = await page.context().newCDPSession(page);
    const swipe = async (from, dx, dy) => {
      const send = (type, x, y) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await send('touchStart', from.x, from.y);
      for (let i = 1; i <= 8; i++) await send('touchMove', from.x + (dx * i) / 8, from.y + (dy * i) / 8);
      await send('touchEnd');
      await settle(page);
    };
    await swipe(await middle(card(page, 'sales').locator('.fs-tile-title')), 0, -200);
    assert.ok((await page.evaluate(() => document.scrollingElement.scrollTop)) > 50, 'the page scrolled');
    assert.deepEqual(await told(page, 'layout'), []);
    await page.evaluate(() => scrollTo(0, 0));
    await settle(page);
    await swipe(await middle(handle(page, 'Sales')), 6 * size.x, 0);
    await soon(async () => (await told(page, 'layout')).at(-1)?.split(' | ').find((one) => one.startsWith('sales')), 'sales 6,0 6x3');
  },

  async 'menu: single presses move and resize, the menu stays open, and the focus comes back'(page, { name }) {
    await more(page, 'Team').click();
    await item(page, 'Make narrower').waitFor();
    await axe(page, `${name} with a menu`);
    await item(page, 'Make narrower').click();
    assert.equal(await news(page), 'Team, 7 columns by 4 rows');
    await item(page, 'Move right').click();
    await soon(async () => (await told(page, 'layout')).at(-1), 'sales 0,0 6x3 | orders 6,0 6x3 | tasks 0,3 4x4 | team 5,3 7x4');
    await item(page, 'Move right').click();
    assert.equal(await news(page), 'Team cannot go further');
    await item(page, 'Move up').click();
    await soon(async () => (await told(page, 'layout')).length, 3);
    assert.match(await news(page), /^Team, row 1, column 6 of 12$/);
    assert.equal(await page.evaluate(() => !!document.querySelector('#dashboard [role=status]').closest('[aria-hidden=true],[inert]')), false, 'what is said is heard while the menu is open');
    await rest(page);
    await soon(() => stands(page), (await told(page, 'layout')).at(-1));
    await page.keyboard.press('Escape');
    await soon(() => focused(page), 'Arrange Team');
  },

  async 'a saved layout comes back'(page) {
    await more(page, 'Sales').click();
    await item(page, 'Make taller').click();
    await soon(async () => (await told(page, 'layout')).length, 1);
    const [kept] = await told(page, 'layout');
    await page.reload();
    await page.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
    await settle(page);
    assert.equal(await stands(page), kept);
    await page.evaluate(() => localStorage.setItem('ui-tiles', '[{"id":"sales","x":"9","width":900},null,{"id":"gone"}]'));
    await page.reload();
    await page.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
    await settle(page);
    assert.equal(await stands(page), 'sales 0,0 12x4 | orders 0,4 4x4 | tasks 4,4 4x4 | team 8,4 4x4', 'broken data is repaired');
  },
  async 'without a layout of the app the component keeps it, a fixed card stays, and a refusal goes back'(page) {
    await list(page, 'Own').getByRole('button', { name: 'Déplacer Right' }).focus();
    for (const key of ['Enter', 'ArrowLeft', 'ArrowUp']) await page.keyboard.press(key);
    assert.match(await news(page, 'Own'), /cannot go further/, 'not above the fixed card');
    await page.keyboard.press('Enter');
    await rest(page);
    await soon(() => stands(page, 'Own'), 'head 0,0 6x2 | right 2,2 3x3 | left 0,5 3x3');
    await list(page, 'Own').getByRole('button', { name: 'Arrange Right' }).click();
    await item(page, 'Vers la droite').click();
    await soon(() => stands(page, 'Own'), 'head 0,0 6x2 | left 0,2 3x3 | right 3,2 3x3');
    assert.equal((await told(page, 'own')).length, 2);
    await page.keyboard.press('Escape');
    await list(page, 'Refused').getByRole('button', { name: 'Arrange Left' }).click();
    await item(page, 'Make taller').click();
    await soon(async () => (await told(page, 'refused')).length, 1);
    await soon(() => stands(page, 'Refused'), 'head 0,0 6x2 | left 0,2 3x3 | right 3,2 3x3');
  },

  async 'right to left: columns count from the right, and keys and the pointer follow the screen'(page) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await settle(page);
    assert.equal(await stands(page), START);
    await handle(page, 'Sales').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await news(page), 'Sales, row 1, column 2 of 12');
    await page.keyboard.press('Shift+ArrowLeft');
    assert.equal(await news(page), 'Sales, 7 columns by 3 rows');
    await page.keyboard.press('Escape');
    await rest(page);
    await more(page, 'Sales').click();
    await item(page, 'Move right').click();
    assert.equal(await news(page), 'Sales cannot go further');
    await page.keyboard.press('Escape');
    const size = await cell(page);
    await pull(page, await middle(corner(page, 'sales')), -2 * size.x, 0);
    assert.equal(await news(page), 'Sales, 8 columns by 3 rows');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await rest(page);
    await pull(page, await middle(handle(page, 'Sales')), -6 * size.x, 0);
    await page.mouse.up();
    await soon(async () => (await told(page, 'layout')).at(-1)?.split(' | ').find((one) => one.startsWith('sales')), 'sales 6,0 6x3');
  },
  async 'narrow: one column in the same order, the menu still works, and the saved layout is the wide one'(page) {
    await page.setViewportSize({ width: 420, height: 900 });
    await settle(page);
    const boxes = await list(page).locator('[data-tile]').evaluateAll((all) => all.map((li) => [li.dataset.tile, li.offsetLeft, li.offsetWidth === li.parentElement.offsetWidth, li.offsetHeight]));
    assert.deepEqual(boxes, [['sales', 0, true, 272], ['orders', 0, true, 272], ['tasks', 0, true, 368], ['team', 0, true, 368]]);
    assert.equal(await handle(page, 'Sales').isVisible(), false);
    assert.deepEqual(await told(page, 'layout'), []);
    await more(page, 'Sales').click();
    await item(page, 'Move down').click();
    await soon(() => list(page).locator('[data-tile]').evaluateAll((all) => all.map((li) => li.dataset.tile).join(' ')), 'tasks orders team sales');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 900 });
    await settle(page);
    await rest(page);
    assert.equal(await stands(page), (await told(page, 'layout')).at(-1));
  },
  async 'reduced motion does not slide, and forced colors show the card in hand'(page, { browserName }) {
    await page.emulateMedia({ reducedMotion: 'reduce', ...(browserName === 'chromium' && { forcedColors: 'active' }) });
    await handle(page, 'Sales').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.getAnimations().filter((one) => one.effect.target?.dataset?.tile).length), 0);
    if (browserName === 'chromium') assert.equal(await card(page, 'sales').evaluate((el) => getComputedStyle(el).outlineStyle), 'solid');
  },
  async 'data that comes in leaves the card in the hand of who moves it'(page) {
    const comes = async () => {
      await page.evaluate(() => window.refresh());
      await card(page, 'sales').getByText('Sold this month, again').waitFor();
      await settle(page);
    };
    const size = await cell(page);
    await pull(page, await middle(handle(page, 'Sales')), 6 * size.x, 0);
    await rest(page);
    const held = await stands(page);
    await comes();
    assert.equal(await stands(page), held);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await handle(page, 'Sales').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await comes();
    await page.keyboard.press('Enter');
    await soon(async () => (await told(page, 'layout')).at(-1)?.split(' | ').find((one) => one.startsWith('sales')), 'sales 1,0 6x3');
  },
  async 'taking the page away during a drag leaves nothing behind'(page) {
    await pull(page, await middle(handle(page, 'Sales')), 200, 40);
    await page.evaluate(() => window.demo.unmount());
    await page.mouse.up();
    await page.keyboard.press('ArrowRight');
    await settle(page);
    assert.equal(await page.locator('.fs-tile-landing,.fs-tiles').count(), 0);
  },
};
