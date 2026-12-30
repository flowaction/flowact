// Gantt on test/gantt-jira-fixture: the Jira contract fixture through @flowact/reference, whose issues ORB-5, 7 and 9
// have a due date and no start, and whose ORB-2 has only a start once its due date is cleared. Real pointer and keyboard
// input. An end-only issue shows as a marker that ends where its due day ends, a start-only one as a marker that begins
// where its start day begins; moving either writes only the date it has, in Jira's `YYYY-MM-DD`, with or without
// autoSchedule on the store, and neither has a resize. As a milestone with only a start, ORB-2 moves the same way. An
// undated issue's row dropped on the timeline gets its start the same way. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const issues = JSON.parse(readFileSync(new URL('../../../fixtures/contracts/jira/issues.json', import.meta.url), 'utf8')).issues;
const skip = browserSkip();
const PX_PER_DAY = 40;
const DAY_MS = 86_400_000;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('gantt-jira-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(search = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}${search}`);
  await page.waitForFunction(() => window.gantt && document.querySelector('.fs-gantt-bar'));
  page.errors = errors;
  return page;
}

const bar = (page, key) => page.locator(`.fs-gantt-bar[data-id="${key}"]`);
const records = (page) => page.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const withDue = (key, duedate) => issues.map((i) => (i.key === key ? { ...i, fields: { ...i.fields, duedate } } : i));
const startOnly = withDue('ORB-2', null);
const withStart = (start) => startOnly.map((i) => (i.key === 'ORB-2' ? { ...i, fields: { ...i.fields, customfield_10300: start } } : i));
const clearDue = (page) => page.evaluate(() => window.store.transact((d) => d.update('ORB-2', (r) => ({ ...r, fields: { ...r.fields, duedate: null } }))));
/** Which side of a marker carries its thick edge. */
const thickSide = (page, key) => bar(page, key).evaluate((el) => {
  const s = getComputedStyle(el);
  return parseFloat(s.borderLeftWidth) > parseFloat(s.borderRightWidth) ? 'left' : parseFloat(s.borderRightWidth) > parseFloat(s.borderLeftWidth) ? 'right' : 'none';
});
/** Content x of the start of day `iso`, from ORB-1's bar, which starts on 2026-10-19. */
async function dayX(page, iso) {
  const ref = await bar(page, 'ORB-1').boundingBox();
  return ref.x + ((Date.parse(iso) - Date.parse('2026-10-19')) / DAY_MS) * PX_PER_DAY;
}
/** Scrolls the timeline so day `iso` is 200px into it. Bars outside the scrolled window are not drawn. */
async function reveal(page, iso) {
  const x = await dayX(page, iso);
  await page.evaluate((x) => {
    const right = document.querySelector('.fs-gantt-right');
    right.scrollLeft += x - right.getBoundingClientRect().left - 200;
  }, x);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
async function onScreen(page, key) {
  await bar(page, key).scrollIntoViewIfNeeded();
  const b = await bar(page, key).boundingBox();
  assert.ok(b, `${key} on screen`);
  return b;
}
async function drag(page, from, dx) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(from.x + (dx * k) / 8, from.y);
  await page.mouse.up();
}

