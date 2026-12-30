// Scenarios of ui-choices-<framework>.html.
import assert from 'node:assert/strict';
import { focusName, settle } from '../ui-basics-page.mjs';
import { becomes, described, focused, reported, translate } from '../ui-kit-page.mjs';

const box = (scope, name) => scope.getByRole('checkbox', { name, exact: true }).first();
const toggle = (page, name) => page.getByRole('switch', { name, exact: true });
const radios = (page, name) => page.getByRole('radiogroup', { name, exact: true });
const group = (page, name) => page.getByRole('group', { name, exact: true });
const tabs = (page, name) => page.getByRole('tablist', { name, exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const state = (control) => control.getAttribute('aria-checked');
const states = (scope, role = 'checkbox') => scope.getByRole(role).evaluateAll((all) => all.map((el) => el.getAttribute('aria-checked')).join(' '));
const pressed = (scope) => scope.getByRole('button').evaluateAll((all) => all.filter((el) => el.getAttribute('aria-pressed') === 'true').map((el) => el.getAttribute('aria-label') ?? el.textContent.trim()));
const data = (page) => page.evaluate(() => new URLSearchParams(new FormData(document.getElementById('form'))).toString());
/** The tab that is chosen, without its count. */
const chosen = async (list) => (await list.locator('[aria-selected=true]').innerText()).trim().split(/\s*\n/)[0];

export const SCENARIOS = {
  async 'checkbox: the box, its label and its description press it'(page) {
    const news = box(page, 'Newsletter');
    assert.deepEqual(await described(news), ['Once a month']);
    await news.click();
    await page.getByText('Newsletter', { exact: true }).click();
    const at = await page.getByText('Once a month', { exact: true }).boundingBox();
    await page.mouse.click(at.x + 4, at.y + at.height / 2);
    await news.press('Space');
    await becomes(() => state(news), 'false');
    assert.deepEqual(await reported(page), ['news=true', 'news=false', 'news=true', 'news=false']);
  },

  async 'checkbox: mixed says so, and a press makes it checked'(page) {
    const files = box(page, 'Some files');
    assert.equal(await state(files), 'mixed');
    await files.click();
    await becomes(() => state(files), 'true');
    await files.click();
    await becomes(() => state(files), 'false');
    assert.deepEqual(await reported(page), ['files=true', 'files=false']);
  },

  async 'checkbox: read only keeps its value and takes focus, disabled takes neither'(page) {
    const managed = box(page, 'Managed by your team');
    await managed.focus();
    assert.equal(await focused(managed), true);
    assert.equal(await managed.getAttribute('aria-readonly'), 'true');
    await page.keyboard.press('Space');
    await page.getByText('Managed by your team').click();
    await settle(page);
    assert.equal(await state(managed), 'true');
    assert.equal(await box(page, 'Always on').isDisabled(), true);
  },

  async 'checkbox: a link inside the label opens the link and nothing else'(page) {
    const accept = page.getByRole('checkbox', { name: /^I accept the\s+terms$/ });
    await page.getByRole('link', { name: 'terms', exact: true }).click();
    await becomes(() => page.evaluate(() => location.hash), '#terms');
    assert.equal(await state(accept), 'false');
    await page.getByText('I accept the').click({ position: { x: 5, y: 8 } });
    await becomes(() => state(accept), 'true');
  },

  async 'checkbox: one without a label is named by the app, and one can be marked wrong'(page) {
    assert.equal(await box(page, 'No text beside it').getAttribute('id'), 'bare');
    assert.equal(await box(page, 'Wrong').getAttribute('aria-invalid'), 'true');
  },

  async 'card: the whole box presses the control'(page) {
    for (const [control, text] of [
      [box(page, 'Card'), 'true'],
      [toggle(page, 'Card switch'), 'false'],
    ]) {
      assert.equal(await state(control), text);
      const card = await control.evaluate((el) => {
        const { right, top, height } = el.parentElement.getBoundingClientRect();
        el.scrollIntoView({ block: 'center' });
        const now = el.parentElement.getBoundingClientRect();
        return { x: right - 6, y: now.top + height / 2, top };
      });
      await page.mouse.click(card.x, card.y);
      await becomes(() => state(control), text === 'true' ? 'false' : 'true');
    }
  },

  async 'checkbox group: select all follows the items and leaves a disabled one alone'(page) {
    const days = group(page, 'Working days');
    assert.deepEqual(await described(days), ['Choose any']);
    assert.equal(await states(days), 'mixed true false false false');
    await box(days, 'Select all').click();
    await becomes(async () => (await states(days)).split(' ').slice(1), ['true', 'true', 'false', 'true']);
    assert.deepEqual(await reported(page), ['days=mon+tue+thu']);
    await box(days, 'Tuesday').click();
    await becomes(() => states(days), 'mixed true false false true');
    assert.deepEqual(await reported(page), ['days=mon+thu']);
  },

  async 'checkbox group: disabled and read only hold every item, and the texts can be replaced'(page) {
    assert.deepEqual(await group(page, 'Days off').getByRole('checkbox').evaluateAll((all) => all.map((el) => el.matches(':disabled,[aria-disabled=true]'))), [true, true, true, true]);
    const french = group(page, 'French days');
    const before = await states(french);
    await box(french, 'Monday').click();
    await box(french, 'Tout choisir').click();
    await settle(page);
    assert.equal(await states(french), before);
  },

  async 'radio: arrow keys move and choose, over the disabled one and around'(page) {
    const speeds = radios(page, 'Shipping speed');
    const radio = (name) => speeds.getByRole('radio', { name, exact: true });
    await speeds.getByText('Express', { exact: true }).click();
    await becomes(() => state(radio('Express')), 'true');
    await radio('Express').focus();
    await page.keyboard.press('ArrowDown');
    await becomes(async () => [await state(radio('Overnight')), await focused(radio('Overnight'))], ['true', true]);
    await page.keyboard.press('ArrowDown');
    await becomes(async () => [await state(radio('Standard')), await focused(radio('Standard'))], ['true', true]);
    await page.keyboard.press('ArrowUp');
    await becomes(() => focused(radio('Overnight')), true);
    assert.deepEqual(await reported(page), ['speed=express', 'speed=night', 'speed=standard', 'speed=night']);
    assert.deepEqual(await described(radio('Express')), ['Two days']);
  },

  async 'radio: one stop for Tab, on the chosen one'(page) {
    const across = radios(page, 'Across');
    assert.deepEqual(await across.getByRole('radio').evaluateAll((all) => all.filter((el) => !el.disabled && el.tabIndex === 0).map((el) => el.getAttribute('aria-checked'))), ['true']);
  },

  async 'radio: read only keeps the value and disabled refuses it'(page) {
    const fixed = radios(page, 'Read only');
    await fixed.getByRole('radio', { name: 'Tuesday' }).click();
    await fixed.getByRole('radio', { name: 'Monday' }).focus();
    await page.keyboard.press('ArrowRight');
    await settle(page);
    assert.equal(await states(fixed, 'radio'), 'true false false false');
    assert.deepEqual(await radios(page, 'All off').getByRole('radio').evaluateAll((all) => all.map((el) => el.matches(':disabled,[aria-disabled=true]'))), [true, true, true, true]);
  },

  async 'switch: a press on it, on its label and Space turn it'(page) {
    const dark = toggle(page, 'Dark mode');
    assert.deepEqual(await described(dark), ['With icons of its own']);
    await dark.click();
    await page.getByText('Dark mode', { exact: true }).click();
    await dark.press('Space');
    await becomes(() => state(dark), 'true');
    assert.deepEqual(await reported(page), ['dark=true', 'dark=false', 'dark=true']);
  },

  async 'switch: loading says busy, keeps focus and holds the value'(page) {
    const backups = toggle(page, 'Backups');
    await backups.focus();
    await page.keyboard.press('Space');
    await becomes(() => backups.getAttribute('aria-busy'), 'true');
    const held = await state(backups);
    assert.equal(await focused(backups), true);
    await page.keyboard.press('Space');
    await backups.click();
    await settle(page);
    assert.equal(await state(backups), held);
  },

  async 'switch: read only and disabled do not turn'(page) {
    const locked = toggle(page, 'Locked on');
    await locked.click();
    await settle(page);
    assert.equal(await state(locked), 'true');
    assert.equal(await toggle(page, 'Off for you').isDisabled(), true);
  },

  async 'form: a required checkbox stops the submit, then every choice is sent'(page) {
    const form = page.locator('#form');
    await button(form, 'Send').click();
    await settle(page);
    assert.deepEqual(await reported(page), []);
    await box(form, 'Terms').click();
    await form.getByRole('radio', { name: 'Express' }).click();
    await box(form, 'Tuesday').click();
    await button(form, 'Send').click();
    await becomes(() => reported(page), ['form=terms=on&days=mon&days=tue&speed=express&updates=yes']);
  },

  async 'form: what is off or empty is not sent, and reset brings back the start'(page) {
    const form = page.locator('#form');
    assert.equal(await data(page), 'days=mon&updates=yes');
    await box(form, 'Terms').click();
    await box(form, 'Monday').click();
    await box(form, 'Thursday').click();
    await form.getByRole('radio', { name: 'Overnight' }).click();
    await toggle(page, 'Updates').click();
    await becomes(() => data(page), 'terms=on&days=thu&speed=night');
    await button(form, 'Reset').click();
    await becomes(() => data(page), 'days=mon&updates=yes');
    await becomes(async () => [await states(form), await states(form, 'radio'), await states(form, 'switch')], ['false true false false false', 'false false false false', 'true'], 'what is drawn');
  },

  async 'toggle: says it is pressed, by pointer and by key'(page) {
    const star = button(page, 'Star');
    assert.equal(await star.getAttribute('aria-pressed'), 'false');
    await star.click();
    await becomes(() => star.getAttribute('aria-pressed'), 'true');
    await star.press('Enter');
    await becomes(() => star.getAttribute('aria-pressed'), 'false');
    assert.deepEqual(await reported(page), ['star=true', 'star=false']);
    assert.equal(await button(page.locator('#toggle'), 'Bold').getAttribute('aria-pressed'), 'true');
    assert.equal(await button(page.locator('#toggle'), 'Off').isDisabled(), true);
  },

  async 'toggle group: one that may not be empty keeps its last choice'(page) {
    const view = group(page, 'View');
    await button(view, 'Week').click();
    await settle(page);
    assert.deepEqual(await pressed(view), ['Week']);
    await button(view, 'Year').click();
    await becomes(() => pressed(view), ['Year']);
    assert.deepEqual(await reported(page), ['view=year']);
  },

  async 'toggle group: single can be emptied, multiple holds several, icons keep their names'(page) {
    const align = group(page, 'Alignment');
    await button(align, 'Align end').click();
    await becomes(() => pressed(align), ['Align end']);
    await button(align, 'Align end').click();
    await becomes(() => pressed(align), []);
    const several = group(page, 'Several');
    await button(several, 'Align start').click();
    await button(several, 'Align end').click();
    await becomes(() => pressed(several), ['Align start', 'Align end']);
  },

  async 'toggle group: arrow keys reach a disabled one that cannot be pressed, and stop at the end without loop'(page) {
    const view = group(page, 'View');
    await button(view, 'Week').focus();
    for (const name of ['Month', 'Year', 'Day']) {
      await page.keyboard.press('ArrowRight');
      await becomes(() => focused(button(view, name)), true, name);
      if (name === 'Month') await page.keyboard.press('Enter');
    }
    assert.deepEqual(await reported(page), [], 'the disabled one was pressed');
    const ghosts = group(page, 'Ghosts');
    await button(ghosts, 'Year').focus();
    await page.keyboard.press('ArrowRight');
    await settle(page);
    assert.equal(await focused(button(ghosts, 'Year')), true);
    const down = group(page, 'Down');
    await button(down, 'Day').focus();
    await page.keyboard.press('ArrowDown');
    await becomes(() => focused(button(down, 'Week')), true);
  },

  async 'tabs: arrow keys choose, a disabled tab takes focus and is not chosen, and the panel belongs to its tab'(page) {
    const mail = tabs(page, 'Mail');
    await mail.getByRole('tab', { name: /Inbox/ }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await becomes(() => focused(mail.getByRole('tab', { name: 'Spam' })), true);
    assert.equal(await chosen(mail), 'Drafts');
    await page.keyboard.press('ArrowRight');
    await becomes(() => chosen(mail), 'Sent');
    assert.deepEqual(await reported(page), ['tab=drafts', 'tab=sent']);
    assert.equal(await page.getByRole('tabpanel', { name: 'Sent' }).first().isVisible(), true);
    await page.keyboard.press('ArrowRight');
    await becomes(() => chosen(mail), 'Inbox', 'around the end');
    assert.equal(await mail.getByRole('tab', { name: 'Spam' }).evaluate((el) => el.matches(':disabled,[aria-disabled=true]')), true);
    assert.deepEqual(await mail.getByRole('tab').evaluateAll((all) => all.filter((el) => !el.disabled && el.tabIndex === 0).length), 1);
  },

  async 'tabs: a kept panel keeps what was typed in it'(page) {
    const mail = tabs(page, 'Mail');
    const reply = page.locator('input[aria-label=Reply]');
    await reply.fill('hi');
    await mail.getByRole('tab', { name: /Drafts/ }).click();
    await becomes(() => page.getByText('No drafts.').isVisible(), true);
    assert.equal(await reply.isVisible(), false);
    await mail.getByRole('tab', { name: /Inbox/ }).click();
    await becomes(() => reply.isVisible(), true);
    assert.equal(await reply.inputValue(), 'hi');
  },

  async 'tabs: manual activation waits for Enter, and without loop the ends hold'(page) {
    const manual = tabs(page, 'Manual');
    await manual.getByRole('tab', { name: /Inbox/ }).click();
    await page.keyboard.press('ArrowLeft');
    await settle(page);
    assert.match(await focusName(page), /Inbox/);
    await page.keyboard.press('ArrowRight');
    await becomes(async () => /Drafts/.test(await focusName(page)), true);
    assert.equal(await chosen(manual), 'Inbox');
    await page.keyboard.press('Enter');
    await becomes(() => chosen(manual), 'Drafts');
    assert.equal(await page.getByText('Drafts panel').isVisible(), true);
    assert.equal(await page.getByText('Inbox panel').count(), 0);
  },

  async 'tabs: vertical ones say so and take up and down'(page) {
    const side = tabs(page, 'Side');
    assert.equal(await side.getAttribute('aria-orientation'), 'vertical');
    await side.getByRole('tab', { name: /Drafts/ }).focus();
    await page.keyboard.press('ArrowUp');
    await becomes(() => chosen(side), 'Inbox');
  },

  async 'tabs: a long row scrolls to the chosen tab'(page) {
    const weeks = tabs(page, 'Weeks');
    const inside = () =>
      weeks.evaluate((el) => {
        const [tab, row] = [el.querySelector('[aria-selected=true]').getBoundingClientRect(), el.getBoundingClientRect()];
        return tab.left >= row.left - 1 && tab.right <= row.right + 1;
      });
    assert.equal(await weeks.evaluate((el) => el.scrollWidth > el.clientWidth), true);
    await becomes(inside, true, 'on opening');
    await weeks.getByRole('tab', { name: 'Week 9' }).focus();
    await page.keyboard.press('End');
    await becomes(() => chosen(weeks), 'Week 12');
    await becomes(inside, true, 'after End');
    await page.keyboard.press('Home');
    await becomes(() => chosen(weeks), 'Week 1');
    await becomes(inside, true, 'after Home');
  },

  async 'tab nav: links that mark the current page'(page) {
    const nav = page.getByRole('navigation', { name: 'Pages' });
    const current = async () => (await nav.locator('[aria-current=page]').allInnerTexts()).map((text) => text.trim().split(/\s*\n/)[0]);
    assert.deepEqual(await current(), ['Home']);
    await nav.getByRole('link', { name: /Reports/ }).click();
    await becomes(current, ['Reports']);
    assert.deepEqual(await reported(page), ['page=reports']);
    assert.equal(await nav.getByRole('link', { name: 'Team' }).getAttribute('href'), '#team');
    const billing = nav.getByText('Billing', { exact: true });
    assert.equal(await billing.evaluate((el) => el.closest('a').getAttribute('href')), null, 'a disabled page has no address');
    await billing.click({ force: true });
    await settle(page);
    assert.deepEqual(await current(), ['Reports']);
  },

  async 'accordion: opens one at a time, and the open one can be closed'(page) {
    const [ship, back] = ['When does it ship?', 'Can I return it?'].map((name) => button(page, name));
    const open = async () => [await ship.getAttribute('aria-expanded'), await back.getAttribute('aria-expanded')];
    assert.deepEqual(await open(), ['true', 'false']);
    await back.click();
    await becomes(open, ['false', 'true']);
    const panel = page.getByRole('region', { name: 'Can I return it?', exact: true });
    await becomes(() => panel.isVisible(), true);
    assert.match(await panel.innerText(), /Within thirty days/);
    await back.press('Enter');
    await becomes(open, ['false', 'false']);
    assert.deepEqual(await reported(page), ['open=return', 'open=']);
    assert.equal(await button(page, 'Do you ship abroad?').evaluate((el) => el.matches(':disabled,[aria-disabled=true]')), true);
  },

  async 'accordion: several open together, under headings of the chosen level'(page) {
    const [ship, back] = ['Box: When does it ship?', 'Box: Can I return it?'].map((name) => button(page, name));
    assert.deepEqual([await ship.getAttribute('aria-expanded'), await back.getAttribute('aria-expanded')], ['true', 'true']);
    await ship.click();
    await becomes(async () => [await ship.getAttribute('aria-expanded'), await back.getAttribute('aria-expanded')], ['false', 'true']);
    assert.equal(await page.getByRole('heading', { level: 4, name: /^Box:/ }).count(), 3);
    assert.equal(await page.getByRole('heading', { level: 3, name: 'When does it ship?', exact: true }).count(), 1);
  },

  async 'accordion: one that may not close keeps the open item'(page) {
    const ship = button(page, 'Card: When does it ship?');
    await ship.click({ force: true });
    await settle(page);
    assert.equal(await ship.getAttribute('aria-expanded'), 'true');
    await button(page, 'Card: Can I return it?').click();
    await becomes(() => ship.getAttribute('aria-expanded'), 'false');
  },

  async 'collapsible: opens, closes, keeps its content when told to, and disabled stays shut'(page) {
    const details = button(page, 'Details');
    await details.click();
    await becomes(() => page.getByText('Two linen shirts.').isVisible(), true);
    assert.equal(await details.getAttribute('aria-expanded'), 'true');
    await details.press('Enter');
    await becomes(() => page.getByText('Two linen shirts.').count(), 0);
    assert.deepEqual(await reported(page), ['details=true', 'details=false']);
    const note = page.locator('input[aria-label=Note]');
    await note.fill('hi');
    await button(page, 'Starts open').click();
    await becomes(() => note.isVisible(), false);
    assert.equal(await note.inputValue(), 'hi');
    await button(page, 'Cannot open').click({ force: true });
    await settle(page);
    assert.equal(await page.getByText('Never seen.').count(), 0);
  },

  async 'avatar: the picture or the initials, named once with the status'(page) {
    const avatars = page.locator('#avatar');
    const names = await avatars.getByRole('img').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
    assert.match(names[0], /^Ada Lovelace\b.*online/i);
    assert.match(names[2], /^Grace Hopper\b.*busy/i);
    assert.equal(names[4], 'Edsger Dijkstra');
    assert.equal(names.some((name) => /Beside its name/.test(name)), false, 'one beside its name is not read twice');
    const first = (name) => avatars.getByRole('img', { name: new RegExp(`^${name}`) }).first();
    await becomes(() => first('Ada').locator('img').isVisible(), true);
    await becomes(async () => [(await first('Alan').innerText()).trim(), (await first('Grace').innerText()).trim()], ['AT', 'GH'], 'initials without a picture and for a broken one');
    assert.equal(await first('Grace').locator('img').evaluateAll((all) => all.some((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))), false, 'the broken picture is not drawn');
  },

  async 'avatar group: says how many are left out'(page) {
    const team = group(page, 'Team');
    assert.equal(await team.getByRole('img').count(), 4);
    assert.match((await team.getByRole('img').last().innerText()).trim(), /^\+2$/);
    assert.equal(await group(page, 'French team').getByRole('img', { name: '38 de plus' }).count(), 1);
  },

  async 'every choice still works after the browser translated the page'(page) {
    assert.ok((await translate(page)) > 40);
    await toggle(page, 'Backups').click();
    await becomes(() => toggle(page, 'Backups').getAttribute('aria-busy'), 'true');
    await box(page, 'Newsletter').click();
    await tabs(page, 'Manual').getByRole('tab', { name: /Sent/ }).click();
    await becomes(() => page.getByText('Sent panel').isVisible(), true);
    await button(page, 'Can I return it?').click();
    await becomes(() => page.getByText('Within thirty days, in its box.').first().isVisible(), true);
    await button(page, 'Details').click();
    await button(page, 'Details').click();
    await becomes(() => page.getByText('Two linen shirts.').count(), 0);
    assert.deepEqual(await reported(page), ['news=true', 'open=return', 'details=true', 'details=false']);
  },

  async 'the whole page leaves without an error'(page) {
    await page.evaluate(() => window.demo.unmount());
    await settle(page);
    assert.equal(await page.locator('main').count(), 0);
  },
};
