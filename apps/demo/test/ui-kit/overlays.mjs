// Scenarios of ui-overlays-<framework>.html: dialogs, questions, sheets, popovers, tooltips and menus.
import assert from 'node:assert/strict';
import { settle } from '../ui-basics-page.mjs';
import { button, eventually, focused, pause, reported, reports, restingBox, wheelMoves } from '../ui-kit-overlays-page.mjs';

const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const question = (page, name) => page.getByRole('alertdialog', { name, exact: true });
const item = (page, name, role = 'menuitem') => page.getByRole(role, { name, exact: true });
const menus = (page) => page.getByRole('menu').count();
const gone = (locator, what) => eventually(() => locator.count(), 0, what);
const tips = (page) => page.getByRole('tooltip').filter({ visible: true }).evaluateAll((all) => all.map((one) => one.textContent.trim()));
const show = async (page, name, title) => {
  await button(page, name).click();
  await dialog(page, title).waitFor();
  await settle(page);
};
const openMenu = async (page, name = 'Actions') => {
  await button(page, name).click();
  await page.getByRole('menu').first().waitFor();
  await settle(page);
};
/** Whether a press at the middle of it reaches it, for each of these. */
const reachable = (locator) =>
  locator.evaluateAll((all) =>
    all.map((el) => {
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return el === hit || el.contains(hit);
    }),
  );
/** Tab and Shift+Tab, `times` each, never leave the locator. */
async function trapped(page, locator, times = 5) {
  for (const key of ['Tab', 'Shift+Tab'])
    for (let n = 0; n < times; n++) {
      await page.keyboard.press(key);
      assert.ok(await locator.evaluate((el) => el.contains(document.activeElement) || document.activeElement === document.body), `${key} went to ${await focused(page)}`);
    }
}
const apart = (a, b) => a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5;

