// Input group anatomy of the time value editor, on time-editor.html with the date grid, the time
// list and shortcuts: lead icon, value, clear, separator and picker toggles in one group with the help lines under it;
// with no options the same trailing order, the one toggle opening the browser's picker and no native indicator; a
// range as start cell, arrow and end cell in one group that wraps when narrow; the open toggle, the calendar parts and
// the weekday toggle group by ARIA state; nothing clipped under the compact and touch presets.
// Builds the demo first. Runs in Chrome (CHROME_PATH or the macOS default), or FLOWACT_BROWSER=firefox or webkit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const BROWSER = browserName();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

/** time-editor.html with `search`, by default the date grid, the time list and shortcuts. */
async function open(query, search = `?dateGrid&picker=list&shortcuts${query}`) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'UTC' });
  await tab.goto(`${base}/time-editor.html${search}`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  return tab;
}

/** Each visible input group's trailing controls (clear, sep, toggle) by its first input's name or id. */
const tails = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-time-field')].filter((f) => f.checkVisibility() && f.querySelector('input')).map((field) => {
      const input = field.querySelector('input');
      const tail = [...field.children].filter((el) => el.checkVisibility() && el.matches('.fs-btn, .fs-field-sep')).map((el) => (el.matches('.fs-time-clear') ? 'clear' : el.matches('.fs-field-sep') ? 'sep' : 'toggle'));
      return { name: input.getAttribute('aria-label') ?? input.id, type: input.type, tail };
    }),
  );

test('one value is one input group: lead icon, value, clear, separator, picker toggles, help lines under it', { skip }, async () => {
  const tab = await open('');
  const start = await tab.evaluate(() => {
    const field = document.querySelector('#start .fs-field');
    const parts = [...field.children].filter((el) => el.checkVisibility() && el.matches('svg, input, .fs-btn, .fs-field-sep')).map((el) =>
      el.matches('svg') ? 'icon' : el.matches('input') ? `input:${getComputedStyle(el).fontWeight}` : el.matches('.fs-field-sep') ? 'sep' : el.getAttribute('aria-label'),
    );
    const help = document.querySelector('#start .fs-time-editor-zone');
    return { parts, below: help.getBoundingClientRect().top >= field.getBoundingClientRect().bottom, clearTab: field.querySelector('.fs-time-clear').tabIndex };
  });
  assert.deepEqual(start.parts, ['icon', 'input:500', 'Clear Start', 'sep', 'Choose Start date']);
  assert.ok(start.below, 'the zone text is under the group');
  assert.equal(start.clearTab, -1, 'the native field clears by keyboard, so the clear button is out of the Tab order');
  assert.equal(await tab.locator('#due .fs-time-clear').isVisible(), false, 'an empty value shows no clear button');

  await tab.locator('#start .fs-time-clear').click();
  assert.equal(await tab.inputValue('#start input'), '');
  assert.equal(await tab.evaluate(() => window.editors.start.read()), null, 'the clear reads as empty');
  assert.equal(await tab.locator('#start .fs-time-clear').isVisible(), false);
  await tab.close();
});

