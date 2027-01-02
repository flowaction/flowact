// The Scheduler's default event editor on the shared time editor, per time representation: the
// iCalendar contract fixtures on test/icalendar-fixture (a Scheduler in UTC while the browser runs in Pacific/Kiritimati)
// give a date range with an exclusive DTEND, a timed range in a record zone (TZID), a floating time, a UTC time, a
// VTODO with only a DUE and recurring series; scheduler.html gives a resource's work calendar and epoch ms records;
// test/scheduler-time-editor-fixture gives epoch ms fields, digit strings among them, and two resources whose calendars
// merge. Values go in by keyboard only (Tab between controls, digits and arrows in the browser's en-US section order,
// Space on a checkbox, type-ahead in a select) and `exportIcs()` shows that Save changes only the lines it edits, each
// in the form it was read in, and that an unedited, emptied or partly entered value writes nothing.
// Builds the fixtures and the demo. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';
import { HOSTS, shownGrid } from './host-date-grid.mjs';
import { pressTab, sections, typeSections } from './native-sections.mjs';

const skip = browserSkip();
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

let dists, servers, browser, ics, epoch, demo;
before(async () => {
  if (skip) return;
  dists = ['icalendar-fixture', 'scheduler-time-editor-fixture'].map((name) => fixtureDist(name));
  servers = await Promise.all([...dists, demoDist()].map((d) => serve(d)));
  [ics, epoch, demo] = servers.map((s, i) => `http://127.0.0.1:${s.address().port}/${i < 2 ? 'index' : 'scheduler'}.html`);
  browser = await launch();
});
after(async () => {
  await browser?.close();
  for (const s of servers ?? []) s.close();
});

async function open(url) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1500 }, locale: 'en-US', timezoneId: 'Pacific/Kiritimati' });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(url);
  await tab.waitForFunction(() => window.scheduler);
  tab.done = async () => {
    assert.deepEqual(errors, [], 'page errors');
    await context.close();
  };
  return tab;
}

const fixtures = new URL('../../../fixtures/contracts/icalendar/', import.meta.url);
/** Content lines of `bytes`, unfolded on octets, as a fold may split a UTF-8 character. */
const unfolded = (bytes) => Buffer.from(bytes.toString('latin1').replace(/\r\n[ \t]/g, ''), 'latin1').toString('utf8').split('\r\n').filter(Boolean);
const ORIGINAL = ['events.ics', 'todos.ics'].flatMap((f) => unfolded(readFileSync(new URL(f, fixtures))));
const exported = (tab) => tab.evaluate(() => window.exportIcs()).then((text) => unfolded(Buffer.from(text, 'utf8')));
/** `lines` with each `[from, to]` line replaced, or left out for a null `to`; each `from` occurs once. */
function swapIn(lines, ...pairs) {
  for (const [from] of pairs) assert.equal(lines.filter((l) => l === from).length, 1, `${from} occurs once`);
  const to = new Map(pairs);
  return lines.flatMap((l) => (to.has(l) ? (to.get(l) ?? []) : [l]));
}
const swap = (...pairs) => swapIn(ORIGINAL, ...pairs);

const ev = (uid, ...utc) => `#scheduler .fs-sched-ev[data-key="${uid}@contract.example@${Date.UTC(2026, ...utc)}"]`;
const OFFSITE = ev('offsite', 10, 23);
const REVIEW_PASS = ev('review-pass', 10, 23, 8);
const FOCUS = ev('focus-block', 10, 10, 12);
const RELEASE = ev('release-cut', 10, 12, 15);
const VENDOR = ev('vendor-reply', 10, 20, 16);
const WEEKLY = ev('weekly-review', 10, 9, 8, 30);
const YEAR_END = ev('year-end-freeze', 11, 25);
const MOVED = `#scheduler .fs-sched-ev[data-key="weekly-review@contract.example 20261104T093000@${Date.UTC(2026, 10, 5, 13)}"]`;
const SCOPE = '.fs-sched-dialog:not(.fs-sched-editor)';

async function edit(tab, event) {
  await tab.focus(event);
  await tab.keyboard.press('F2');
  await tab.waitForSelector('.fs-sched-editor[open]');
}
const editorOpen = (tab) => tab.evaluate(() => !!document.querySelector('.fs-sched-editor[open]'));
/** The time inputs: the group's name, and each input's name, type and value. */
const times = (tab) =>
  tab.evaluate(() => {
    const d = document.querySelector('.fs-sched-editor[open]');
    const group = d.querySelector('.fs-time-range');
    return {
      group: group?.getAttribute('aria-label') ?? null,
      inputs: [...d.querySelectorAll('.fs-time-editor input')].map((i) => [i.getAttribute('aria-label'), i.type, i.value]),
    };
  });
