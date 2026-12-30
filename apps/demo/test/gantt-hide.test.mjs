// Gantt non-working time hidden from the scale on gantt.html?hide: a weekend folds
// to the x of the Monday after it, no drawn bar starts or ends inside a hidden span, and a bar dragged by five
// visible day cells lands five working days later, never inside a hidden span. Builds the demo into a temp dir.
// Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { calendar, PROJECT_START } from '../src/gantt-scenario.ts';

const skip = browserSkip();
const DAY = 1440;
const PX_PER_DAY = 40;
const weekdayOf = (t) => (((Math.floor(t / DAY) + 4) % 7) + 7) % 7;
const SATURDAY = (Math.floor(PROJECT_START / DAY) + ((6 - weekdayOf(PROJECT_START) + 7) % 7) + 7) * DAY;
const MONDAY = SATURDAY + 2 * DAY;

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw, extra = '') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?hide&scheduler=0&tasks=200${extra}`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Hidden time: a day with no working minute on the demo calendar, a whole day cell at day zoom. */
const hidden = (t) => calendar.workBetween(Math.floor(t / DAY) * DAY, (Math.floor(t / DAY) + 1) * DAY) === 0;

for (const fw of FRAMEWORKS)
  test(`${fw}: weekends fold to one x, bar ends and a five-cell drag stay out of hidden days`, { skip }, async () => {
    const tab = await open(fw);
    const xs = await tab.evaluate((ts) => ts.map((t) => window.gantt.xOf(t)), [SATURDAY, SATURDAY + 600, SATURDAY + DAY + 1380, MONDAY]);
    assert.deepEqual(xs, [xs[3], xs[3], xs[3], xs[3]], 'a weekend sits at the x of the Monday after it');
    assert.equal(await tab.evaluate((x) => window.gantt.timeAt(x), xs[3]), MONDAY, 'the fold x is Monday 0:00');

    const bars = await tab.evaluate(() =>
      [...document.querySelectorAll('.fs-gantt-bar[data-id]:not([data-kind=summary]):not([data-kind=milestone]):not([data-single])')].map((b) => {
        const left = parseFloat(b.style.left);
        const right = left + parseFloat(b.style.width);
        return { id: b.dataset.id, start: window.gantt.timeAt(left), end: window.gantt.timeAt(right) };
      }),
    );
    assert.ok(bars.length > 5, `${bars.length} task bars drawn`);
    for (const b of bars) {
      assert.ok(!hidden(b.start), `bar ${b.id} starts in hidden time ${b.start}`);
      assert.ok(!hidden(b.end - 1), `bar ${b.id} ends in hidden time ${b.end}`);
    }

    // A Monday start would also land five working days later on a linear scale, through the weekend snap.
    const id = bars.find((b) => weekdayOf(b.start) >= 2 && weekdayOf(b.start) <= 5)?.id;
    assert.ok(id !== undefined, 'a bar starting Tuesday to Friday');
    const before = await tab.evaluate((id) => window.store.get(id), id);
    assert.equal(typeof before.start, 'number');
    await tab.evaluate((t) => {
      const r = document.querySelector('.fs-gantt-right');
      r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
    }, before.start);
    await frames(tab);
    const box = await tab.locator(`.fs-gantt-bar[data-id="${id}"]`).boundingBox();
    const from = { x: box.x + Math.min(box.width / 2, 20), y: box.y + box.height / 2 };
    await tab.mouse.move(from.x, from.y);
    await tab.mouse.down();
    for (let k = 1; k <= 10; k++) await tab.mouse.move(from.x + (5 * PX_PER_DAY * k) / 10, from.y);
    await tab.mouse.up();
    await frames(tab);
    const moved = await tab.evaluate((id) => window.store.get(id), id);
    assert.equal(moved.start, calendar.next(calendar.add(calendar.next(before.start), 5 * 480)), 'five visible cells are five working days');
    assert.ok(!hidden(moved.start) && !hidden(moved.end - 1), `drop lands in hidden time ${moved.start}..${moved.end}`);
    const drawn = await tab.evaluate((id) => [window.gantt.xOf(window.store.get(id).start), parseFloat(document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).style.left)], id);
    assert.ok(Math.abs(drawn[0] - drawn[1]) <= 1, `bar drawn at the dropped start ${drawn}`);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('the scale losing its first week keeps the bars on screen in place', { skip }, async () => {
  const tab = await open('vanilla');
  const origin = await tab.evaluate(() => window.gantt.timeAt(0));
  // Past the first week's tasks; a summary left with no child would draw its stored dates from the first day again.
  const cut = origin + 9 * DAY;
  const ref = await tab.evaluate(
    (cut) =>
      window.store
        .ids()
        .map((id) => window.store.get(id))
        .filter((r) => r.kind === 'task' && r.start >= cut + 14 * 1440)
        .sort((a, b) => a.start - b.start)[0].id,
    cut,
  );
  await tab.evaluate((id) => {
    window.gantt.focusBar(id);
    document.querySelector('.fs-gantt-right').scrollLeft = window.gantt.xOf(window.store.get(id).start) - 300;
  }, ref);
  await frames(tab);
  const x = () => tab.evaluate((id) => document.querySelector(`.fs-gantt-bar[data-id="${id}"]`).getBoundingClientRect().left, ref);
  const before = await x();
  await tab.evaluate((cut) => {
    const early = (r) => [r.start, r.end, r.baseStart, r.baseEnd, r.deadline].some((t) => typeof t === 'number' && t < cut);
    window.store.transact((d) => {
      for (const id of window.store.ids()) if (window.store.get(id).kind !== 'summary' && early(window.store.get(id))) d.remove(id);
    });
  }, cut);
  await frames(tab);
  assert.ok((await tab.evaluate(() => window.gantt.timeAt(0))) >= origin + 7 * DAY, 'the scale starts a week or more later');
  const after = await x();
  assert.ok(Math.abs(after - before) <= 1, `the bar stays where it was on screen: ${before} then ${after}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a bar wholly inside hidden time is a milestone-sized mark at the fold x', { skip }, async () => {
  const tab = await open('vanilla');
  const id = await tab.evaluate(() => window.store.ids().find((id) => window.store.get(id).kind === 'task'));
  await tab.evaluate(([id, start]) => window.store.transact((d) => d.update(id, (r) => ({ ...r, start, end: start + 120, duration: 0 }))), [id, SATURDAY + 600]);
  await frames(tab);
  const got = await tab.evaluate((id) => {
    const bar = document.querySelector(`.fs-gantt-bar[data-id="${id}"]`);
    const ms = document.querySelector('.fs-gantt-bar[data-kind=milestone]');
    return { left: parseFloat(bar.style.left), width: parseFloat(bar.style.width), size: parseFloat(ms.style.width) };
  }, id);
  const fold = await tab.evaluate((t) => window.gantt.xOf(t), MONDAY);
  assert.equal(got.width, got.size, `as wide as a milestone: ${JSON.stringify(got)}`);
  assert.equal(got.left + got.width / 2, fold, 'centred on the x of the Monday after');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('a keyboard move of a Friday bar steps the same with hidden time on and off', { skip }, async () => {
  const moved = async (search) => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await tab.goto(`${base}/gantt.html${search}`);
    await tab.waitForFunction(() => window.gantt && performance.getEntriesByName('fs:first-render').length > 0);
    const tasks = await tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)).filter((r) => r.kind === 'task' && !r.segments));
    const id = tasks.find((r) => weekdayOf(r.start) === 5)?.id ?? assert.fail('a task that starts on a Friday');
    const before = await tab.evaluate((id) => window.store.get(id), id);
    await tab.evaluate((id) => window.gantt.focusBar(id), id);
    for (const k of ['Enter', 'ArrowRight', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
    const after = await tab.evaluate((id) => window.store.get(id), id);
    await tab.close();
    return { id, before, after };
  };
  const off = await moved('?scheduler=0&tasks=200');
  const on = await moved('?hide&scheduler=0&tasks=200');
  assert.equal(on.id, off.id);
  assert.equal(weekdayOf(off.after.start), 2, `two steps from Friday skip the weekend to Tuesday: ${off.before.start} to ${off.after.start}`);
  assert.deepEqual(on.after, off.after, 'the same dates with hidden time on');
});

