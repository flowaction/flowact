// Scenarios of ui-feedback-<framework>.html: toasts, progress, pages, writing direction, date fields and calendars.
import assert from 'node:assert/strict';
import { button, eventually, focused, pause, reported, reports, restingBox } from '../ui-kit-overlays-page.mjs';

const region = (page, name = 'Notifications') => page.getByRole('region', { name, exact: true });
const toasts = (page, name) => region(page, name).getByRole('listitem');
/** The toasts have come in. One rests at the edge of the screen for some 50 ms first, and a press there misses it as it moves. */
const settled = (page, name) =>
  eventually(
    () =>
      region(page, name).evaluate(
        (el) => el.querySelector('.fs-toast') !== null && !el.querySelector('[data-starting-style]') && el.getAnimations({ subtree: true }).every((one) => one.effect.getComputedTiming().iterations === Infinity),
      ),
    true,
    'the toasts did not come to rest',
  );
const press = async (page, ...names) => {
  for (const name of names) await button(page.locator('#toasts'), name).click();
};
/** What the app-wide live region of this politeness says. The toasts themselves are not in one. */
const announced = (page, role) => page.getByRole(role).allTextContents().then((all) => all.map((text) => text.trim()).filter(Boolean));
const away = (page) => page.mouse.move(640, 600);

const field = (at, name) => at.getByRole('group', { name, exact: true });
const parts = (at, name) => field(at, name).getByRole('spinbutton');
/** The date a field shows, in the order its language writes it. */
const shown = (at, name) => parts(at, name).evaluateAll((all) => all.map((one) => one.value ?? one.textContent).join('/'));
const type = async (page, name, digits) => {
  await parts(page, name).first().click();
  await page.keyboard.type(digits);
};
const calendar = (page, name) => page.getByRole('group', { name, exact: true }).filter({ has: page.getByRole('grid') });
const day = (at, text) => at.getByRole('gridcell', { name: new RegExp(`, ${text}, `) });
const sent = async (page) => {
  await reported(page);
  await button(page, 'Send').click();
  await pause(page, 100);
  const form = (await reported(page)).find((line) => line.startsWith('form='));
  return form === undefined ? null : Object.fromEntries(new URLSearchParams(form.slice(5)));
};
const FORM = { due: '2026-12-24', workday: '2026-12-23', from: '2026-12-28', to: '2027-01-05' };