/** Presses Tab until the focused element has `name` as its aria-label, label or text. */
async function tabTo(tab, name) {
  for (let i = 0; i < 80; i++) {
    await pressTab(tab);
    const focused = await tab.evaluate(() => {
      const el = document.activeElement;
      return el.getAttribute('aria-label') ?? el.labels?.[0]?.textContent ?? el.textContent;
    });
    if (focused === name) return;
  }
  assert.fail(`Tab never reached ${name}`);
}
/** The accessible description of the editor's input named `name`. */
const description = (tab, name) =>
  tab.$eval(`.fs-sched-editor input[aria-label="${name}"]`, (el) =>
    el
      .getAttribute('aria-describedby')
      .split(' ')
      .map((id) => document.getElementById(id).textContent)
      .join(' ')
      .trim(),
  );
const save = async (tab) => {
  await tabTo(tab, 'Save');
  await tab.keyboard.press('Enter');
};
async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

test('an editor saved as it opened writes nothing for a date range, a zoned, floating or UTC time, a single end, a series instance and an exception', { skip }, async () => {
  const tab = await open(ics);
  const version = await tab.evaluate(() => window.store.version);
  for (const event of [OFFSITE, REVIEW_PASS, FOCUS, RELEASE, VENDOR, WEEKLY, MOVED]) {
    await edit(tab, event);
    await save(tab);
    assert.equal(await editorOpen(tab), false, `${event} closes without a scope dialog`);
  }
  assert.equal(await tab.evaluate(() => window.store.version), version, 'no transaction');
  assert.deepEqual(await exported(tab), ORIGINAL);
  await tab.done();
});

test('a date range shows its DTEND as the inclusive last day and saves a keyed end as the day after, in DATE form', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, OFFSITE);
  assert.deepEqual(await times(tab), { group: 'Date', inputs: [['Start', 'date', '2026-11-23'], ['End', 'date', '2026-11-25']] });
  await tabTo(tab, 'End');
  await typeSections(tab, sections('11272026'), 'ArrowRight');
  await save(tab);
  assert.deepEqual(await exported(tab), swap(['DTEND;VALUE=DATE:20261126', 'DTEND;VALUE=DATE:20261128']));
  await tab.done();
});

test('Enter on an end keyed before the start keeps the editor open with the reason on the end and writes nothing', { skip }, async () => {
  const tab = await open(ics);
  const version = await tab.evaluate(() => window.store.version);
  await edit(tab, OFFSITE);
  await tabTo(tab, 'End');
  await typeSections(tab, sections('11202026'), 'ArrowRight');
  await tab.keyboard.press('Enter');
  assert.equal(await editorOpen(tab), true);
  assert.equal(await tab.textContent('.fs-sched-editor [role=alert]'), 'End is before the start');
  assert.deepEqual([await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), await description(tab, 'End')], ['End', 'End is before the start']);
  assert.equal(await tab.evaluate(() => window.store.version), version);
  await tab.done();
});

test('a timed range in a record zone shows display zone times with the record zone and saves a keyed end in its own zone', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, REVIEW_PASS);
  assert.deepEqual(await times(tab), { group: 'Time', inputs: [['Start', 'datetime-local', '2026-11-23T08:00'], ['End', 'datetime-local', '2026-11-25T08:00']] });
  const shown = await description(tab, 'End');
  await tabTo(tab, 'End');
  // `A` sets AM where the browser shows a 12-hour clock and is ignored on a 24-hour one.
  await typeSections(tab, sections('11252026', '1030A'));
  assert.deepEqual(await axe(tab), [], 'axe serious/critical with the editor open');
  await save(tab);
  // 10:30 UTC is 11:30 in Berlin, 2 days 2 hours 30 minutes after DTSTART 09:00.
  assert.deepEqual(await exported(tab), swap(['DURATION:P2D', 'DURATION:P2DT2H30M']));
  assert.equal(shown, 'UTC (UTC+00:00) Saved in Europe/Berlin (UTC+01:00)', 'the display zone, then the record zone');
  await tab.done();
});