test('every editor ends in clear, divider and one picker toggle, whose popover holds shortcuts, grid and time list in that order', { skip }, async () => {
  const tab = await open('');
  const groups = (await tails(tab)).filter((g) => g.type !== 'text' && g.type !== 'number');
  assert.ok(groups.length >= 8, `date and time groups: ${groups.length}`);
  for (const g of groups) assert.deepEqual(g.tail.filter((t) => t !== 'clear'), ['sep', 'toggle'], `${g.name}: one toggle after the divider`);
  for (const g of groups.filter((g) => g.tail.includes('clear'))) assert.deepEqual(g.tail, ['clear', 'sep', 'toggle'], g.name);

  await tab.getByRole('button', { name: 'Choose Start date', exact: true }).click();
  const sections = await tab.evaluate(() => [...document.querySelectorAll('.fs-time-picker:popover-open > .fs-time-section:not([hidden])')].map((s) => [s.dataset.slot, Math.round(s.getBoundingClientRect().left)]));
  assert.deepEqual(sections.map(([slot]) => slot), ['shortcuts', 'grid', 'time']);
  assert.ok(sections[0][1] < sections[1][1] && sections[1][1] < sections[2][1], `left to right: ${sections}`);
  assert.equal(await tab.evaluate(() => document.activeElement.closest('[data-slot]')?.dataset.slot), 'grid', 'focus starts in the grid');

  // A time picked in the list commits at once and closes the popover.
  await tab.locator('.fs-time-picker:popover-open [role=listbox][aria-label="Choose Start time"] [role=option]', { hasText: '08:30 PM' }).click();
  assert.equal(await tab.locator('.fs-time-picker:popover-open').count(), 0);
  assert.match(await tab.inputValue('#start input'), /T20:30/);

  // A range's one toggle edits the end last focused.
  await tab.locator('input[aria-label="Review end"]').focus();
  const toggle = tab.locator('#review .fs-time-picker-button');
  assert.equal(await toggle.getAttribute('aria-label'), 'Choose Review end date');
  await toggle.click();
  const owners = await tab.evaluate(() => [...document.querySelectorAll('.fs-time-picker:popover-open [role=dialog], .fs-time-picker:popover-open [role=listbox]')].filter((el) => el.checkVisibility()).map((el) => el.getAttribute('aria-label')));
  assert.deepEqual(owners, ['Review shortcuts', 'Choose Review end date', 'Choose Review end time']);
  await tab.close();
});

test('with no picker of its own every date and time group still ends in clear, divider and one toggle, and no native indicator', { skip }, async () => {
  const tab = await open('', '');
  const groups = await tails(tab);
  const timed = groups.filter((g) => g.type !== 'text' && g.type !== 'number');
  assert.ok(timed.length >= 8, `date and time groups: ${timed.length}`);
  for (const g of timed) assert.deepEqual(g.tail.filter((t) => t !== 'clear'), ['sep', 'toggle'], `${g.name}: one toggle after the divider`);
  for (const g of timed.filter((g) => g.tail.includes('clear'))) assert.deepEqual(g.tail, ['clear', 'sep', 'toggle'], g.name);
  // Durations have no picker: no divider or toggle, the same group height and padding.
  for (const g of groups.filter((g) => g.type === 'text')) assert.deepEqual(g.tail, [], g.name);
  const boxes = await tab.evaluate(() =>
    ['#due', '#start', '#standup', '#review', '#estimate', '#tracked'].map((id) => {
      const f = getComputedStyle(document.querySelector(`${id} .fs-field`));
      return `${id} ${f.height} ${f.paddingInlineStart} ${f.paddingInlineEnd}`.replace(/^#\S+ /, '');
    }),
  );
  assert.equal(new Set(boxes).size, 1, `group height and padding: ${boxes}`);

  const toggles = await tab.$$eval('.fs-time-picker-button', (bs) => bs.map((b) => `${b.getAttribute('aria-label')}|${b.getAttribute('aria-haspopup')}|${b.hasAttribute('aria-expanded')}`));
  assert.deepEqual(toggles.slice(0, 6), ['Choose Due date|null|false', 'Choose Start date|null|false', 'Choose Meeting date|null|false', 'Choose Standup time|null|false', 'Choose Plan start date|null|false', 'Choose Review start date|null|false'], 'named from messages, no popup of its own');
  // The native indicator takes no room: forced back, it widens every date and time input. Chrome only: WebKit on macOS
  // draws none, and Firefox draws its own calendar button inside a date input, which no CSS hides.
  if (BROWSER === 'chromium') {
    const widths = () => tab.$$eval('.fs-time-field input:is([type=date],[type=time],[type=datetime-local])', (is) => is.map((i) => i.getBoundingClientRect().width));
    const hidden = await widths();
    await tab.addStyleTag({ content: '.fs-time-field input::-webkit-calendar-picker-indicator{display:block!important}' });
    const shown = await widths();
    assert.ok(hidden.length >= 10 && hidden.every((w, i) => w > 0 && shown[i] > w), `no native picker indicator: ${hidden} vs ${shown}`);
  }
  await tab.close();
});

test('the toggle without a picker of its own opens the browser picker of the active input, else focuses it', { skip }, async () => {
  const tab = await open('', '');
  await tab.evaluate(() => {
    window.picked = [];
    HTMLInputElement.prototype.showPicker = function () {
      window.picked.push(this.getAttribute('aria-label') ?? this.id);
    };
  });
  const focused = () => tab.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.id);
  await tab.locator('#due .fs-time-picker-button').click();
  await tab.locator('#standup .fs-time-picker-button').click();
  assert.equal(await focused(), 'Standup', 'a press focuses the input the picker edits');
  // A range's toggle follows the end last focused.
  await tab.locator('input[aria-label="Review end"]').focus();
  const range = tab.locator('#review .fs-time-picker-button');
  assert.equal(await range.getAttribute('aria-label'), 'Choose Review end date');
  await range.click();
  // By keyboard too, on a recurrence date input named by its label.
  await tab.getByRole('button', { name: 'Choose date to skip', exact: true }).focus();
  await tab.keyboard.press('Enter');
  const skipDate = await tab.evaluate(() => document.querySelector('.fs-recurrence-add input').id);
  assert.deepEqual(await tab.evaluate(() => window.picked), ['Due', 'Standup', 'Review end', skipDate]);

  // Without showPicker the toggle focuses the input.
  await tab.evaluate(() => (HTMLInputElement.prototype.showPicker = undefined));
  await tab.locator('#meeting .fs-time-picker-button').click();
  assert.equal(await focused(), 'Meeting');
  await tab.close();
});