test('a split segment wholly inside hidden time is a milestone-sized mark at the fold x', { skip }, async () => {
  const tab = await open('vanilla', '&split');
  const id = await tab.evaluate(() => window.store.ids().find((id) => window.store.get(id).segments));
  const friday = SATURDAY - DAY;
  // On the all-day calendar the Saturday segment has work; the scale hides Saturday by the 5x8 calendar.
  const segments = [{ start: friday + 480, end: friday + 1020 }, { start: SATURDAY + 600, end: SATURDAY + 720 }, { start: MONDAY + 480, end: MONDAY + 1020 }];
  await tab.evaluate(([id, segments]) => window.store.transact((d) => d.update(id, (r) => ({ ...r, calendar: 'all-day', start: segments[0].start, end: segments[2].end, segments }))), [id, segments]);
  await tab.evaluate((id) => window.gantt.focusBar(id), id);
  await frames(tab);
  const got = await tab.evaluate((id) => {
    const box = (el) => ({ left: parseFloat(el.style.left), width: parseFloat(el.style.width) });
    return { segments: [...document.querySelectorAll(`.fs-gantt-group[data-id="${id}"] .fs-gantt-segment`)].map(box), size: parseFloat(document.querySelector('.fs-gantt-bar[data-kind=milestone]').style.width) };
  }, id);
  const fold = await tab.evaluate((t) => window.gantt.xOf(t), MONDAY);
  assert.equal(got.segments.length, 3, 'three segments drawn');
  assert.equal(got.segments[1].width, got.size, `as wide as a milestone: ${JSON.stringify(got)}`);
  assert.equal(got.segments[1].left + got.segments[1].width / 2, fold, 'centred on the x of the Monday after');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});