test('a floating time shows no zone and saves the keyed wall clock; the shown end stays where it was', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, FOCUS);
  assert.deepEqual((await times(tab)).inputs, [['Start', 'datetime-local', '2026-11-10T12:00'], ['End', 'datetime-local', '2026-11-10T13:30']]);
  assert.equal(await description(tab, 'Start'), 'Same time in every time zone');
  await tabTo(tab, 'Start');
  await typeSections(tab, sections('11102026', '1300P'), 'Tab');
  await save(tab);
  // DTEND is DTSTART plus DURATION, so the end shown at 13:30 takes a shorter DURATION.
  assert.deepEqual(await exported(tab), swap(['DTSTART:20261110T120000', 'DTSTART:20261110T130000'], ['DURATION:PT1H30M', 'DURATION:PT30M']));
  await tab.done();
});

test('a new rule on a series instance asks only "This and following" or "All events"; "All events" writes the RRULE in RFC 5545 form', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, WEEKLY);
  assert.equal(await tab.locator('.fs-sched-editor fieldset > legend').first().textContent(), 'Repeat rule');
  assert.deepEqual(await tab.$$eval('.fs-sched-editor input[type=checkbox]:checked', (els) => els.map((e) => e.labels[0].textContent)), ['Monday', 'Wednesday']);
  await tabTo(tab, 'Friday');
  await tab.keyboard.press('Space');
  await save(tab);
  assert.deepEqual(await tab.$$eval(`${SCOPE} button`, (els) => els.map((b) => b.textContent)), ['This and following events', 'All events', 'Cancel']);
  await tabTo(tab, 'All events');
  await tab.keyboard.press('Enter');
  assert.equal(await editorOpen(tab), false);
  // The new rule still has the moved 11-04 instance, so its override stays.
  assert.deepEqual(await exported(tab), swap(['RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z', 'RRULE:FREQ=WEEKLY;UNTIL=20261118T083000Z;BYDAY=MO,WE,FR']));
  await tab.done();
});

test('a new rule with "This and following" ends the series before the instance and starts one with the rule there', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, WEEKLY);
  await tabTo(tab, 'Friday');
  await tab.keyboard.press('Space');
  await save(tab);
  await tabTo(tab, 'This and following events');
  await tab.keyboard.press('Enter');
  const out = await exported(tab);
  assert.ok(out.includes('RRULE:FREQ=WEEKLY;UNTIL=20261109T082959Z;BYDAY=MO,WE'), 'the series ends before 11-09');
  assert.ok(out.includes('EXDATE;TZID=Europe/Berlin:20261028T093000'), 'the old series keeps its earlier exception');
  const rule = out.indexOf('RRULE:FREQ=WEEKLY;UNTIL=20261118T083000Z;BYDAY=MO,WE,FR');
  const next = out.slice(out.lastIndexOf('BEGIN:VEVENT', rule), out.indexOf('END:VEVENT', rule));
  assert.deepEqual(next.filter((l) => /^(DTSTART|DTEND|RRULE|EXDATE)/.test(l)), ['DTSTART;TZID=Europe/Berlin:20261109T093000', 'DTEND;TZID=Europe/Berlin:20261109T103000', 'RRULE:FREQ=WEEKLY;UNTIL=20261118T083000Z;BYDAY=MO,WE,FR', 'EXDATE;TZID=Europe/Berlin:20261111T093000']);
  await tab.done();
});

test('a rule keyed on an event that does not repeat saves without a scope dialog', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, RELEASE);
  await tabTo(tab, 'Repeat');
  await tab.keyboard.type('W');
  await save(tab);
  assert.equal(await editorOpen(tab), false);
  const expected = [...ORIGINAL];
  expected.splice(ORIGINAL.indexOf('SUMMARY:Release branch cut') + 1, 0, 'RRULE:FREQ=WEEKLY');
  assert.deepEqual(await exported(tab), expected);
  await tab.done();
});