test('an issue with only a due date shows on that date as an end-only bar, and one with only a start as a start-only bar, each named as such', { skip }, async () => {
  const page = await open();
  for (const [key, due] of [['ORB-5', '2026-10-30'], ['ORB-7', '2026-11-13'], ['ORB-9', '2026-12-02']]) {
    await reveal(page, due);
    const b = await bar(page, key).boundingBox();
    assert.ok(b, `${key} has a bar`);
    assert.equal(await bar(page, key).getAttribute('data-single'), 'end', key);
    const dayStart = await dayX(page, due);
    assert.ok(Math.abs(b.x + b.width - (dayStart + PX_PER_DAY)) <= 1, `${key} ends where ${due} ends`);
    assert.ok(b.x >= dayStart - 1, `${key} lies within ${due}`);
  }
  await reveal(page, '2026-10-30');
  assert.equal(await bar(page, 'ORB-5').getAttribute('aria-label'), 'Approve travel budget, end 2026-10-30, no start');
  for (const key of ['ORB-3', 'ORB-4', 'ORB-6', 'ORB-10']) assert.equal(await bar(page, key).count(), 0, `${key} has no date and no bar`);

  assert.equal(await thickSide(page, 'ORB-5'), 'right', 'an end marker is thick at its end');

  await clearDue(page);
  await reveal(page, '2026-11-16');
  const b = await bar(page, 'ORB-2').boundingBox();
  const dayStart = await dayX(page, '2026-11-16');
  assert.equal(await bar(page, 'ORB-2').getAttribute('data-single'), 'start');
  assert.ok(Math.abs(b.x - dayStart) <= 1 && b.x + b.width <= dayStart + PX_PER_DAY + 1 && b.width > 3, `start-only: a marker that begins where 2026-11-16 begins and lies within it (x ${b.x}, width ${b.width})`);
  assert.equal(await thickSide(page, 'ORB-2'), 'left', 'a start marker is thick at its start');
  assert.equal(await bar(page, 'ORB-2').getAttribute('aria-label'), 'Book vehicle rentals, start 2026-11-16, no end');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('without gridWidth the grid is as wide as its columns, so no empty strip stands beside the timeline', { skip }, async () => {
  const page = await open('?fit');
  assert.equal(await page.evaluate(() => document.querySelector('.fs-gantt-left').getBoundingClientRect().width), 280);
  await page.close();
});

test('dates without a time are spoken as the days the grid shows, and a summary takes them from its children', { skip }, async () => {
  const page = await open('?summary');
  await page.evaluate(() => window.store.transact((d) => {
    const r = window.store.get('ORB-2');
    const dated = (start, due) => ({ ...r.fields, summary: 'Span', customfield_10300: start, duedate: due });
    d.add({ ...r, key: 'SPAN', fields: dated('2026-11-16', '2026-11-18') });
    d.update('ORB-2', (x) => ({ ...x, fields: { ...dated(null, null), summary: 'Phase' } }));
  }, { origin: 'load' }));
  await reveal(page, '2026-11-16');
  assert.match(await bar(page, 'SPAN').getAttribute('aria-label'), /^Span, start 2026-11-16, end 2026-11-18, duration/);
  assert.match(await bar(page, 'ORB-2').getAttribute('aria-label'), /^Phase, summary, start 2026-11-16, end 2026-11-18, duration/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

for (const search of ['', '?scheduler']) {
  const label = search ? ' with autoSchedule' : '';
  test(`dragging an end-only issue writes only its due date in Jira notation${label}; one undo restores it`, { skip }, async () => {
    const page = await open(search);
    const b = await onScreen(page, 'ORB-5');
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 3 * PX_PER_DAY);
    assert.deepEqual(await records(page), withDue('ORB-5', '2026-11-02'), 'only ORB-5 changed, and only its duedate');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), issues);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`an end-only issue has no resize: an edge drag moves it, and Shift or Alt with arrows does nothing${label}`, { skip }, async () => {
    const page = await open(search);
    const b = await onScreen(page, 'ORB-5');
    await drag(page, { x: b.x + b.width - 1, y: b.y + b.height / 2 }, PX_PER_DAY);
    assert.deepEqual(await records(page), withDue('ORB-5', '2026-10-31'), 'a drag from the right edge moves the due date');
    await page.evaluate(() => window.store.undo());

    await bar(page, 'ORB-5').focus();
    await page.keyboard.press('Enter');
    assert.match(await page.locator('.fs-gantt-live').textContent(), /^Moving Approve travel budget, which has no start\./);
    for (const key of ['Shift+ArrowRight', 'Shift+ArrowLeft', 'Alt+ArrowRight', 'Alt+ArrowLeft']) await page.keyboard.press(key);
    await page.keyboard.press('Enter');
    assert.deepEqual(await records(page), issues, 'resize keys change nothing');

    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    assert.deepEqual(await records(page), withDue('ORB-5', '2026-10-29'), 'one ArrowLeft moves the due date one day earlier');
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}

for (const search of ['', '?scheduler']) {
  const label = search ? ' with autoSchedule' : '';
  test(`a start-only issue keeps no due date, and a drag writes only its start in Jira notation${label}; one undo restores it`, { skip }, async () => {
    const page = await open(search);
    await clearDue(page);
    assert.deepEqual(await records(page), startOnly, 'clearing the due date writes nothing else');
    await reveal(page, '2026-11-16');
    const b = await onScreen(page, 'ORB-2');
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 3 * PX_PER_DAY);
    assert.deepEqual(await records(page), withStart('2026-11-19'), 'only ORB-2 changed, and only its start');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), startOnly);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`a start-only issue has no resize: an edge drag moves it, Shift or Alt with arrows does nothing, and an arrow moves its start${label}`, { skip }, async () => {
    const page = await open(search);
    await clearDue(page);
    await reveal(page, '2026-11-16');
    const b = await onScreen(page, 'ORB-2');
    await drag(page, { x: b.x + 1, y: b.y + b.height / 2 }, PX_PER_DAY);
    assert.deepEqual(await records(page), withStart('2026-11-17'), 'a drag from the left edge moves the start');
    await page.evaluate(() => window.store.undo());

    await bar(page, 'ORB-2').focus();
    await page.keyboard.press('Enter');
    assert.match(await page.locator('.fs-gantt-live').textContent(), /^Moving Book vehicle rentals, which has no end\. Arrow keys move its start by one step/);
    for (const key of ['Shift+ArrowRight', 'Shift+ArrowLeft', 'Alt+ArrowRight', 'Alt+ArrowLeft']) await page.keyboard.press(key);
    await page.keyboard.press('Enter');
    assert.deepEqual(await records(page), startOnly, 'resize keys change nothing');

    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.deepEqual(await records(page), withStart('2026-11-17'), 'one ArrowRight moves the start one day later');
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}

for (const search of ['?milestone', '?milestone&scheduler']) {
  const label = search.includes('scheduler') ? ' with autoSchedule' : '';
  test(`a milestone with only a start keeps no due date: a drag writes only its start${label}; one undo restores it`, { skip }, async () => {
    const page = await open(search);
    await clearDue(page);
    await reveal(page, '2026-11-16');
    assert.equal(await bar(page, 'ORB-2').getAttribute('data-kind'), 'milestone');
    const b = await onScreen(page, 'ORB-2');
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 3 * PX_PER_DAY);
    assert.deepEqual(await records(page), withStart('2026-11-19'), 'only ORB-2 changed, and only its start');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), startOnly);
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}

const withEstimate = (estimate, seconds) => startOnly.map((i) => (i.key === 'ORB-2' ? { ...i, fields: { ...i.fields, timetracking: { ...i.fields.timetracking, originalEstimate: estimate, originalEstimateSeconds: seconds } } } : i));

for (const search of ['?estimate', '?estimate&scheduler']) {
  const label = search.includes('scheduler') ? ' with autoSchedule' : '';
  test(`an issue with a start and an estimate keeps no due date: a drag writes only its start${label}; one undo restores it`, { skip }, async () => {
    const page = await open(search);
    await clearDue(page);
    await reveal(page, '2026-11-16');
    assert.equal(await bar(page, 'ORB-2').getAttribute('data-single'), null, 'a full bar, its end from the estimate');
    const b = await onScreen(page, 'ORB-2');
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 3 * PX_PER_DAY);
    assert.deepEqual(await records(page), withStart('2026-11-19'), 'only ORB-2 changed, and only its start');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), startOnly);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`resizing an issue with a start and an estimate writes its estimate, not a due date${label}; one undo restores it`, { skip }, async () => {
    const page = await open(search);
    await clearDue(page);
    await reveal(page, '2026-11-16');
    const b = await onScreen(page, 'ORB-2');
    await drag(page, { x: b.x + b.width - 1, y: b.y + b.height / 2 }, PX_PER_DAY);
    assert.deepEqual(await records(page), withEstimate('4d', 115200), 'only ORB-2 changed, and only its estimate');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), startOnly);
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}

const noEstimate = issues.map((i) => (i.key === 'ORB-2' ? { ...i, fields: { ...i.fields, timetracking: { ...i.fields.timetracking, originalEstimate: null, originalEstimateSeconds: null } } } : i));
const withDates = (start, duedate) => noEstimate.map((i) => (i.key === 'ORB-2' ? { ...i, fields: { ...i.fields, customfield_10300: start, duedate } } : i));
const clearEstimate = (page) =>
  page.evaluate(() => window.store.transact((d) => d.update('ORB-2', (r) => ({ ...r, fields: { ...r.fields, timetracking: { ...r.fields.timetracking, originalEstimate: null, originalEstimateSeconds: null } } }))));

for (const search of ['?estimate', '?estimate&scheduler']) {
  const label = search.includes('scheduler') ? ' with autoSchedule' : '';
  test(`an issue with a start and a due date keeps no estimate: a drag writes only its dates${label}; one undo restores it`, { skip }, async () => {
    const page = await open(search);
    await clearEstimate(page);
    assert.deepEqual(await records(page), noEstimate, 'clearing the estimate writes nothing else');
    await reveal(page, '2026-11-16');
    const b = await onScreen(page, 'ORB-2');
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, 3 * PX_PER_DAY);
    assert.deepEqual(await records(page), withDates('2026-11-19', '2026-12-02'), 'only ORB-2 changed, and only its dates, its ten work days kept');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), noEstimate);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`resizing an issue with a start and a due date writes its due date, not an estimate${label}; one undo restores it`, { skip }, async () => {
    const page = await open(search);
    await clearEstimate(page);
    await reveal(page, '2026-11-16');
    const b = await onScreen(page, 'ORB-2');
    await drag(page, { x: b.x + b.width - 1, y: b.y + b.height / 2 }, -PX_PER_DAY);
    assert.deepEqual(await records(page), withDates('2026-11-16', '2026-11-26'), 'only ORB-2 changed, and only its due date');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), noEstimate);
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}