export const SCENARIOS = {
  async 'toast: its landmark is on the page only while a toast shows'(page) {
    assert.equal(await region(page).count(), 0, 'an empty landmark before the first toast');
    await press(page, 'Loading');
    await toasts(page).getByText('Working').waitFor();
    await press(page, 'Dismiss all');
    await eventually(() => region(page).count(), 0, 'the landmark stayed after the last toast');
  },

  async 'toast: the pointer on it holds the time'(page) {
    await press(page, 'Second queue');
    // It shows for a second.
    await settled(page, 'Second');
    await toasts(page, 'Second').hover();
    await pause(page, 1800);
    assert.equal(await toasts(page, 'Second').count(), 1, 'it closed under the pointer');
    await away(page);
    await eventually(() => toasts(page, 'Second').count(), 0, 'it stayed after the pointer left');
  },

  async 'toast: its key moves focus in, holds the time, and moves focus back'(page) {
    await press(page, 'Second queue');
    await away(page);
    await page.keyboard.press('Alt+t');
    await eventually(() => toasts(page, 'Second').evaluate((el) => el === document.activeElement), true, 'the key did not reach the toast');
    await pause(page, 1800);
    assert.equal(await toasts(page, 'Second').count(), 1, 'it closed under the focus');
    await page.keyboard.press('Alt+t');
    await eventually(() => focused(page), 'Second queue');
    await eventually(() => toasts(page, 'Second').count(), 0);
  },

  async 'toast: Escape and the close button close it, and focus is not lost'(page) {
    await press(page, 'Action');
    await page.keyboard.press('F6');
    await eventually(() => focused(page), 'Task deleted');
    await page.keyboard.press('Escape');
    await eventually(() => toasts(page).count(), 0);
    await eventually(() => focused(page), 'Action');
    await press(page, 'Link');
    await settled(page);
    await button(region(page).getByRole('listitem', { name: 'Report ready' }), 'Close').click();
    await eventually(() => toasts(page).count(), 0);
    assert.notEqual(await focused(page), 'body');
  },

  async 'toast: three show, the fourth waits for a place'(page) {
    await press(page, 'Action', 'Link', 'Stay', 'Loading');
    await eventually(() => toasts(page).count(), 3);
    await settled(page);
    await toasts(page).first().hover();
    await button(toasts(page), 'Close').first().click();
    await eventually(() => toasts(page).count(), 3, 'the waiting one did not come');
    await press(page, 'Dismiss all');
    await eventually(() => toasts(page).count(), 0);
  },

  async 'toast: stands in the corner asked for and moves'(page) {
    await press(page, 'Stay');
    const end = await restingBox(toasts(page));
    assert.ok(end.x + end.width > 1240 && end.y + end.height > 860, JSON.stringify(end));
    await press(page, 'Move to top');
    await eventually(async () => {
      const box = await toasts(page).boundingBox();
      return Math.abs(box.x + box.width / 2 - 640) < 12 && box.y < 40;
    }, true, 'it is not in the middle of the top');
  },

  async 'toast: start is the right side in right to left'(page) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await press(page, 'Second queue');
    await settled(page, 'Second');
    await toasts(page, 'Second').hover();
    const box = await restingBox(toasts(page, 'Second'));
    assert.ok(box.x > 640 && box.y < 40, JSON.stringify(box));
  },

  async 'toast: an update changes the toast that shows'(page) {
    await press(page, 'Loading');
    await toasts(page).getByText('Working').waitFor();
    await press(page, 'Update');
    await toasts(page).getByText('Done').waitFor();
    assert.equal(await toasts(page).count(), 1);
    await eventually(() => announced(page, 'status').then((all) => all.some((text) => text.includes('Done'))), true, 'the change was not read out');
  },

  async 'toast: a promise says loading, then how it ended'(page) {
    await press(page, 'Promise', 'Failing promise');
    await eventually(() => toasts(page).getByText('Uploading').count(), 2);
    await toasts(page).getByText('Uploaded plan.pdf').waitFor();
    await toasts(page).getByText('Upload failed').waitFor();
    await toasts(page).getByText('No network').waitFor();
    assert.equal(await toasts(page).count(), 2);
    await press(page, 'Dismiss all', 'Promise');
    await toasts(page).getByText('Uploading').waitFor();
    await press(page, 'Dismiss all');
    await pause(page, 1300);
    assert.equal(await toasts(page).count(), 0, 'a promise closed while loading came back');
  },

  async 'toast: what the loading said and offered goes when the work ends'(page) {
    await press(page, 'Cancellable');
    await button(toasts(page), 'Cancel').waitFor();
    await toasts(page).getByText('Two files').waitFor();
    await away(page);
    await pause(page, 700);
    assert.equal(await toasts(page).getByText('Sending').count(), 1, 'a duration closed it before the work ended');
    await toasts(page).getByText('Sent').waitFor();
    assert.deepEqual([await button(toasts(page), 'Cancel').count(), await toasts(page).getByText('Two files').count()], [0, 0]);
  },

  async 'toast: danger interrupts a screen reader, the rest wait'(page) {
    await press(page, 'Info');
    await eventually(() => announced(page, 'status').then((all) => all.some((text) => text.includes('A new version is out') && text.includes('Reload to get it.'))), true);
    assert.deepEqual(await announced(page, 'alert'), []);
    await press(page, 'Danger');
    await eventually(() => announced(page, 'alert').then((all) => all.some((text) => text.includes('The task was not saved'))), true);
  },

  async 'toast: an action runs once and closes it, a link is a link'(page) {
    await press(page, 'Action');
    await settled(page);
    await button(toasts(page), 'Undo').click();
    await eventually(() => toasts(page).count(), 0);
    assert.deepEqual(await reported(page), ['toast=undo']);
    await press(page, 'Link');
    await settled(page);
    await toasts(page).getByRole('link', { name: 'Open' }).click();
    assert.ok(page.url().endsWith('#report'), page.url());
  },

  async 'toast: a press counts though a new toast moves the button'(page) {
    const arrive = () => button(page.locator('#toasts'), 'Info').evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await press(page, 'Action');
    await settled(page);
    await button(toasts(page), 'Undo').hover();
    await page.mouse.down();
    await arrive();
    await pause(page, 400);
    await page.mouse.up();
    await eventually(() => reported(page), ['toast=undo']);
    await pause(page, 150);
    assert.deepEqual(await reported(page), [], 'it ran twice');
  },

  async 'toast: a press taken off the button does nothing'(page) {
    await press(page, 'Action');
    await settled(page);
    await button(toasts(page), 'Undo').hover();
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await pause(page, 200);
    assert.deepEqual(await reported(page), []);
  },

  async 'toast: one that cannot be dismissed has no close button'(page) {
    await press(page, 'Stay');
    await toasts(page).waitFor();
    assert.equal(await toasts(page).getByRole('button').count(), 0);
    await page.keyboard.press('F6');
    await page.keyboard.press('Escape');
    await pause(page, 400);
    assert.equal(await toasts(page).count(), 1);
    await press(page, 'Dismiss all');
    await eventually(() => toasts(page).count(), 0);
  },

  async 'toast: shows over a dialog and can be pressed without closing it'(page) {
    await press(page, 'Open dialog');
    const dialog = page.getByRole('dialog', { name: 'Pick a day' });
    await button(dialog, 'Toast from dialog').click();
    await settled(page);
    await button(page, 'Undo').click();
    await reports(page, ['toast=over']);
    await pause(page, 300);
    assert.ok(await dialog.isVisible(), 'pressing the toast closed the dialog');
    await button(dialog, 'Toast from dialog').click();
    await settled(page);
    await region(page).getByRole('button', { name: 'Close' }).click();
    await pause(page, 300);
    assert.ok(await dialog.isVisible(), 'closing the toast closed the dialog');
  },

  async 'pagination: at each end the step that way is off and focus stays'(page) {
    const nav = page.getByRole('navigation', { name: 'Pagination' });
    const current = () => nav.locator('[aria-current=page]').textContent().then((text) => text.trim());
    assert.equal(await current(), '6');
    await button(nav, 'Page 1').click();
    await eventually(current, '1');
    assert.ok(await button(nav, 'Previous page').isDisabled());
    await button(nav, 'Page 2').click();
    await button(nav, 'Previous page').focus();
    await page.keyboard.press('Enter');
    await eventually(current, '1');
    assert.notEqual(await focused(page), 'body', 'the step that went off took the focus with it');
    await button(nav, 'Page 20').click();
    await eventually(current, '20');
    assert.ok(await button(nav, 'Next page').isDisabled());
    assert.equal((await nav.getByRole('status').textContent()).trim(), 'Page 20 of 20');
    assert.deepEqual(await reported(page), ['page=1', 'page=2', 'page=1', 'page=20']);
  },

  async 'pagination: works with the keyboard'(page) {
    const nav = page.getByRole('navigation', { name: 'Pagination' });
    await button(nav, 'Page 7').focus();
    await page.keyboard.press('Enter');
    await eventually(() => focused(page), 'Page 7', 'the chosen page lost focus');
    await button(nav, 'Next page').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Space');
    await reports(page, ['page=7', 'page=8', 'page=9']);
  },

  async 'pagination: with addresses the pages are links'(page) {
    const nav = page.getByRole('navigation', { name: 'Results' });
    assert.equal(await nav.getByRole('link', { name: 'Page 11', exact: true }).getAttribute('href'), '#page-11');
    await nav.getByRole('link', { name: 'Last page' }).click();
    assert.ok(page.url().endsWith('#page-20'), page.url());
    await eventually(() => nav.locator('[aria-current=page]').textContent().then((text) => text.trim()), '20');
    for (const one of await page.getByRole('navigation', { name: 'Seiten' }).getByRole('button').all()) assert.ok(await one.isDisabled());
  },

  async 'pagination: a router takes the press, of the current page too'(page, { fw }) {
    const nav = page.getByRole('navigation', { name: 'Routed' });
    const link = (name) => nav.getByRole('link', { name, exact: true });
    const current = () => nav.locator('[aria-current=page]').textContent().then((text) => text.trim());
    const before = page.url();
    await link('Page 3').click();
    await eventually(current, '3');
    await link('Next page').click();
    await eventually(current, '4');
    await link('Page 4').click();
    await pause(page, 100);
    assert.deepEqual(await reported(page), ['route=3', 'route=4', 'route=4']);
    assert.equal(page.url(), before, 'the browser followed the link');
    if (fw === 'react' || fw === 'vue') assert.ok(await link('Page 5').evaluate((el) => el.hasAttribute('data-router')), 'not the link of the router');
    await link('Page 5').click();
    await eventually(current, '5');
    assert.equal(await link('Next page').getAttribute('href'), null, 'the step past the end leads somewhere');
  },

  async 'progress: an unknown value is unknown, a known one is said in words'(page) {
    const bar = (name) => page.getByRole('progressbar', { name, exact: true });
    const state = (name) => bar(name).evaluate((el) => [el.position < 0 || el.getAttribute('aria-valuenow') === null && el.localName !== 'progress', el.getAttribute('aria-valuetext')]);
    assert.deepEqual(await state('Import'), [true, null]);
    assert.deepEqual(await state('Counting'), [true, 'Counting files']);
    assert.deepEqual(await state('Files'), [false, '3 of 12 files']);
    assert.equal(await bar('Upload').evaluate((el) => el.position), 0.4);
    assert.ok(await page.locator('#progress').getByText('40%').isVisible());
  },

  async 'direction: a part of the page in right to left takes its lists along'(page) {
    assert.equal((await page.locator('#direction').textContent()).trim(), 'rtl');
    await page.getByRole('combobox', { name: 'RTL select' }).click();
    const direction = (locator) => locator.evaluate((el) => getComputedStyle(el).direction);
    const list = page.getByRole('listbox').filter({ visible: true });
    await list.waitFor();
    assert.equal(await direction(list), 'rtl');
    await page.keyboard.press('Escape');
    await button(page, 'Choose RTL date date').click();
    assert.equal(await direction(page.getByRole('dialog', { name: 'Choose RTL date date' })), 'rtl');
    await page.keyboard.press('Escape');
    const nav = page.getByRole('navigation', { name: 'RTL pages' });
    const [previous, next] = [await button(nav, 'Previous page').boundingBox(), await button(nav, 'Next page').boundingBox()];
    assert.ok(previous.x > next.x, 'the pages run left to right');
  },

  async 'date picker: its label focuses it and typing gives a date'(page) {
    await page.getByText('Due', { exact: true }).click();
    await eventually(() => focused(page), 'month, Due');
    await page.keyboard.type('01022027');
    await eventually(() => reported(page).then((all) => all.at(-1)), 'due=2027-01-02');
    assert.equal(await shown(page, 'Due'), '01/02/2027');
    assert.deepEqual(await sent(page), { ...FORM, due: '2027-01-02' });
  },

  async 'date picker: focus() of the element a ref holds reaches the date'(page) {
    for (const [name, control, cls] of [['Due', 'month, Due', '.fs-date-picker'], ['Day', 'Thursday, December 24, 2026', '.fs-calendar']]) {
      await page.getByRole('group', { name, exact: true }).first().evaluate((el, cls) => el.closest(cls).focus(), cls);
      await eventually(() => focused(page), control);
    }
  },

  async 'date picker: a typed day that cannot be picked is said and stops the form'(page) {
    for (const digits of ['12262026', '01162027', '12042026']) {
      await type(page, 'Workday', digits);
      await page.keyboard.press('Tab');
      await page.getByText('This date is not available').waitFor();
      assert.equal(await parts(page, 'Workday').first().getAttribute('aria-invalid'), 'true');
      assert.equal(await sent(page), null, `${digits} went out`);
    }
    await type(page, 'Workday', '12282026');
    await eventually(() => page.getByText('This date is not available').count(), 0);
    assert.deepEqual(await sent(page), { ...FORM, workday: '2026-12-28' });
  },

  async 'date picker: the calendar keeps days that cannot be picked out'(page) {
    await button(page, 'Choose Workday date').click();
    const open = page.getByRole('dialog', { name: 'Choose Workday date' });
    assert.ok(await button(open, 'Previous month').isDisabled(), 'before the first day');
    for (const text of ['December 27', 'December 4']) {
      assert.equal(await day(open, text).getAttribute('aria-disabled'), 'true');
      await day(open, text).click({ force: true });
    }
    assert.ok(await open.isVisible());
    assert.deepEqual(await reported(page), []);
    await day(open, 'December 28').click();
    await eventually(() => open.isVisible(), false);
    await reports(page, ['workday=2026-12-28']);
    await eventually(() => focused(page).then((name) => /Workday/.test(name)), true, 'focus did not come back');
  },

  async 'date picker: days booked while the calendar is open are taken out of it, and focus stays'(page) {
    await button(page, 'Load booked days').click();
    await button(page, 'Choose Workday date').click();
    const open = page.getByRole('dialog', { name: 'Choose Workday date' });
    const booked = day(open, 'December 22');
    assert.equal(await booked.getAttribute('aria-disabled'), null, 'free as it opens');
    await page.keyboard.press('ArrowRight');
    const at = await focused(page);
    await eventually(() => booked.getAttribute('aria-disabled'), 'true', 'the open calendar did not follow');
    assert.equal(await focused(page), at);
    await booked.click({ force: true });
    assert.ok(await open.isVisible());
    assert.deepEqual(await reported(page), []);
  },

  async 'date picker: a range takes two days and the form gets both names'(page) {
    await button(page, 'Choose Trip dates').click();
    const open = page.getByRole('dialog', { name: 'Choose Trip dates' });
    await day(open, 'December 10').click();
    await day(open, 'December 8').click();
    await eventually(() => reported(page).then((all) => all.at(-1)), 'trip={"start":"2026-12-08","end":"2026-12-10"}', 'the earlier day is the start');
    assert.deepEqual(await sent(page), { ...FORM, from: '2026-12-08', to: '2026-12-10' });
    await eventually(() => calendar(page, 'Stay').locator('td[aria-selected=true]').count(), 3, 'the calendar with the same value');
  },

  async 'date picker: clear empties it, the form sends nothing, required stops it'(page) {
    await button(page, 'Clear Trip').click();
    await reports(page, ['trip=null']);
    assert.equal(await button(page, 'Clear Trip').isVisible(), false);
    assert.deepEqual(await sent(page), { due: FORM.due, workday: FORM.workday });
    await button(page, 'Clear Due').click();
    await reports(page, ['due=null']);
    assert.equal(await sent(page), null, 'an empty required date went out');
  },

  async 'date picker: a reset puts the first dates back'(page) {
    await type(page, 'Workday', '12282026');
    await button(page, 'Clear Trip').click();
    await button(page, 'Reset').click();
    await eventually(() => shown(page, 'Workday'), '12/23/2026');
    await eventually(() => shown(page, 'Trip start'), '12/28/2026');
    assert.deepEqual(await sent(page), FORM);
  },

  async 'date picker: a date the app refuses goes back once the field is left'(page) {
    await type(page, 'Frozen', '05052027');
    await eventually(() => reported(page).then((all) => all.at(-1)), 'frozen=2027-05-05');
    await page.getByRole('heading', { level: 1 }).click();
    await eventually(() => shown(page, 'Frozen'), '01/02/2026');
  },

  async 'date picker: read only shows its date and takes no other, disabled sends nothing'(page) {
    await type(page, 'Read only', '05052027');
    assert.equal(await shown(page, 'Read only'), '12/24/2026');
    assert.equal(await button(page, 'Choose Read only date').count(), 0);
    assert.ok(await button(page, 'Choose Off date').isDisabled());
    assert.equal('off' in (await sent(page)), false);
  },

  async 'date picker: another language orders the parts and names them'(page) {
    assert.equal(await shown(page, 'Termin'), '24/12/2026');
    await button(page, 'Choose Termin date').click();
    const open = page.getByRole('dialog', { name: 'Choose Termin date' });
    assert.equal((await open.getByRole('heading', { level: 2 }).first().textContent()).trim(), 'Dezember 2026');
    assert.ok(await button(open, 'Nächster Monat').isVisible());
    assert.equal(await open.getByRole('columnheader', { name: 'Montag' }).evaluate((el) => el.cellIndex), 1);
  },

  async 'date picker: Escape in a dialog closes the calendar first, then the dialog'(page) {
    await press(page, 'Open dialog');
    const dialog = page.getByRole('dialog', { name: 'Pick a day' });
    await button(dialog, 'Choose In dialog date').click();
    const open = page.getByRole('dialog', { name: 'Choose In dialog date' });
    await open.waitFor();
    await page.keyboard.press('Escape');
    await eventually(() => open.isVisible(), false);
    assert.ok(await dialog.isVisible(), 'one Escape closed both');
    await page.keyboard.press('Escape');
    await eventually(() => dialog.count(), 0);
    await eventually(() => focused(page), 'Open dialog');
  },

  async 'calendar: does not take focus when the page opens'(page) {
    assert.equal(await focused(page), 'body');
  },

  async 'calendar: arrow keys move, Enter picks, a closed day is refused'(page) {
    const at = calendar(page, 'Day');
    assert.equal(await at.locator('td[tabindex="0"]').count(), 1, 'one stop for Tab');
    await day(at, 'December 24').focus();
    for (const [key, want] of [['ArrowRight', 'Friday, December 25, 2026'], ['ArrowUp', 'Friday, December 18, 2026'], ['ArrowLeft', 'Thursday, December 17, 2026']]) {
      await page.keyboard.press(key);
      await eventually(() => focused(page), want);
    }
    await page.keyboard.press('Enter');
    await reports(page, ['day=2026-12-17']);
    await eventually(() => focused(page), 'Thursday, December 17, 2026', 'picking lost the focus');
    assert.equal(await at.locator('td[aria-selected=true]').getAttribute('aria-label'), 'Thursday, December 17, 2026');
    for (const key of ['ArrowRight', 'ArrowRight', 'Enter']) await page.keyboard.press(key);
    await day(at, 'December 20').click({ force: true });
    await pause(page, 100);
    assert.deepEqual(await reported(page), [], 'a weekend was picked');
  },

  async 'calendar: the keys turn the month and focus follows'(page) {
    const at = calendar(page, 'Day');
    await day(at, 'December 31').focus();
    await page.keyboard.press('ArrowRight');
    await eventually(() => focused(page), 'Friday, January 1, 2027');
    await page.keyboard.press('PageDown');
    await eventually(() => focused(page), 'Monday, February 1, 2027');
    assert.equal((await at.getByRole('heading', { level: 2 }).textContent()).trim(), 'February 2027');
  },

  async 'calendar: a week starts on Monday unless the app says otherwise'(page) {
    const first = (at) => at.getByRole('columnheader').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')).find(Boolean));
    const at = calendar(page, 'Day');
    assert.equal(await first(at), 'Monday');
    await day(at, 'December 24').focus();
    await page.keyboard.press('Home');
    await eventually(() => focused(page), 'Monday, December 21, 2026');
    await page.keyboard.press('End');
    await eventually(() => focused(page), 'Sunday, December 27, 2026');
    assert.equal(await first(calendar(page, 'Closed')), 'Sunday', 'weekStart 0');
    await button(page, 'Choose Due date').click();
    const open = page.getByRole('dialog', { name: 'Choose Due date' });
    assert.equal(await first(open), 'Monday', 'in a date picker');
  },

  async 'calendar: in right to left the left key goes on a day'(page) {
    await day(calendar(page, 'RTL calendar'), 'December 24').focus();
    await page.keyboard.press('ArrowLeft');
    await eventually(() => focused(page), 'Friday, December 25, 2026');
  },

  async 'calendar: a range runs over two months, whichever end comes first'(page) {
    const at = calendar(page, 'Stay');
    await day(at, 'January 6').click();
    const said = (words) => eventually(() => page.locator('#calendars').getByRole('status').filter({ hasText: words }).count(), 1, `${words} is not read out`);
    await said('Start marked. Choose the end date');
    assert.deepEqual(await reported(page), [], 'half a range was reported');
    await day(at, 'December 30').click();
    await reports(page, ['stay={"start":"2026-12-30","end":"2027-01-06"}']);
    await eventually(() => at.locator('td[aria-selected=true]').count(), 8);
    await said('Chose Wednesday, December 30, 2026 to Wednesday, January 6, 2027');
    await eventually(() => shown(page, 'Trip end'), '01/06/2027', 'the field with the same value');
  },

  async 'calendar: an unbroken range stops at a day that is taken'(page) {
    const at = calendar(page, 'Room');
    const off = (text) => day(at, text).getAttribute('aria-disabled');
    assert.equal(await off('December 18'), null, 'a range may start behind the taken day');
    await day(at, 'December 14').click();
    await eventually(() => off('December 17'), 'true', 'the days behind the taken one');
    assert.equal(await off('December 15'), null);
    await day(at, 'December 18').click({ force: true });
    await pause(page, 100);
    assert.deepEqual(await reported(page), [], 'the range ran over a taken day');
    await day(at, 'December 10').click();
    await reports(page, ['room={"start":"2026-12-10","end":"2026-12-14"}']);
    await eventually(() => off('December 17'), null, 'the next range may start anywhere');
  },

  async 'date picker: a typed range over a taken day is said'(page) {
    await type(page, 'Booking start', '12142026');
    await type(page, 'Booking end', '12182026');
    await page.keyboard.press('Tab');
    await page.getByText('This date is not available').waitFor();
    await type(page, 'Booking end', '12152026');
    await eventually(() => page.getByText('This date is not available').count(), 0);
  },

  async 'calendar: a disabled one takes neither pointer nor keys'(page) {
    const at = calendar(page, 'Closed');
    await day(at, 'December 10').click({ force: true });
    assert.equal(await at.locator('td[aria-selected=true]').getAttribute('aria-label'), 'Thursday, December 24, 2026');
    assert.equal(await day(at, 'December 10').getAttribute('aria-disabled'), 'true');
  },
};