test('the editor of an event assigned to a resource with a work calendar, or with none under a scheduler calendar, marks the days off', { skip }, async () => {
  const tab = await open(`${demo}?events=0&resources=3`);
  // ANCHOR (2026-03-16) is a Monday; Hana Seo works office hours Monday to Friday, Mirela Dobos has no calendar.
  const sat = Date.UTC(2026, 2, 21, 10);
  await tab.evaluate((t) => {
    window.store.transact((d) => {
      d.add({ id: 'w', title: 'Weekend shift', start: t, end: t + 3_600_000, assignees: [{ resource: 'p0' }] });
      d.add({ id: 'f', title: 'Free shift', start: t, end: t + 3_600_000, assignees: [{ resource: 'p2' }] });
    });
  }, sat);
  await edit(tab, `.fs-sched-ev[data-key="w@${sat}"]`);
  assert.equal(await description(tab, 'Start'), 'Same time in every time zone Non-working day');
  await tabTo(tab, 'Start');
  await typeSections(tab, sections('03232026'), 'ArrowRight');
  assert.equal(await description(tab, 'Start'), 'Same time in every time zone', 'Monday is a working day');
  await tab.keyboard.press('Escape');
  await edit(tab, `.fs-sched-ev[data-key="f@${sat}"]`);
  assert.equal(await description(tab, 'Start'), 'Same time in every time zone', 'no calendar, no mark');
  await tab.done();

  // With a scheduler calendar, a resource without its own takes it, as its row shades.
  const shared = await open(`${demo}?events=0&resources=3&calendar=1`);
  await shared.evaluate((t) => window.store.transact((d) => d.add({ id: 'f', title: 'Free shift', start: t, end: t + 3_600_000, assignees: [{ resource: 'p2' }] })), sat);
  await edit(shared, `.fs-sched-ev[data-key="f@${sat}"]`);
  assert.equal(await description(shared, 'Start'), 'Same time in every time zone Non-working day', 'the scheduler calendar');
  await shared.done();
});

test('a VTODO with only a DUE shows it alone and saves a keyed DUE in its own form: a zoned time in its TZID, a date as DATE', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, VENDOR);
  assert.deepEqual(await times(tab), { group: null, inputs: [['Time', 'datetime-local', '2026-11-20T16:00']] });
  await tabTo(tab, 'Time');
  await typeSections(tab, sections('11212026', '1030A'), 'Tab');
  await save(tab);
  // 10:30 UTC is 11:30 in Berlin.
  assert.deepEqual(await exported(tab), swap(['DUE;TZID=Europe/Berlin:20261120T170000', 'DUE;TZID=Europe/Berlin:20261121T113000']));

  const uid = 'handover@contract.example';
  await tab.evaluate((id) => window.store.transact((d) => d.add({ id, name: 'VTODO', properties: [`UID:${id}`, 'DTSTAMP:20261101T080000Z', 'DUE;VALUE=DATE:20261119', 'SUMMARY:Hand over the keys'], components: [] })), uid);
  const added = await exported(tab);
  await edit(tab, `#scheduler .fs-sched-ev[data-key="${uid}@${Date.UTC(2026, 10, 18)}"]`);
  assert.deepEqual(await times(tab), { group: null, inputs: [['Date', 'date', '2026-11-18']] }, 'the inclusive last day');
  await tabTo(tab, 'Date');
  await typeSections(tab, sections('11242026'), 'ArrowRight');
  await save(tab);
  assert.deepEqual(await exported(tab), swapIn(added, ['DUE;VALUE=DATE:20261119', 'DUE;VALUE=DATE:20261125']));
  await tab.done();
});

test('Enter on an emptied or partly entered time keeps the editor open, says why on the input and writes nothing', { skip }, async () => {
  const tab = await open(ics);
  const version = await tab.evaluate(() => window.store.version);
  const focused = () => tab.evaluate(() => [document.activeElement.getAttribute('aria-label'), document.activeElement.validationMessage]);
  const alert = () => tab.textContent('.fs-sched-editor [role=alert]');
  const clearAll = ['Backspace', 'Tab', 'Backspace', 'Tab', 'Backspace', 'Enter'];
  for (const name of ['End', 'Start']) {
    await edit(tab, OFFSITE);
    await tabTo(tab, name);
    for (const key of clearAll) await tab.keyboard.press(key);
    assert.equal(await editorOpen(tab), true, `${name} cleared`);
    const [label, message] = await focused();
    assert.ok(message, `${name} is invalid`);
    assert.deepEqual([label, await alert()], [name, message], "an empty time takes the browser's required message");
    await tab.keyboard.press('Escape');
  }
  await edit(tab, OFFSITE);
  await tabTo(tab, 'End');
  await tab.keyboard.press('Backspace');
  await tab.keyboard.press('Enter');
  assert.equal(await editorOpen(tab), true, 'month cleared');
  assert.deepEqual([await alert(), await focused(), await description(tab, 'End')], ['Enter a complete value', ['End', 'Enter a complete value'], 'Enter a complete value']);
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'no transaction');
  assert.deepEqual(await exported(tab), ORIGINAL);
  await tab.done();
});

