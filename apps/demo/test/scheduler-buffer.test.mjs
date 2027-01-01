// Travel and setup time held around a Scheduler event (scheduler.html?buffers=1, `EventFields.bufferBefore`): the
// strips the time grid and the resource rows draw, the held span the overlap refusals use, and the same strips in the
// output scene. People p0 and p3 work office hours (9 to 17 on weekdays), p1 early shifts, p2 has no calendar and takes
// two events at once; rows 0 Unassigned, 1 p0, 2 p1, 3 p2, 4 p3. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

const skip = browserSkip();
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
const FONT = Array.from(testFont({ widths: { ...Object.fromEntries(Array.from({ length: 95 }, (_, i) => [String.fromCharCode(32 + i), i ? 500 : 250])), '\u202f': 250 }, name: 'TestSans' }));
const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');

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

async function open(search, page = 'scheduler.html', ready = '.fs-sched-lane, .fs-sched-col') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}${search}`);
  await tab.waitForFunction((s) => document.querySelector(s), ready);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
const seed = (tab, records) => tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), records);
const record = (tab, id) => tab.evaluate((id) => window.store.get(id) ?? null, id);
const txCount = (tab) => tab.evaluate(() => window.txLog.length);
/** The live text without the zero-width space a repeat carries (`announce`; see `live-region.test.mjs`). */
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent.replaceAll('\u200B', ''));
const sel = (id, start, row) => `.fs-sched-lane[data-row="${row}"] [data-key="${id}@${start}"]`;
const ev = (id, start, end, who, more = {}) => ({ id, title: `Ev ${id}`, start, end, assignees: who.map((resource) => ({ resource })), ...more });

async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical' || v.id === 'empty-table-header').map((v) => `${v.id} (${v.nodes.length})`);
}

/** Viewport point at wall time `t` in resource timeline row `row`. */
const lanePoint = (tab, row, t) =>
  tab.evaluate(([row, t]) => {
    const r = document.querySelector(`.fs-sched-lane[data-row="${row}"]`).getBoundingClientRect();
    const { from, to } = window.scheduler.getRange();
    return { x: r.left + ((t - from) / (to - from)) * r.width, y: r.top + 12 };
  }, [row, t]);

/** A point inside the drawn event `selector`, off its resize handles. */
const grip = (tab, selector) =>
  tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 12), y: r.top + r.height / 2 };
  }, selector);

async function drag(tab, from, to) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  await tab.mouse.move(from.x + 6, from.y, { steps: 2 });
  await tab.mouse.move(to.x, to.y, { steps: 8 });
  await tab.mouse.up();
}

/** Picks up the focused event `selector` by keys, presses `keys`, and drops it. */
async function keyMove(tab, selector, keys) {
  await tab.focus(selector);
  await tab.keyboard.press('Enter');
  for (const k of keys) await tab.keyboard.press(k);
  await tab.keyboard.press('Enter');
  return live(tab);
}

test('the time grid draws a strip over the time an event holds, in the event\'s own column and clear of every event box, hidden from assistive tech; axe 0', { skip }, async () => {
  const tab = await open('?view=day&events=0&buffers=1');
  // a and b do not overlap, but a's 30 minutes after and b's 15 minutes before do, so they take two columns.
  await seed(tab, [
    { id: 'a', title: 'Ev a', start: at(0, 9), end: at(0, 10), after: 60 },
    { id: 'b', title: 'Ev b', start: at(0, 11), end: at(0, 12), before: 15 },
    { id: 'c', title: 'Ev c', start: at(0, 15), end: at(0, 16) },
  ]);
  const got = await tab.evaluate(() => {
    const col = document.querySelector('.fs-sched-col');
    const box = (e) => {
      const r = e.getBoundingClientRect();
      const c = col.getBoundingClientRect();
      return { x: Math.round(r.left - c.left), width: Math.round(r.width), minute: Math.round((r.top - c.top) / (col.clientHeight / 1440)), end: Math.round((r.bottom - c.top) / (col.clientHeight / 1440)) };
    };
    const strips = [...col.querySelectorAll('.fs-sched-buffer')];
    const events = [...col.querySelectorAll('.fs-sched-ev')];
    const over = strips.flatMap((s) => {
      const a = s.getBoundingClientRect();
      return events.filter((e) => {
        const b = e.getBoundingClientRect();
        return a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
      }).map((e) => `${s.className} over ${e.dataset.key}`);
    });
    return {
      strips: strips.map(box),
      hidden: strips.map((s) => s.getAttribute('aria-hidden')),
      pointer: strips.map((s) => getComputedStyle(s).pointerEvents),
      columns: events.map((e) => [e.dataset.key, Math.round(e.getBoundingClientRect().width)]),
      over,
      names: events.map((e) => e.querySelector('.fs-sched-sr').textContent),
    };
  });
  assert.deepEqual(got.strips.map((s) => [s.minute, s.end]), [[600, 660], [645, 660]], 'a holds 10:00 to 11:00, b holds 10:45 to 11:00');
  assert.deepEqual(got.hidden, ['true', 'true'], 'aria-hidden');
  assert.deepEqual(got.pointer, ['none', 'none'], 'pointer events pass through');
  assert.deepEqual(got.over, [], 'no strip lies over an event box');
  // a and b share a cluster through their held spans, so both are half the column; c is alone and takes all of it.
  const [wa, wb, wc] = got.columns.map(([, w]) => w);
  assert.ok(Math.abs(wa - wb) <= 2 && wc > wa * 1.8, `a ${wa}px and b ${wb}px side by side, c ${wc}px alone`);
  assert.deepEqual(got.names.slice(0, 2).map((t) => t.replace(/\s/gu, ' ')), ['Ev a, Monday, March 16, 9:00 AM to 10:00 AM, 60 minutes after', 'Ev b, Monday, March 16, 11:00 AM to 12:00 PM, 15 minutes before']);
  assert.deepEqual(await axe(tab), []);
  await close(tab);
});

test('a buffer books the resource: a pointer drag and a keyboard move whose held spans meet are refused and one that only touches is written', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&buffers=1&overlap=1');
  const a = ev('a', at(0, 9), at(0, 10), ['p0'], { after: 15 });
  const b = ev('b', at(0, 11), at(0, 12), ['p0'], { before: 15 });
  await seed(tab, [a, b]);
  let tx = await txCount(tab);
  const refused = /^Not moved: Ev b would overlap on Hana Seo, Monday, March 16, 10:00\sAM to 10:15\sAM$/u;

  // 10:15 holds from 10:00, over the 15 minutes a holds after itself; the events themselves never touch.
  assert.match(await keyMove(tab, sel('b', b.start, 1), ['ArrowLeft', 'ArrowLeft', 'ArrowLeft']), refused, 'a keyboard move whose buffer overlaps');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.deepEqual(await record(tab, 'b'), b);

  const from = await grip(tab, sel('b', b.start, 1));
  const start = await lanePoint(tab, 1, b.start);
  const to = await lanePoint(tab, 1, at(0, 10.25));
  await drag(tab, from, { x: to.x + (from.x - start.x), y: to.y });
  assert.match(await live(tab), refused, 'a pointer drag whose buffer overlaps');
  assert.equal(await txCount(tab), tx, 'nothing written');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-ghost').length), 0, 'no preview left behind');

  // 10:30 holds from 10:15, where a stops holding: half-open spans that touch do not overlap.
  assert.match(await keyMove(tab, sel('b', b.start, 1), ['ArrowLeft', 'ArrowLeft']), /^Moved Ev b to Monday, March 16, 10:30\sAM/u, 'a move whose buffers only touch');
  assert.equal(await txCount(tab), ++tx);
  assert.equal((await record(tab, 'b')).start, at(0, 10.5));
  await close(tab);
});

test('the store hook sees the held span: an editor save and a write at 10:20 are refused, at 10:30 written', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&buffers=1&refuse=store');
  const a = ev('a', at(0, 9), at(0, 10), ['p0'], { after: 15 });
  const b = ev('b', at(0, 11), at(0, 12), ['p0'], { before: 15 });
  await seed(tab, [a, b]);
  const tx = await txCount(tab);
  const move = (t) => tab.evaluate((t) => { try { window.store.transact((d) => d.update('b', (r) => ({ ...r, start: t, end: t + 3_600_000 }))); return 'ok'; } catch (e) { return e.code ?? e.name; } }, t);
  assert.equal(await move(at(0, 10) + 20 * 60_000), 'overlap', 'a direct write at 10:20 is refused by the hook');
  assert.equal(await txCount(tab), tx, 'nothing written');

  await tab.focus(sel('b', b.start, 1));
  await tab.keyboard.press('F2');
  await tab.fill('.fs-sched-editor [name=bufferBefore]', '75');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  const alert = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-editor[open] [role=alert]')].map((e) => e.textContent).join(' '));
  assert.match(alert, /would overlap on Hana Seo/u, 'the editor stays open and says why a 75 minute buffer is refused');
  assert.equal(await txCount(tab), tx, 'nothing written');
  await tab.keyboard.press('Escape');

  assert.equal(await move(at(0, 10.5)), 'ok', 'a write at 10:30 is written');
  assert.equal((await record(tab, 'b')).start, at(0, 10.5));
  await close(tab);
});

test('the default editor writes the minutes held around an event through the writer, and clears a field set to 0', { skip }, async () => {
  const tab = await open('?view=day&events=0&buffers=1');
  await seed(tab, [{ id: 'a', title: 'Ev a', start: at(0, 9), end: at(0, 10), before: 30 }]);
  await tab.focus(`.fs-sched-col [data-key="a@${at(0, 9)}"]`);
  await tab.keyboard.press('F2');
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-editor :is([name=bufferBefore], [name=bufferAfter])')].map((i) => [i.name, i.type, i.value])), [['bufferBefore', 'number', '30'], ['bufferAfter', 'number', '0']]);
  await tab.fill('.fs-sched-editor [name=bufferBefore]', '0');
  await tab.fill('.fs-sched-editor [name=bufferAfter]', '20');
  await tab.click('.fs-sched-editor button:text-is("Save")');
  await tab.waitForFunction(() => !document.querySelector('.fs-sched-editor[open]'));
  assert.deepEqual(await record(tab, 'a'), { id: 'a', title: 'Ev a', start: at(0, 9), end: at(0, 10), before: 0, after: 20 }, 'an emptied field writes 0, which holds nothing');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-buffer').length), 1, 'one strip left, after the event');
  await close(tab);
});

test('the output scene draws the strips where the screen does, in an RTL host too', { skip }, async () => {
  for (const dir of ['ltr', 'rtl']) {
    const tab = await open(`?view=day&events=0&buffers=1${dir === 'rtl' ? '&dir=rtl' : ''}`, 'scheduler-output.html', '.fs-sched-col');
    await seed(tab, [
      { id: 'a', title: 'Ev a', start: at(0, 9), end: at(0, 10), before: 30, after: 60 },
      { id: 'b', title: 'Ev b', start: at(0, 11), end: at(0, 12), before: 15 },
      { id: 'c', title: 'Ev c', start: at(0, 15), end: at(0, 16), after: 45 },
    ]);
    const got = await tab.evaluate(({ font, rtl }) => {
      const scene = window.schedulerScene(window.scheduler, { fonts: [window.readFont(Uint8Array.from(font))] });
      document.querySelector('.fs-sched-tg').scrollTop = 0;
      const o = document.querySelector('.fs-sched-times').getBoundingClientRect();
      const screen = [...document.querySelectorAll('.fs-sched-col .fs-sched-buffer')].map((e) => {
        const r = e.getBoundingClientRect();
        return [rtl ? scene.width - (o.right - r.left) : r.left - o.left, r.top - o.top + scene.repeat.top, r.width, r.height];
      });
      const drawn = scene.items[0].items.filter((i) => i.kind === 'clip').map((i) => [i.x, i.y, i.width, i.height]);
      return { screen, drawn };
    }, { font: FONT, rtl: dir === 'rtl' });
    assert.ok(got.screen.length >= 3, `${dir}: the page draws strips (${got.screen.length})`);
    assert.equal(got.drawn.length, got.screen.length, `${dir}: one scene strip per screen strip`);
    const sort = (xs) => [...xs].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    sort(got.screen).forEach((box, i) => box.forEach((v, j) => assert.ok(Math.abs(v - sort(got.drawn)[i][j]) <= 1, `${dir}: strip ${i} part ${j}, screen ${v} scene ${sort(got.drawn)[i][j]}`)));
    await close(tab);
  }
});

const MIN = 60_000;
/** Events whose own time is outside the anchor day: one ends the evening before, one starts just after midnight. */
const OUTSIDE = [
  { id: 'prev', title: 'Ev prev', start: at(-1, 23), end: at(-1, 23.5), after: 50 },
  { id: 'next', title: 'Ev next', start: at(1, 0) + 10 * MIN, end: at(1, 1), before: 30 },
];
/** Minute of the anchor day each strip of the first time-grid column covers, and the event boxes drawn beside them. */
const columnStrips = (tab) =>
  tab.evaluate(() => {
    const col = document.querySelector('.fs-sched-col');
    const min = (px) => Math.round(px / (col.clientHeight / 1440)) || 0;
    const c = col.getBoundingClientRect();
    return {
      strips: [...col.querySelectorAll('.fs-sched-buffer')].map((e) => {
        const r = e.getBoundingClientRect();
        return [min(r.top - c.top), min(r.bottom - c.top)];
      }),
      events: [...col.querySelectorAll('.fs-sched-ev')].map((e) => e.dataset.key),
    };
  });

/** Free runs per row name, in minutes of the day. */
const laneFree = (tab) =>
  tab.evaluate(() => {
    const { from, to } = window.scheduler.getRange();
    const out = {};
    for (const cell of document.querySelectorAll('.fs-sched-lrow:not([hidden]) > .fs-sched-lane')) {
      const r = cell.getBoundingClientRect();
      const t = (x) => Math.round((((x - r.left) / r.width) * (to - from)) / 60_000);
      out[cell.previousElementSibling.textContent] = [...cell.querySelectorAll('.fs-sched-free')].map((e) => [t(e.getBoundingClientRect().left), t(e.getBoundingClientRect().right)]);
    }
    return out;
  });

test('the time grid draws the strip of an event the day holds only through its buffer, with no box; without the fields the day is empty', { skip }, async () => {
  const tab = await open('?view=day&events=0&buffers=1');
  await seed(tab, OUTSIDE);
  // prev ends 23:30 the evening before and holds 50 minutes after itself; next starts 00:10 the next day after 30.
  assert.deepEqual(await columnStrips(tab), { strips: [[0, 20], [1420, 1440]], events: [] });
  assert.deepEqual(await axe(tab), []);
  await close(tab);

  const plain = await open('?view=day&events=0');
  await seed(plain, OUTSIDE);
  assert.deepEqual(await columnStrips(plain), { strips: [], events: [] }, 'with no buffer field the day draws nothing');
  await close(plain);
});

test('a resource row and a day-timeline row draw the strip of an event outside their own window', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&buffers=1');
  await seed(tab, OUTSIDE.map((e) => ({ ...e, assignees: [{ resource: 'p0' }] })));
  const row = await tab.evaluate(() => {
    const lane = document.querySelector('.fs-sched-lane[data-row="1"]');
    const r = lane.getBoundingClientRect();
    const { from, to } = window.scheduler.getRange();
    const t = (x) => Math.round((from + ((x - r.left) / r.width) * (to - from) - from) / 60_000);
    return {
      strips: [...lane.querySelectorAll('.fs-sched-buffer')].map((e) => [t(e.getBoundingClientRect().left), t(e.getBoundingClientRect().right)]),
      events: [...lane.querySelectorAll('.fs-sched-ev')].map((e) => e.dataset.key),
    };
  });
  assert.deepEqual(row, { strips: [[0, 20], [1420, 1440]], events: [] });
  await close(tab);

  // The day timeline puts each day of the week on one 24-hour axis, so the anchor Monday is row 0 and Tuesday row 1.
  const days = await open('?view=day-timeline&events=0&buffers=1');
  await seed(days, [OUTSIDE[1]]);
  const rows = await days.evaluate(() =>
    [...document.querySelectorAll('.fs-sched-lane')].map((lane) => {
      const r = lane.getBoundingClientRect();
      const t = (x) => Math.round(((x - r.left) / r.width) * 1440);
      return [[...lane.querySelectorAll('.fs-sched-buffer')].map((e) => [t(e.getBoundingClientRect().left), t(e.getBoundingClientRect().right)]), lane.querySelectorAll('.fs-sched-ev').length];
    }));
  assert.deepEqual(rows[0], [[[1420, 1440]], 0], 'Monday holds the last 20 minutes before midnight for an event of Tuesday');
  assert.deepEqual(rows[1], [[[0, 10]], 1], 'Tuesday draws the event and the rest of its buffer');
  assert.deepEqual(await axe(days), []);
  await close(days);
});

test('free time counts the hours an event outside the window holds inside it', { skip }, async () => {
  const tab = await open('?view=resource-day&events=0&resources=4&buffers=1&slots=1');
  // Hana Seo works 9:00 to 17:00. The event ends at 23:30 the evening before and holds 11 hours after itself.
  await seed(tab, [{ id: 'long', title: 'Ev long', start: at(-1, 23), end: at(-1, 23.5), after: 630, assignees: [{ resource: 'p0' }] }]);
  assert.deepEqual((await laneFree(tab))['Hana Seo'], [[600, 1020]], 'free from 10:00, not 9:00');
  await close(tab);
});

test('the lists, the counts and keyboard navigation keep to the events of the window', { skip }, async () => {
  const tab = await open('?view=agenda&events=0&buffers=1', 'scheduler.html', '.fs-sched-main [role=list]');
  // The agenda lists 12 days from the date, so `far` starts the day after its last and holds 30 minutes inside it.
  await seed(tab, [{ id: 'far', title: 'Ev far', start: at(12, 0) + 10 * MIN, end: at(12, 1), before: 30 }, { id: 'in', title: 'Ev in', start: at(0, 9), end: at(0, 10), before: 30 }]);
  assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-agenda-row[data-key]')].map((r) => r.dataset.key.split('@')[0])), ['in'], 'the agenda lists the event of the window alone');
  assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-sched-buffer').length), 0, 'and draws no strip');
  await close(tab);

  const month = await open('?view=month&events=0&buffers=1', 'scheduler.html', '.fs-sched-month');
  await seed(month, OUTSIDE);
  assert.equal(await month.evaluate(() => document.querySelectorAll('.fs-sched-month .fs-sched-ev, .fs-sched-month .fs-sched-buffer').length), 2, 'the month draws each event on its own day and no strip');
  await close(month);

  const day = await open('?view=day&events=0&buffers=1');
  const navs = () => day.evaluate(() => [...document.querySelectorAll('.fs-sched-col [data-nav]')].map((e) => e.dataset.nav));
  await seed(day, [{ id: 'in', title: 'Ev in', start: at(0, 9), end: at(0, 10), before: 30 }]);
  const alone = await navs();
  await seed(day, OUTSIDE);
  assert.deepEqual(await navs(), alone, 'the strips of the events outside the day add no keyboard target');
  await day.focus(`.fs-sched-col [data-key="in@${at(0, 9)}"]`);
  await day.keyboard.press('ArrowRight');
  await day.keyboard.press('ArrowLeft');
  assert.equal(await day.evaluate(() => document.activeElement.dataset.key), `in@${at(0, 9)}`, 'the arrows step over them');
  await close(day);
});

test('the output scene draws the strip of an event the range holds only through its buffer', { skip }, async () => {
  const tab = await open('?view=day&events=0&buffers=1', 'scheduler-output.html', '.fs-sched-col');
  await seed(tab, OUTSIDE);
  const got = await tab.evaluate((font) => {
    const scene = window.schedulerScene(window.scheduler, { fonts: [window.readFont(Uint8Array.from(font))] });
    document.querySelector('.fs-sched-tg').scrollTop = 0;
    const o = document.querySelector('.fs-sched-times').getBoundingClientRect();
    const screen = [...document.querySelectorAll('.fs-sched-col .fs-sched-buffer')].map((e) => {
      const r = e.getBoundingClientRect();
      return [r.left - o.left, r.top - o.top + scene.repeat.top, r.width, r.height];
    });
    let figures = 0;
    const walk = (items) => { for (const i of items) { if (i.role === 'img') figures++; if (i.items) walk(i.items); } };
    walk(scene.items);
    return { screen, drawn: scene.items[0].items.filter((i) => i.kind === 'clip').map((i) => [i.x, i.y, i.width, i.height]), figures };
  }, FONT);
  assert.equal(got.screen.length, 2, 'the page draws both strips');
  assert.equal(got.drawn.length, 2, 'one scene strip per screen strip');
  got.screen.forEach((box, i) => box.forEach((v, j) => assert.ok(Math.abs(v - got.drawn[i][j]) <= 1, `strip ${i} part ${j}, screen ${v} scene ${got.drawn[i][j]}`)));
  assert.equal(got.figures, 0, 'and no event figure');
  await close(tab);
});