export const SCENARIOS = {
  async 'dialog: takes focus, says what it is, keeps Tab in and gives focus back'(page) {
    await show(page, 'Share', 'Share this file');
    const at = dialog(page, 'Share this file');
    await eventually(() => focused(page), 'Link');
    assert.equal(await at.evaluate((el) => el.closest('[title]')?.localName), undefined, 'no tooltip of the browser over the window');
    assert.equal(await at.getAttribute('aria-modal'), 'true');
    assert.equal(await at.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby'))?.textContent.trim()), 'Anyone with the link can read it.');
    await trapped(page, at);
    await button(at, 'Copy link').click();
    await gone(at);
    await eventually(() => focused(page), 'Share');
    assert.deepEqual(await reported(page), ['share=true', 'share=false']);
  },

  async 'dialog: the corner button and an outside press close it'(page) {
    await show(page, 'Small', 'Small dialog');
    await button(page, 'Close').click();
    await gone(dialog(page, 'Small dialog'));
    await show(page, 'Small', 'Small dialog');
    await page.mouse.click(5, 5);
    await gone(dialog(page, 'Small dialog'));
    await eventually(() => focused(page), 'Small');
  },

  async 'dialog: long content scrolls inside, the title and the buttons stay'(page) {
    await page.setViewportSize({ width: 1280, height: 500 });
    await show(page, 'Large and long', 'Terms');
    const at = dialog(page, 'Terms');
    const box = await restingBox(at);
    assert.ok(box.y >= 0 && box.y + box.height <= 500, JSON.stringify(box));
    const done = await button(at, 'Done').boundingBox();
    const first = await button(at, 'First').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 200);
    await eventually(() => button(at, 'First').boundingBox().then((now) => now.y < first.y), true, 'the wheel does not scroll it');
    assert.deepEqual(await button(at, 'Done').boundingBox(), done);
    assert.deepEqual(await reachable(at.getByRole('button', { name: /Done|Close/ })), [true, true]);
  },

  async 'dialog: one that only its button closes stays on an outside press'(page) {
    await show(page, 'Strict', 'Only its button closes it');
    const at = dialog(page, 'Only its button closes it');
    assert.equal(await button(at, 'Close').count(), 0);
    await page.mouse.click(5, 5);
    await pause(page, 300);
    assert.ok(await at.isVisible());
    await button(at, 'Done').click();
    await gone(at);
  },

  async 'dialog: beside the page it leaves the page usable'(page) {
    await show(page, 'Beside the page', 'Notes');
    assert.notEqual(await dialog(page, 'Notes').getAttribute('aria-modal'), 'true');
    await button(page, 'Rename view').click();
    await dialog(page, 'Rename').waitFor();
  },

  async 'dialog: a hidden title still names it, and the corner button covers nothing'(page) {
    await show(page, 'Focus', 'Hidden title');
    const at = dialog(page, 'Hidden title');
    await eventually(() => focused(page), 'Second', 'the element asked for has no focus');
    const corner = await button(at, 'Fermer').boundingBox();
    for (const name of ['First', 'Second', 'Done']) assert.ok(apart(corner, await button(at, name).boundingBox()), `the close button covers ${name}`);
    assert.ok((await reachable(at.getByRole('button'))).every(Boolean));
    await page.keyboard.press('Escape');
    await gone(at);
    await eventually(() => focused(page), 'Elsewhere', 'focus did not go where the app said');
  },

  async 'dialog: a close the app refuses keeps it open and usable'(page) {
    await show(page, 'Controlled', 'Controlled dialog');
    const at = dialog(page, 'Controlled dialog');
    await button(at, 'Keep open').click();
    await page.keyboard.press('Escape');
    await button(at, 'Close').click();
    await pause(page, 300);
    assert.ok(await at.isVisible());
    await trapped(page, at, 3);
    await button(at, 'Let go').click();
    await page.keyboard.press('Escape');
    await gone(at);
    await show(page, 'Controlled', 'Controlled dialog');
  },

  async 'dialog: menu, second dialog and first dialog close one Escape at a time'(page) {
    await show(page, 'Controlled', 'Controlled dialog');
    await show(page, 'Open second', 'Second dialog');
    const first = page.locator('[role=dialog]').filter({ hasText: 'Keep open' }).first();
    // The outer dialog is out of reach now, yet the element its name points at has to stay.
    assert.equal(await first.evaluate((el) => document.getElementById(el.getAttribute('aria-labelledby'))?.textContent.trim()), 'Controlled dialog');
    await openMenu(page, 'Menu inside');
    await page.keyboard.press('Escape');
    await eventually(() => menus(page), 0);
    await eventually(() => focused(page), 'Menu inside');
    await page.keyboard.press('Escape');
    await gone(dialog(page, 'Second dialog'));
    await eventually(() => focused(page), 'Open second');
    assert.ok(await dialog(page, 'Controlled dialog').isVisible(), 'one Escape closed both dialogs');
    await page.keyboard.press('Escape');
    await gone(dialog(page, 'Controlled dialog'));
    await eventually(() => focused(page), 'Controlled');
  },

  async 'dialog: one that is open from the start takes focus'(page) {
    await button(page, 'Mount open').click();
    const at = dialog(page, 'Open from the start');
    await at.waitFor();
    await eventually(() => at.evaluate((el) => el.contains(document.activeElement)), true);
  },

  async 'dialog: the page behind does not scroll or move, and scrolls again after'(page) {
    await page.setViewportSize({ width: 1280, height: 400 });
    await page.evaluate(() => (document.body.style.minHeight = '1200px'));
    await page.mouse.move(640, 200);
    assert.ok(await wheelMoves(page), 'the page does not scroll to begin with');
    const place = () => button(page, 'Share').boundingBox();
    const before = await place();
    await show(page, 'Controlled', 'Controlled dialog');
    assert.deepEqual(await place(), before, 'opening moved the page');
    await show(page, 'Open second', 'Second dialog');
    await page.mouse.move(5, 5);
    assert.equal(await wheelMoves(page), false, 'the page behind scrolls');
    for (const name of ['Second dialog', 'Controlled dialog']) {
      await page.keyboard.press('Escape');
      await gone(dialog(page, name));
    }
    await eventually(() => wheelMoves(page), true, 'the page stays locked');
    assert.deepEqual(await place(), before);
    await button(page, 'Elsewhere').click();
  },

  async 'dialog: taken off the page while open it leaves no lock'(page) {
    await page.setViewportSize({ width: 1280, height: 400 });
    await show(page, 'Small', 'Small dialog');
    await page.evaluate(() => window.demo.unmount());
    await gone(page.getByRole('dialog'));
    const left = await page.evaluate(() => {
      const styles = [document.documentElement, document.body].map((el) => getComputedStyle(el));
      return styles.map((style) => [style.overflowY, style.pointerEvents, style.position]).flat().filter((one) => ['hidden', 'none', 'fixed', 'clip'].includes(one));
    });
    assert.deepEqual(left, []);
  },

  async 'alert dialog: starts on Cancel, stays on an outside press, confirms'(page) {
    await button(page, 'Leave page').click();
    const at = question(page, 'Leave this page?');
    await eventually(() => focused(page), 'Cancel');
    assert.equal(await at.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby'))?.textContent.trim()), 'What you typed is lost.');
    await page.mouse.click(5, 5);
    await pause(page, 300);
    assert.ok(await at.isVisible(), 'an outside press answered the question');
    await page.keyboard.press('Escape');
    await gone(at);
    assert.deepEqual(await reported(page), []);
    await button(page, 'Leave page').click();
    await button(at, 'Continue').click();
    await gone(at);
    assert.deepEqual(await reported(page), ['leave=yes']);
    await eventually(() => focused(page), 'Leave page');
  },

  async 'alert dialog: busy while the work runs, open after it failed, closed after it worked'(page) {
    await button(page, 'Delete file').click();
    const at = question(page, 'Delete this file?');
    const confirm = button(at, 'Delete');
    await confirm.click();
    await eventually(() => confirm.getAttribute('aria-busy'), 'true');
    await confirm.click({ force: true });
    await at.getByRole('alert').waitFor();
    await eventually(() => confirm.getAttribute('aria-busy').then((busy) => busy === 'true'), false);
    assert.deepEqual(await reported(page), ['remove=failed'], 'a second press while busy ran it again');
    assert.ok(await at.isVisible());
    await confirm.click();
    await gone(at);
    assert.deepEqual(await reported(page), ['remove=done']);
  },

  async 'sheet: stands at its side, full length, and closes'(page) {
    const { width, height } = page.viewportSize();
    const sides = {
      'Start sheet': ['Filters', (box) => box.x === 0 && box.height === height],
      'End sheet': ['Details', (box) => box.x + box.width === width && box.height === height],
      'Top sheet': ['Search', (box) => box.y === 0 && box.width === width],
      'Bottom sheet': ['Choose a file', (box) => box.y + box.height === height && box.width === width],
      'Full sheet': ['Everything', (box) => box.width === width && box.height === height],
    };
    for (const [name, [title, right]] of Object.entries(sides)) {
      await show(page, name, title);
      const box = await restingBox(dialog(page, title));
      assert.ok(right(box), `${name} ${JSON.stringify(box)}`);
      await button(dialog(page, title), 'Done').click();
      await gone(dialog(page, title));
      await eventually(() => focused(page), name);
    }
  },

  async 'sheet: start is the right side in right to left'(page) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await show(page, 'Start sheet', 'Filters');
    const box = await restingBox(dialog(page, 'Filters'));
    assert.equal(box.x + box.width, page.viewportSize().width);
  },

  async 'windows: each says what opened and closed it'(page) {
    const at = page.getByRole('dialog', { name: 'Reasons', exact: true }).or(question(page, 'Reasons'));
    const closes = async (name, close, reason) => {
      await button(page, name).click();
      await at.waitFor();
      await settle(page);
      await close();
      await gone(at);
      await reports(page, ['why=true trigger', `why=false ${reason}`], name);
    };
    const escape = () => page.keyboard.press('Escape');
    const outside = () => page.mouse.click(5, 5);
    await closes('Why dialog', () => button(at, 'By code').click(), 'code');
    await closes('Why dialog', () => button(at, 'Close').click(), 'close');
    await closes('Why dialog', outside, 'outside');
    await closes('Why sheet', escape, 'escape');
    await closes('Why drawer', escape, 'escape');
    await closes('Why drawer', outside, 'outside');
    await closes('Why question', () => button(at, 'Cancel').click(), 'close');
    await closes('Why question', () => button(at, 'Continue').click(), 'confirm');
    await closes('Why popover', escape, 'escape');
    await closes('Why popover', () => button(page, 'Why popover').click(), 'trigger');
  },

  async 'popover: opens beside its trigger, takes focus and gives it back'(page) {
    await show(page, 'Rename view', 'Rename');
    const at = dialog(page, 'Rename');
    await eventually(() => focused(page), 'View name');
    assert.equal(await button(page, 'Rename view').getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await reachable(at.getByRole('button')), [true, true]);
    await button(at, 'Save').click();
    await gone(at);
    await eventually(() => focused(page), 'Rename view');
    await button(page, 'Rename view').click();
    await at.waitFor();
    await page.mouse.click(1270, 890);
    await gone(at, 'an outside press left it open');
    assert.deepEqual(await reported(page), ['rename-view=true', 'rename-view=false', 'rename-view=true', 'rename-view=false']);
  },

  async 'popover: as wide as its trigger, above it, and Tab stays in a modal one'(page) {
    const name = 'A trigger that is rather wide';
    const from = await button(page, name).boundingBox();
    await show(page, name, 'As wide as the trigger');
    const at = dialog(page, 'As wide as the trigger');
    const box = await restingBox(at);
    assert.ok(Math.abs(box.width - from.width) < 1 && Math.abs(box.x - from.x) < 1, JSON.stringify([box, from]));
    assert.ok(box.y + box.height <= from.y || box.y >= from.y + from.height, 'it covers its trigger');
    await trapped(page, at, 3);
  },

  async 'popover: stands beside another element, and its arrow points at it'(page) {
    const anchor = await page.locator('#anchor').boundingBox();
    await show(page, 'At the field', 'At the field below');
    const box = await restingBox(dialog(page, 'At the field below'));
    assert.ok(Math.abs(box.x - (anchor.x + anchor.width) - 12) < 1.5, JSON.stringify([box, anchor]));
    const arrow = await dialog(page, 'At the field below').locator('.fs-arrow').boundingBox();
    assert.ok(arrow.x < box.x && Math.abs(arrow.y + arrow.height / 2 - (anchor.y + anchor.height / 2)) < 3, JSON.stringify([arrow, anchor]));
  },

  async 'tooltip: opens on hover, closes on leaving, and names or describes its button'(page) {
    await button(page, 'Add a row').waitFor();
    await button(page, 'Save').hover();
    await eventually(() => tips(page).then((all) => all.length), 1);
    assert.match((await tips(page))[0], /^Saves every change/);
    assert.match(await button(page, 'Save').evaluate((el) => document.getElementById(el.getAttribute('aria-describedby'))?.textContent), /Saves every change/);
    assert.match(await button(page, 'Save').getAttribute('aria-keyshortcuts'), /\+S$/i);
    await page.mouse.move(1270, 5);
    await eventually(() => tips(page), []);
  },

  async 'tooltip: opens on keyboard focus, Escape closes it'(page) {
    await button(page, 'Add a row').focus();
    await page.keyboard.press('Tab');
    await eventually(() => focused(page), 'Save');
    await eventually(() => tips(page).then((all) => all.map((one) => one.startsWith('Saves every change'))), [true]);
    await page.keyboard.press('Escape');
    await eventually(() => tips(page), []);
    assert.equal(await focused(page), 'Save');
  },

  async 'tooltip: explains a button that is off'(page) {
    await button(page, 'Publish').hover();
    await eventually(() => tips(page), ['Give it a title first']);
    await button(page, 'Publish').click({ force: true });
    assert.deepEqual(await reported(page), [], 'a disabled button was pressed');
  },

  async 'tooltip: focus that a dialog moves does not open one'(page) {
    const title = 'Opened from a button with a tooltip';
    await button(page, 'Both').hover();
    await eventually(() => tips(page), ['Opens a dialog']);
    await button(page, 'Both').click();
    await dialog(page, title).waitFor();
    await eventually(() => dialog(page, title).evaluate((el) => el.contains(document.activeElement)), true);
    await pause(page, 900);
    assert.deepEqual(await tips(page), []);
    await page.mouse.move(1270, 5);
    await page.keyboard.press('Escape');
    await gone(dialog(page, title));
    await eventually(() => focused(page), 'Both');
    await pause(page, 900);
    assert.deepEqual(await tips(page), [], 'the returned focus opened it');
  },

  async 'menu: opens by keyboard on the first row, letters and arrows move, disabled rows do nothing'(page) {
    await button(page, 'Actions').focus();
    await page.keyboard.press('Enter');
    await eventually(() => focused(page).then((name) => name.startsWith('Rename')), true);
    await page.keyboard.press('ArrowDown');
    await eventually(() => focused(page).then((name) => name.startsWith('Download')), true);
    await page.keyboard.type('cou');
    await eventually(() => focused(page), 'Count');
    await page.keyboard.press('End');
    await eventually(() => focused(page).then((name) => name.startsWith('Delete')), true);
    await item(page, 'Locked').click({ force: true });
    await pause(page, 100);
    assert.equal(await menus(page), 1);
    assert.deepEqual(await reported(page), []);
    await page.keyboard.press('Escape');
    await eventually(() => menus(page), 0);
    await eventually(() => focused(page), 'Actions');
  },

  async 'menu: tells which row, closes, and a row can keep it open'(page) {
    await openMenu(page);
    await item(page, 'Count').click();
    await reports(page, ['select=Count']);
    assert.equal(await menus(page), 1);
    await item(page, 'Rename').click();
    await eventually(() => menus(page), 0);
    await reports(page, ['rename=own', 'select=Rename']);
    await eventually(() => focused(page), 'Actions');
    await button(page, 'Off').click({ force: true });
    await pause(page, 150);
    assert.equal(await menus(page), 0, 'a disabled menu opened');
  },

  async 'menu: checkbox and radio rows change and stay open'(page) {
    await openMenu(page);
    const state = (name, role) => item(page, name, role).getAttribute('aria-checked');
    assert.equal(await state('Status bar', 'menuitemcheckbox'), 'true');
    await item(page, 'Status bar', 'menuitemcheckbox').click();
    await eventually(() => state('Status bar', 'menuitemcheckbox'), 'false');
    await item(page, 'Minimap', 'menuitemcheckbox').focus();
    await page.keyboard.press('Space');
    await eventually(() => state('Minimap', 'menuitemcheckbox'), 'false');
    await item(page, 'Right', 'menuitemradio').click();
    await eventually(async () => [await state('Right', 'menuitemradio'), await state('Bottom', 'menuitemradio')], ['true', 'false']);
    await item(page, 'Hidden', 'menuitemradio').click({ force: true });
    assert.equal(await state('Hidden', 'menuitemradio'), 'false');
    assert.equal(await menus(page), 1);
    assert.deepEqual(await reported(page), ['minimap=false']);
    await page.keyboard.press('Escape');
    await eventually(() => menus(page), 0);
    await openMenu(page);
    assert.equal(await state('Minimap', 'menuitemcheckbox'), 'false', 'the menu forgot it');
  },

  async 'menu: submenus open under the pointer and choose'(page) {
    await openMenu(page);
    await item(page, 'Move to').hover();
    await item(page, 'Archive').waitFor();
    await item(page, 'Team').hover();
    await item(page, 'Research').click();
    await eventually(() => menus(page), 0);
    await reports(page, ['select=Research']);
  },

  async 'menu: a submenu stays beside its row'(page) {
    // Too low for the whole menu, so the browser tries it on the other side of the button too.
    await openMenu(page);
    const row = await item(page, 'Move to').boundingBox();
    await item(page, 'Move to').hover();
    await item(page, 'Archive').waitFor();
    await pause(page, 200);
    const at = await item(page, 'Archive').boundingBox();
    assert.ok(Math.abs(at.y - row.y) < 12, `the row is at ${row.y}, its submenu at ${at.y}`);
    assert.ok(at.x >= row.x + row.width - 8, 'it covers its row');
  },

  async 'menu: submenus open and close with the arrow keys'(page) {
    await button(page, 'Actions').focus();
    await page.keyboard.press('Enter');
    await eventually(() => focused(page).then((name) => name.startsWith('Rename')), true);
    await page.keyboard.type('mov');
    await eventually(() => focused(page), 'Move to');
    await page.keyboard.press('ArrowRight');
    await eventually(() => focused(page), 'Archive');
    await page.keyboard.press('ArrowLeft');
    await eventually(() => focused(page), 'Move to');
    await eventually(() => menus(page), 1);
    await page.keyboard.press('ArrowRight');
    await eventually(() => focused(page), 'Archive');
    await page.keyboard.press('Enter');
    await eventually(() => menus(page), 0);
    await reports(page, ['select=Archive']);
    await eventually(() => focused(page), 'Actions');
  },

  async 'menu: a link row is a link'(page) {
    await openMenu(page);
    assert.equal(await item(page, 'Open the docs').getAttribute('href'), '#docs');
    await item(page, 'Open the docs').click();
    await eventually(() => page.url().endsWith('#docs'), true);
    await eventually(() => menus(page), 0);
  },

  async 'menu: a link that is off goes nowhere'(page) {
    const before = page.url();
    await openMenu(page);
    await item(page, 'Old docs').click({ force: true });
    await pause(page, 150);
    assert.equal(page.url(), before);
    assert.equal(await menus(page), 1);
  },

  async 'menu: a busy button and one that is off open none and run nothing'(page) {
    for (const name of ['Busy', 'Closed']) {
      await button(page, name).click({ force: true });
      await button(page, name).focus();
      for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Space']) await page.keyboard.press(key);
      await pause(page, 200);
      assert.equal(await menus(page), 0, name);
    }
    assert.deepEqual(await reported(page), []);
  },

  async 'menu: a button with a tooltip and a menu shows one at a time'(page) {
    await button(page, 'More').or(button(page, 'More actions')).hover();
    await eventually(() => tips(page), ['More actions']);
    await button(page, 'More').or(button(page, 'More actions')).click();
    await eventually(() => menus(page), 1);
    await eventually(() => tips(page), []);
  },

  async 'menu: has the focus after a press as long as a person makes'(page) {
    await button(page, 'Actions').click({ delay: 120 });
    await settle(page);
    await page.keyboard.type('cou');
    await eventually(() => focused(page), 'Count');
    await page.keyboard.press('Escape');
    await eventually(() => focused(page), 'Actions');
  },

  async 'menu: rows the app draws keep their names for typing'(page) {
    await openMenu(page, 'Own rows');
    await page.getByRole('menu').getByText('Grace Example').waitFor();
    await page.keyboard.type('gr');
    await eventually(() => focused(page), 'Grace Example');
    await page.keyboard.press('Enter');
    await reports(page, ['select=Grace']);
  },

  async 'context menu: opens at the pointer and by keyboard'(page) {
    const area = page.locator('#area');
    await area.click({ button: 'right', position: { x: 40, y: 20 } });
    await item(page, 'Delete').waitFor();
    const from = await area.boundingBox();
    const box = await restingBox(page.getByRole('menu'));
    assert.ok(Math.abs(box.x - from.x - 40) < 8, JSON.stringify([box, from]));
    await item(page, 'Delete').click();
    await eventually(() => menus(page), 0);
    await reports(page, ['select=Delete']);
    await area.focus();
    // What a browser sends for Shift+F10 and the menu key. No key does on a Mac, so the test cannot press one.
    await area.evaluate((el) => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 0 })));
    await eventually(() => menus(page), 1);
    await page.keyboard.press('Escape');
    await eventually(() => menus(page), 0);
    await eventually(() => focused(page), 'Right click here');
  },

  async 'context menu: a long press opens it, a short one or a scroll does not'(page) {
    const touch = (type, y = 20) =>
      page.locator('#area').evaluate(
        (el, [type, y]) => {
          const box = el.getBoundingClientRect();
          el.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, cancelable: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX: box.x + 40, clientY: box.y + y }));
        },
        [type, y],
      );
    await touch('pointerdown');
    await pause(page, 100);
    await touch('pointerup');
    await touch('pointerdown');
    await touch('pointermove', 60);
    await pause(page, 900);
    await touch('pointerup', 60);
    assert.equal(await menus(page), 0);
    await touch('pointerdown');
    await eventually(() => menus(page), 1);
    await touch('pointerup');
    await pause(page, 300);
    assert.equal(await menus(page), 1, 'lifting the finger closed it');
  },
};