test('"Does not repeat" with "All events" removes only the RRULE and EXDATE lines, and the overrides of the series', { skip }, async () => {
  const tab = await open(ics);
  await tab.evaluate(() => window.scheduler.setDate(Date.UTC(2026, 11, 1)));
  await edit(tab, YEAR_END);
  await tabTo(tab, 'Repeat');
  await tab.keyboard.type('D');
  assert.equal(await tab.evaluate(() => document.activeElement.selectedOptions[0].textContent), 'Does not repeat');
  await save(tab);
  await tabTo(tab, 'All events');
  await tab.keyboard.press('Enter');
  assert.equal(await editorOpen(tab), false);
  const plain = swap(['RRULE:FREQ=YEARLY', null], ['EXDATE;VALUE=DATE:20271225', null]);
  assert.deepEqual(await exported(tab), plain);

  await tab.evaluate(() => window.scheduler.setDate(Date.UTC(2026, 10, 1)));
  await edit(tab, WEEKLY);
  await tabTo(tab, 'Repeat');
  await tab.keyboard.type('D');
  await save(tab);
  await tabTo(tab, 'All events');
  await tab.keyboard.press('Enter');
  assert.equal(await tab.locator(`${SCOPE} [role=alert]`).textContent(), '"All events" removes 1 event you changed on its own, which the new rule leaves out. Choose it again to go on.');
  assert.deepEqual(await exported(tab), plain, 'nothing is written yet');
  await tab.keyboard.press('Enter');
  const expected = swapIn(plain, ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261118T083000Z', null], ['EXDATE;TZID=Europe/Berlin:20261028T093000,20261111T093000', null]);
  // The moved 11-04 instance is no longer in the series, so its override goes with the rule.
  expected.splice(expected.indexOf('RECURRENCE-ID;TZID=Europe/Berlin:20261104T093000') - 3, 9);
  assert.deepEqual(await exported(tab), expected);
  await tab.done();
});

test('the editor of an event assigned to two resources marks the days off in their merged calendar as a date section moves', { skip }, async () => {
  const tab = await open(epoch);
  const at = (id, day, hour) => `.fs-sched-ev[data-key="${id}@${Date.UTC(2026, 2, day, hour)}"]`;
  const start = async () => [await tab.$eval('.fs-sched-editor input[aria-label="Start"]', (i) => i.value), await description(tab, 'Start')];
  await edit(tab, at('both', 16, 10));
  assert.deepEqual(await start(), ['2026-03-16T10:00', 'UTC (UTC+00:00) Non-working day'], 'Monday: Ana works, Ben does not');
  await tabTo(tab, 'Start');
  await tab.keyboard.press('Tab');
  await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await start(), ['2026-03-17T10:00', 'UTC (UTC+00:00)'], 'Tuesday: both work');
  for (let i = 0; i < 4; i++) await tab.keyboard.press('ArrowUp');
  assert.deepEqual(await start(), ['2026-03-21T10:00', 'UTC (UTC+00:00) Non-working day'], 'Saturday: Ben works, Ana does not');
  await tab.keyboard.press('ArrowDown');
  assert.deepEqual(await start(), ['2026-03-20T10:00', 'UTC (UTC+00:00)'], 'Friday: both work');
  await tab.keyboard.press('Escape');
  await edit(tab, at('ana', 16, 13));
  assert.equal(await description(tab, 'Start'), 'UTC (UTC+00:00)', "Monday on Ana's calendar alone");
  await tab.keyboard.press('Escape');
  await edit(tab, at('none', 21, 10));
  assert.equal(await description(tab, 'Start'), 'UTC (UTC+00:00)', 'no assignment, no mark');
  await tab.done();
});

/** Keys 09:30 to 12:15 on `date` (MMDDYYYY) into the open editor's Start and End, and saves. */
async function keyMorning(tab, date) {
  await tabTo(tab, 'Start');
  await typeSections(tab, sections(date, '0930A'));
  await tabTo(tab, 'End');
  await typeSections(tab, sections(date, '1215P'));
  await save(tab);
}
const saved = (tab, id) => tab.evaluate((id) => (({ start, end }) => ({ start, end }))(window.store.get(id)), id);