test('the time list in the combined popover writes its times in the hour cycle the editor is given, 12 or 24 hours', { skip }, async () => {
  // The native input draws its own text: Chrome in the OS time format, WebKit and Firefox in the page locale. The list
  // follows `hourCycle`, else the page locale's Intl default, so a host that knows its users' clock passes `hourCycle`.
  for (const [cycle, active, first] of [['h12', '07:00 PM', '12:00 AM'], ['h23', '19:00', '00:00'], ['', '07:00 PM', '12:00 AM']]) {
    const tab = await open(cycle && `&hourCycle=${cycle}`);
    await tab.getByRole('button', { name: 'Choose Start date', exact: true }).click();
    const list = tab.locator('.fs-time-picker:popover-open [role=listbox][aria-label="Choose Start time"]');
    assert.equal((await list.locator('[aria-selected=true]').textContent()).trim(), active, `${cycle || 'en-US default'}: the picked time`);
    assert.equal((await list.locator('[role=option]').first().textContent()).trim(), first, `${cycle || 'en-US default'}: midnight`);
    await tab.close();
  }
});

test('the picker toggle shows its open state and the grid has the calendar parts by ARIA state', { skip }, async () => {
  const tab = await open('');
  const toggle = tab.getByRole('button', { name: 'Choose Start date', exact: true });
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.notEqual(await toggle.evaluate((b) => getComputedStyle(b).backgroundColor), 'rgba(0, 0, 0, 0)', 'the open toggle is filled');
  const grid = await tab.evaluate(() => {
    const dialog = document.querySelector('.fs-time-picker:popover-open [role=dialog]');
    const field = document.querySelector('#start .fs-field').getBoundingClientRect();
    const pop = dialog.closest('.fs-time-picker').getBoundingClientRect();
    return {
      lists: [...dialog.querySelectorAll('select')].map((s) => `${s.getAttribute('aria-label')}=${s.selectedOptions[0].text}`),
      weeks: dialog.querySelectorAll('th.fs-cal-week').length - dialog.querySelectorAll('tbody tr').length,
      selected: [...dialog.querySelectorAll('td.is-selected')].map((td) => td.getAttribute('aria-selected')),
      gap: Math.round(pop.top - field.bottom),
      start: Math.round(pop.left - field.left),
    };
  });
  assert.deepEqual(grid.lists, ['Month=March', 'Year=2026']);
  assert.equal(grid.weeks, 1, 'the week column head and one number per row');
  assert.deepEqual(grid.selected, ['true']);
  assert.deepEqual([grid.gap, grid.start], [4, 0], 'the popover hangs 4px under the group, start edges together');

  await tab.locator('.fs-time-picker:popover-open select[aria-label=Month]').selectOption({ label: 'June' });
  assert.equal(await tab.locator('.fs-time-picker:popover-open h2').textContent(), 'June 2026', 'the month list shows another month');
  await tab.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');

  // An empty value opens on today's month, today ringed and current.
  await tab.getByRole('button', { name: 'Choose Due date', exact: true }).click();
  assert.deepEqual(await tab.$$eval('.fs-time-picker:popover-open td.is-today', (tds) => tds.map((td) => td.getAttribute('aria-current'))), ['date']);
  await tab.close();
});