/** Presses on the issue's grid row and drops it on the timeline early in day `iso`, which snaps to that day, in its own row. */
async function dropRow(page, key, iso) {
  const from = await page.evaluate((key) => {
    const row = [...document.querySelectorAll('.fs-grid-body [role=row]')].find((r) => r.querySelector('[aria-colindex="1"]')?.textContent === key);
    const b = row.querySelector('[aria-colindex="2"]').getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }, key);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y, { steps: 2 });
  await page.mouse.move((await dayX(page, iso)) + 4, from.y, { steps: 10 });
  await page.mouse.up();
}
const update = (key, fields) => issues.map((i) => (i.key === key ? { ...i, fields: { ...i.fields, ...fields } } : i));

for (const search of ['?estimate', '?estimate&scheduler', '', '?scheduler']) {
  const label = `${search.includes('estimate') ? 'with the estimate mapped' : 'with no duration field'}${search.includes('scheduler') ? ', with autoSchedule' : ''}`;
  test(`an undated issue row dropped on the timeline gets its start in Jira notation, and a length only when it has none (${label}); one undo restores it`, { skip }, async () => {
    const page = await open(search);
    if (search.includes('estimate')) {
      await dropRow(page, 'ORB-3', '2026-10-21');
      assert.deepEqual(await records(page), update('ORB-3', { customfield_10300: '2026-10-21' }), 'ORB-3 has an estimate: only its start field changed');
      await page.evaluate(() => window.store.undo());
      assert.deepEqual(await records(page), issues);
    }
    await dropRow(page, 'ORB-4', '2026-10-22');
    const length = search.includes('estimate') ? { timetracking: { originalEstimate: '1d', originalEstimateSeconds: 28800 } } : { duedate: '2026-10-22' };
    assert.deepEqual(await records(page), update('ORB-4', { customfield_10300: '2026-10-22', ...length }), 'ORB-4 has no length: its start and defaultDuration, as an estimate or as a due date');
    await page.evaluate(() => window.store.undo());
    assert.deepEqual(await records(page), issues);
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}