test('keyed times save as epoch ms numbers on the demo records, and as digit strings on a record that holds them so', { skip }, async () => {
  let tab = await open(`${demo}?events=0`);
  const t = Date.UTC(2026, 2, 17, 10);
  await tab.evaluate((t) => window.store.transact((d) => d.add({ id: 'e', title: 'Epoch', start: t, end: t + 3_600_000 })), t);
  await edit(tab, `.fs-sched-ev[data-key="e@${t}"]`);
  await keyMorning(tab, '03172026');
  assert.deepEqual(await saved(tab, 'e'), { start: Date.UTC(2026, 2, 17, 9, 30), end: Date.UTC(2026, 2, 17, 12, 15) });
  await tab.done();

  tab = await open(epoch);
  await edit(tab, `.fs-sched-ev[data-key="text@${Date.UTC(2026, 2, 18, 10)}"]`);
  await keyMorning(tab, '03182026');
  assert.deepEqual(await saved(tab, 'text'), { start: String(Date.UTC(2026, 2, 18, 9, 30)), end: String(Date.UTC(2026, 2, 18, 12, 15)) });
  await tab.done();
});

test('a UTC DTSTART keeps its Z form when a keyed time saves', { skip }, async () => {
  const tab = await open(ics);
  await edit(tab, RELEASE);
  assert.deepEqual(await times(tab), { group: null, inputs: [['Time', 'datetime-local', '2026-11-12T15:00']] });
  await tabTo(tab, 'Time');
  await typeSections(tab, sections('11122026', '1645P'), 'Tab');
  await save(tab);
  assert.deepEqual(await exported(tab), swap(['DTSTART:20261112T150000Z', 'DTSTART:20261112T164500Z']));
  await tab.done();
});

// 2026-10-25 02:00 to 02:59 occurs twice in Berlin: 00:30 UTC is the first 02:30 (CEST), 01:30 UTC the second (CET).
// A TZID value is a wall clock with no place for the offset, and RFC 5545 3.3.5 reads a repeated one as the first.
test('DST overlap in the TZID zone: the second 02:30 keeps the editor open with the reason and writes nothing; the first saves as 02:30', { skip }, async () => {
  const tab = await open(ics);
  const version = await tab.evaluate(() => window.store.version);
  const key = async (time) => {
    await tabTo(tab, 'Time');
    await typeSections(tab, sections('10252026', time));
  };
  await edit(tab, VENDOR);
  await key('0130A');
  assert.equal(await description(tab, 'Time'), 'UTC (UTC+00:00) Saved in Europe/Berlin (UTC+01:00)');
  await save(tab);
  assert.equal(await editorOpen(tab), true, 'the second 02:30 is not saved');
  assert.equal(await tab.textContent('.fs-sched-editor[open] [role=alert]'), 'This time occurs twice in Europe/Berlin and this field can save only the earlier one');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'no transaction');
  await tab.keyboard.press('Escape');
  assert.deepEqual(await exported(tab), ORIGINAL);

  await edit(tab, VENDOR);
  await key('0030A');
  assert.equal(await description(tab, 'Time'), 'UTC (UTC+00:00) Saved in Europe/Berlin (UTC+02:00)');
  await save(tab);
  assert.equal(await editorOpen(tab), false);
  assert.deepEqual(await exported(tab), swap(['DUE;TZID=Europe/Berlin:20261120T170000', 'DUE;TZID=Europe/Berlin:20261025T023000']));
  await tab.evaluate(() => window.scheduler.setDate(Date.UTC(2026, 9, 25, 12)));
  const keys = await tab.$$eval('#scheduler .fs-sched-ev[data-key^="vendor-reply@"]', (els) => els.map((e) => e.dataset.key));
  assert.deepEqual(keys, [`vendor-reply@contract.example@${Date.UTC(2026, 9, 25, 0, 30)}`]);
  await tab.done();
});