test('the progress grip of a split task with a folded segment sits at its fill end and drags by the drawn segments', { skip }, async () => {
  const tab = await open('vanilla', '&split');
  const id = await tab.evaluate(() => window.store.ids().find((id) => window.store.get(id).segments));
  const friday = SATURDAY - DAY;
  // 540, 120 and 540 work minutes on the all-day calendar; 0.55 fills Friday and the folded Saturday segment.
  const segments = [{ start: friday + 480, end: friday + 1020 }, { start: SATURDAY + 600, end: SATURDAY + 720 }, { start: MONDAY + 480, end: MONDAY + 1020 }];
  await tab.evaluate(([id, segments]) => window.store.transact((d) => d.update(id, (r) => ({ ...r, calendar: 'all-day', start: segments[0].start, end: segments[2].end, segments, progress: 0.55 }))), [id, segments]);
  await tab.evaluate((id) => window.gantt.focusBar(id), id);
  await frames(tab);
  const seg = (k) => tab.locator(`.fs-gantt-group[data-id="${id}"] > .fs-gantt-segment`).nth(k);
  const shown = async () => {
    const first = await seg(0).boundingBox();
    await tab.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
    await frames(tab);
    return tab.evaluate((id) => {
      const fills = [...document.querySelectorAll(`.fs-gantt-group[data-id="${id}"] > .fs-gantt-segment`)].map((el) => {
        const p = el.querySelector('.fs-gantt-progress');
        return parseFloat(el.style.left) + (parseFloat(el.style.width) * parseFloat(p?.style.width ?? '0')) / 100;
      });
      const grip = document.querySelector('.fs-gantt-grip');
      return { grip: grip.hidden ? null : parseFloat(grip.style.left), fills, progress: window.store.get(id).progress };
    }, id);
  };

  const before = await shown();
  assert.ok(Number.isFinite(before.grip), `grip shown at a number: ${JSON.stringify(before)}`);
  assert.ok(Math.abs(before.grip - before.fills[1]) <= 0.5, `grip at the fill end, the right edge of the folded segment: ${JSON.stringify(before)}`);

  const mark = await seg(1).boundingBox();
  const grip = await tab.locator('.fs-gantt-grip:not([hidden])').boundingBox();
  await tab.evaluate(() => {
    window.txs = 0;
    window.store.subscribe(() => window.txs++);
  });
  const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= 5; k++) await tab.mouse.move(from.x + (mark.x + mark.width / 2 - from.x) * (k / 5), from.y);
  await tab.mouse.up();
  await frames(tab);
  assert.equal(await tab.evaluate(() => window.txs), 1, 'one write');
  const after = await shown();
  assert.equal(after.progress, 0.5, `the middle of the folded segment is Friday's work and half of Saturday's: ${JSON.stringify(after)}`);
  assert.ok(Math.abs(after.grip - after.fills[1]) <= 0.5, `grip at the fill end in the folded segment: ${JSON.stringify(after)}`);
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