test('a range is one group of start cell, arrow and end cell, and the end wraps under a narrow group', { skip }, async () => {
  const tab = await open('');
  const shape = (width) =>
    tab.evaluate((width) => {
      const range = document.querySelector('#review .fs-time-range');
      range.style.width = width;
      const field = range.querySelector('.fs-field');
      const [a, b] = [...field.querySelectorAll('input')].map((i) => i.getBoundingClientRect());
      const f = field.getBoundingClientRect();
      const arrow = field.querySelector('.fs-time-arrow').getBoundingClientRect();
      return { inputs: field.querySelectorAll('input').length, arrowBetween: arrow.left >= a.right || arrow.top > a.top, wrapped: b.top > a.bottom - 1, inside: [a, b].every((r) => r.left >= f.left && r.right <= f.right && r.bottom <= f.bottom) };
    }, width);
  const wide = await shape('');
  assert.deepEqual(wide, { inputs: 2, arrowBetween: true, wrapped: false, inside: true });
  const narrow = await shape('300px');
  assert.deepEqual(narrow, { inputs: 2, arrowBetween: true, wrapped: true, inside: true }, 'the end cell moves to a new line inside the group');
  await tab.close();
});

test('weekdays are a toggle group: a chip per day, on by ARIA checked state, Space toggles it', { skip }, async () => {
  const tab = await open('');
  const chips = () => tab.$$eval('.fs-recurrence-day', (els) => els.map((el) => `${el.querySelector('label').textContent}:${el.querySelector('input').checked}:${getComputedStyle(el.querySelector('label > svg')).display !== 'none'}`));
  assert.deepEqual((await chips()).slice(0, 3), ['Monday:true:true', 'Tuesday:false:false', 'Wednesday:true:true'], 'a checked day shows its check');
  await tab.locator('.fs-recurrence-days').getByLabel('Tuesday', { exact: true }).focus();
  await tab.keyboard.press('Space');
  assert.equal((await chips())[1], 'Tuesday:true:true');
  await tab.locator('.fs-recurrence-days').getByLabel('Tuesday', { exact: true }).click();
  assert.equal((await chips())[1], 'Tuesday:false:false', 'a click on the chip toggles it');
  await tab.close();
});

for (const theme of ['theme=dense&density=compact', 'theme=touch']) {
  test(`nothing in an input group is clipped or spills out under ${theme}`, { skip }, async () => {
    const tab = await open(`&${theme}`);
    const bad = await tab.evaluate(() => {
      const out = [];
      for (const field of document.querySelectorAll('.fs-time-field')) {
        if (!field.checkVisibility()) continue;
        const f = field.getBoundingClientRect();
        for (const el of field.querySelectorAll(':scope > *, .fs-time-ends *')) {
          if (!el.checkVisibility() || el.closest('.fs-time-picker, [role=status]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width && (r.left < f.left - 0.5 || r.right > f.right + 0.5 || r.top < f.top - 0.5 || r.bottom > f.bottom + 0.5)) out.push(`${el.localName}.${el.className?.baseVal ?? el.className} out of its group`);
        }
        for (const input of field.querySelectorAll('input, select')) if (input.scrollWidth > input.clientWidth + 1) out.push(`${input.getAttribute('aria-label') ?? input.id} text clipped`);
      }
      return out;
    });
    assert.deepEqual(bad, []);
    await tab.close();
  });
}