// Studio falls back 2026-11-01 02:00 to 01:00 (-4 to -5) and is defined only by its VTIMEZONE, so the daily series expands
// in the display zone (UTC): every instance starts 06:30Z, which on 2026-11-01 is the second Studio 01:30. Its TZID wall
// clock cannot name that instance, so neither the editor (the series record at the instance's times) nor an EXDATE can.
const uid = 'studio-standup@contract.example';
const studio = {
  name: 'VTIMEZONE',
  properties: ['TZID:/example.org/Studio'],
  components: [
    { name: 'STANDARD', properties: ['DTSTART:20261101T020000', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500'], components: [] },
    { name: 'DAYLIGHT', properties: ['DTSTART:20270314T020000', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400'], components: [] },
  ],
};
const standup = { id: uid, name: 'VEVENT', properties: [`UID:${uid}`, 'DTSTAMP:20261101T080000Z', 'DTSTART;TZID=/example.org/Studio:20261028T023000', 'DURATION:PT30M', 'RRULE:FREQ=DAILY;COUNT=7', 'SUMMARY:Studio standup'], components: [], timezones: [studio] };

test('an instance on the second instant of a VTIMEZONE overlap: opening the editor or deleting it says why and writes nothing', { skip }, async () => {
  const tab = await open(ics);
  await tab.evaluate((r) => window.store.transact((d) => d.add(r)), standup);
  const version = await tab.evaluate(() => window.store.version);
  const second = `#scheduler .fs-sched-ev[data-key="${uid}@${Date.UTC(2026, 10, 1, 6, 30)}"]`;
  const live = () => tab.textContent('#scheduler .fs-sched > [role=status]');
  const ambiguous = 'This time occurs twice in /example.org/Studio and this field can save only the earlier one';

  await tab.focus(second);
  await tab.keyboard.press('F2');
  assert.equal(await editorOpen(tab), false);
  assert.equal(await live(), ambiguous);
  await tab.evaluate(() => (document.querySelector('#scheduler .fs-sched > [role=status]').textContent = ''));
  await tab.dblclick(second);
  assert.equal(await editorOpen(tab), false);
  assert.equal(await live(), ambiguous);

  await tab.focus(second);
  await tab.keyboard.press('Delete');
  await tab.getByRole('button', { name: 'Only this event' }).click();
  assert.equal(await tab.textContent(`${SCOPE} [role=alert]`), 'This time occurs twice in /example.org/Studio and the series can skip only the earlier one');
  await tab.keyboard.press('Escape');
  assert.equal(await tab.evaluate(() => window.store.version), version, 'no transaction');

  await edit(tab, `#scheduler .fs-sched-ev[data-key="${uid}@${Date.UTC(2026, 9, 31, 6, 30)}"]`);
  await tab.keyboard.press('Escape');
  await tab.done();
});

test('"This and following events" on a VTIMEZONE-only TZID series ends it with a UTC UNTIL (RFC 5545 3.3.10)', { skip }, async () => {
  const tab = await open(ics);
  await tab.evaluate((r) => window.store.transact((d) => d.add(r)), standup);
  await tab.focus(`#scheduler .fs-sched-ev[data-key="${uid}@${Date.UTC(2026, 9, 31, 6, 30)}"]`);
  await tab.keyboard.press('Delete');
  await tab.getByRole('button', { name: 'This and following events' }).click();
  const lines = await tab.evaluate((id) => window.store.get(id).properties.filter((l) => /^(DTSTART|RRULE)/.test(l)), uid);
  assert.deepEqual(lines, ['DTSTART;TZID=/example.org/Studio:20261028T023000', 'RRULE:FREQ=DAILY;UNTIL=20261031T062959Z']);
  await tab.done();
});

test("the default editor's date grid shows the scheduler's locale, calendarSystem and weekStart, Monday by default, and a pick saves the same time in any of them", { skip }, async () => {
  const at = (day, hour) => Date.UTC(2026, 2, day, hour);
  let saved;
  for (const [i, { search, locale, calendar }] of HOSTS.entries()) {
    const [weekStart, day] = [['', 1], ['&weekStart=0', 0], ['&weekStart=3', 3]][i];
    const name = search + weekStart;
    const tab = await open(epoch + name);
    await edit(tab, `.fs-sched-ev[data-key="ana@${at(16, 13)}"]`);
    await tabTo(tab, 'Start');
    await tab.keyboard.press('Alt+ArrowDown');
    const shown = await shownGrid(tab, locale, calendar);
    assert.equal(shown.calendar, calendar, name);
    assert.deepEqual(shown.text, shown.intl, `${name}: title and day numbers are Intl's`);
    assert.deepEqual(shown.starts, [day], `${name}: rows start on the scheduler's weekStart`);
    assert.deepEqual(shown.columns, shown.weekdays, `${name}: weekday names in the scheduler's locale from weekStart`);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await tabTo(tab, 'End');
    await tab.keyboard.press('Alt+ArrowDown');
    assert.deepEqual((await shownGrid(tab, locale, calendar)).starts, [day], `${name}: the end's grid too`);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await save(tab);
    const record = await tab.evaluate(() => window.store.get('ana'));
    assert.deepEqual([record.start, record.end], [at(23, 13), at(23, 14)], `${name}: a week later at the same times`);
    saved ??= record;
    assert.deepEqual(record, saved, `${name}: the same saved record`);
    await tab.done();
  }
});

test('the grid view shows its date cells and editor date grid in the scheduler locale, calendarSystem, and weekStart', { skip }, async () => {
  const at = (day, hour) => Date.UTC(2026, 2, day, hour);
  let saved;
  for (const [i, { search, locale, calendar }] of HOSTS.entries()) {
    const [weekStart, day] = [['', 1], ['&weekStart=0', 0], ['&weekStart=3', 3]][i];
    const name = `${search}${weekStart}&grid`;
    const tab = await open(epoch + name);
    await tab.click('.fs-sched-bar [data-view=grid]');
    const row = tab.locator('.fs-sched [role=row]').filter({ has: tab.getByRole('gridcell', { name: 'Solo review', exact: true }) });
    const intl = await tab.evaluate(
      ([locale, calendar, hourCycle, times]) => {
        const f = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', calendar, hourCycle, timeZone: 'UTC' });
        return times.map((t) => f.format(t));
      },
      [locale, calendar, new URLSearchParams(search).get('hourCycle') ?? undefined, [at(16, 13), at(16, 14)]],
    );
    assert.deepEqual((await row.getByRole('gridcell').allTextContents()).slice(1, 3), intl, `${name}: date cells in the scheduler's locale, hourCycle and calendar`);
    await row.getByRole('gridcell').nth(2).click();
    await tab.keyboard.press('F2');
    await tab.keyboard.press('Alt+ArrowDown');
    const shown = await shownGrid(tab, locale, calendar);
    assert.equal(shown.calendar, calendar, name);
    assert.deepEqual(shown.text, shown.intl, `${name}: title and day numbers are Intl's`);
    assert.deepEqual(shown.starts, [day], `${name}: rows start on the scheduler's weekStart`);
    assert.deepEqual(shown.columns, shown.weekdays, `${name}: weekday names in the scheduler's locale from weekStart`);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Enter');
    const record = await tab.evaluate(() => window.store.get('ana'));
    assert.deepEqual([record.start, record.end], [at(16, 13), at(23, 14)], `${name}: the end a week later at the same time`);
    saved ??= record;
    assert.deepEqual(record, saved, `${name}: the same saved record`);
    await tab.done();
  }
});

test('the scheduler grid view without locale options shows ISO dates', { skip }, async () => {
  const tab = await open(`${epoch}?grid&noLocale`);
  await tab.click('.fs-sched-bar [data-view=grid]');
  const row = tab.locator('.fs-sched [role=row]').filter({ has: tab.getByRole('gridcell', { name: 'Solo review', exact: true }) });
  assert.deepEqual((await row.getByRole('gridcell').allTextContents()).slice(1, 3), ['2026-03-16 13:00:00', '2026-03-16 14:00:00'], 'start and end cells in ISO 8601 form, no Intl text');
  await tab.done();
});

test('the event editor repeat UNTIL date grid follows the scheduler locale, calendarSystem, and weekStart', { skip }, async () => {
  let saved;
  for (const [i, { search, locale, calendar }] of HOSTS.entries()) {
    const [weekStart, day] = [['', 1], ['&weekStart=0', 0], ['&weekStart=3', 3]][i];
    const name = search + weekStart;
    const tab = await open(ics + name);
    await edit(tab, WEEKLY);
    assert.equal(await tab.locator('.fs-sched-editor').getByRole('button', { name: 'Choose last date', exact: true }).count(), 1, `${name}: the last date takes a grid button`);
    await tabTo(tab, 'Last date');
    await tab.keyboard.press('Alt+ArrowDown');
    const shown = await shownGrid(tab, locale, calendar);
    assert.equal(shown.calendar, calendar, name);
    assert.deepEqual(shown.text, shown.intl, `${name}: title and day numbers are Intl's`);
    assert.deepEqual(shown.starts, [day], `${name}: rows start on the scheduler's weekStart`);
    assert.deepEqual(shown.columns, shown.weekdays, `${name}: weekday names in the scheduler's locale from weekStart`);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    await save(tab);
    await tabTo(tab, 'All events');
    await tab.keyboard.press('Enter');
    assert.equal(await editorOpen(tab), false);
    const lines = (await exported(tab)).filter((l) => /^RRULE:.*UNTIL=/.test(l));
    assert.deepEqual(lines, ['RRULE:FREQ=WEEKLY;UNTIL=20261125T225959Z;BYDAY=MO,WE'], `${name}: UNTIL through the end of the picked Berlin day`);
    saved ??= await exported(tab);
    assert.deepEqual(await exported(tab), saved, `${name}: the same saved calendar`);
    await tab.done();
  }
});
