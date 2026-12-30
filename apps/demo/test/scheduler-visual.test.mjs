// Scheduler drawing defects a theme preset showed, one check per class:
// time-grid event text in whole lines, hour labels on one line in the gutter, narrow resource bars without text
// fragments, the "+K" control holding its text and filled as an event, the calendar checkboxes and title following
// tokens, and month lanes by `--fs-density` without overflowing the pane.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const skip = browserSkip();

let browser;
let bundle = '';
before(async () => {
  if (skip) return;
  const esbuild = createRequire(createRequire(import.meta.url).resolve('vite'))('esbuild');
  const entry = [
    "export { createScheduler } from './packages/scheduler/src/index.ts';",
    "export { createStore } from './packages/data/src/index.ts';",
    "export { isoDateTime, keyField } from './packages/time/src/index.ts';",
    "export { assignmentField } from './packages/scheduling/src/index.ts';",
  ].join('\n');
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: repo, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'FS', write: false, logLevel: 'error' });
  bundle = out.outputFiles[0].text;
  browser = await launch();
});
after(() => browser?.close());

/** A page with one scheduler in `#s` (`css` on its wrapper `#t`), built in the page from `config`. */
async function mount(config, css, size = { width: 1000, height: 700 }) {
  const page = await browser.newPage({ viewport: size, locale: 'en-US' });
  await page.setContent(`<div id="t" style="${css}"><div id="s" style="height:${size.height - 20}px;width:${config.width ?? size.width - 20}px"></div></div>`);
  await page.addScriptTag({ content: bundle });
  await page.evaluate((c) => {
    const { createScheduler, createStore, isoDateTime, keyField, assignmentField } = globalThis.FS;
    const at = (d, h, m = 0) => new Date(Date.UTC(2026, 2, 2 + d, h, m)).toISOString();
    const records = c.events.map(([id, d, h, m, minutes, who, title]) => ({ id, title: title ?? `Event ${id}`, start: at(d, h, m), end: new Date(Date.parse(at(d, h, m)) + minutes * 60_000).toISOString(), who: who === undefined ? [] : [{ resource: who }], group: 'a' }));
    createScheduler(document.getElementById('s'), {
      store: createStore({ getId: (r) => r.id, records }),
      fields: { start: keyField('start', isoDateTime), end: keyField('end', isoDateTime) },
      writer: { newId: () => 'n', write: (r) => r },
      title: (r) => r.title,
      zone: 'UTC',
      locale: 'en-US',
      view: c.view,
      date: Date.UTC(2026, 2, 2),
      now: () => Date.UTC(2026, 2, 2, 0, 0),
      scrollHour: 0,
      groups: { field: { read: (r) => [r.group] }, list: [{ key: 'a', name: 'A' }] },
      ...(c.people && { resources: { records: createStore({ getId: (p) => p.id, records: Array.from({ length: c.people }, (_, i) => ({ id: `p${i}`, name: `Person ${i}` })) }), assignments: assignmentField('who'), name: (p) => p.name } }),
      ...(c.maxLanes && { maxLanes: c.maxLanes }),
    });
  }, config);
  return page;
}

const LONG = 'Quarterly planning review with the whole team';

test('time-grid event text shows whole lines only, at any hour height', { skip }, async () => {
  for (const density of [0.8, 1, 1.3]) {
    // Durations from one to four lines, in columns narrow enough that the title wraps.
    const events = [20, 40, 45, 60, 75, 90, 100, 130].map((min, i) => [`e${i}`, 0, 1 + 2 * i, 0, min, undefined, LONG]);
    const page = await mount({ view: 'day', width: 220, events }, `--fs-density:${density}`);
    try {
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll('.fs-sched-times .fs-sched-ev')].flatMap((b) => {
          const text = b.firstElementChild;
          const box = b.getBoundingClientRect();
          const lines = text.getClientRects();
          const shown = text.getBoundingClientRect();
          // The text box ends inside the card on a whole line: its height less the 1px top padding is a multiple of 16.
          const whole = Math.round(shown.height - 1) % 16 === 0;
          return b.scrollHeight <= b.clientHeight && shown.bottom <= box.bottom + 0.5 && whole && lines.length ? [] : [`${b.textContent} ${box.height}px: text ${shown.height}px, scroll ${b.scrollHeight}/${b.clientHeight}`];
        }),
      );
      assert.deepEqual(bad, [], `density ${density}`);
    } finally {
      await page.close();
    }
  }
});

test('hour labels stay on one line inside a gutter as wide as the widest label', { skip }, async () => {
  for (const css of ['', '--fs-font:monospace', 'font-size:20px;--fs-font:monospace']) {
    const page = await mount({ view: 'week', events: [] }, css);
    try {
      const out = await page.evaluate(() => {
        const gutter = document.querySelector('.fs-sched-times>.fs-sched-gutter').getBoundingClientRect();
        const labels = [...document.querySelectorAll('.fs-sched-hour')].map((l) => l.getBoundingClientRect());
        const head = document.querySelector('.fs-sched-head .fs-sched-gutter').getBoundingClientRect();
        return { oneLine: labels.every((r) => r.height < 20), inside: labels.every((r) => r.left >= gutter.left && r.right <= gutter.right), width: gutter.width, head: head.width, min: Math.min(...labels.map((r) => r.left - gutter.left)) };
      });
      assert.ok(out.oneLine, `${css || 'no theme'}: a label wraps`);
      assert.ok(out.inside && (out.width === 56 || out.min >= 4), `${css || 'no theme'}: a label leaves the gutter (${JSON.stringify(out)})`);
      assert.equal(out.head, out.width, 'header gutter matches');
      if (!css) assert.equal(out.width, 56, 'no theme keeps the 56px gutter');
    } finally {
      await page.close();
    }
  }
});

test('narrow resource bars show colour only, with their text in the tooltip and name; "+K" holds its text and is filled as an event', { skip }, async () => {
  // Three overlapping events in one row past one lane: two drawn, one behind "+1". e3 is 10 minutes, a narrow bar.
  const events = [
    ['e1', 0, 9, 0, 120, 'p0'],
    ['e2', 0, 9, 30, 120, 'p0'],
    ['e3', 0, 14, 0, 10, 'p0'],
    ['e4', 0, 9, 45, 60, 'p0'],
  ];
  const page = await mount({ view: 'resource-day', people: 1, maxLanes: 2, events }, '');
  try {
    const out = await page.evaluate(() => {
      const bars = [...document.querySelectorAll('.fs-sched-lane .fs-sched-ev')].map((b) => ({
        key: b.dataset.key.split('@')[0],
        width: b.getBoundingClientRect().width,
        bare: 'bare' in b.dataset,
        textShown: getComputedStyle(b.firstElementChild).visibility === 'visible',
        title: b.title,
        name: b.querySelector('.fs-sched-sr').textContent,
        // A resize handle of a bar without text still takes the pointer.
        handles: [...b.querySelectorAll('.fs-sched-rs')].every((h) => {
          const r = h.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return hit.parentElement === b && hit.classList.contains('fs-sched-rs');
        }),
      }));
      const more = document.querySelector('.fs-sched-lane .fs-sched-overflow');
      const ev = document.querySelector('.fs-sched-lane .fs-sched-ev:not([data-bare])');
      return { bars, more: more && { text: more.textContent, fits: more.scrollHeight <= more.clientHeight, bg: getComputedStyle(more).backgroundColor, fg: getComputedStyle(more).color, evBg: getComputedStyle(ev).backgroundColor, evFg: getComputedStyle(ev).color, border: getComputedStyle(more).borderTopWidth } };
    });
    for (const b of out.bars) {
      assert.equal(b.bare, b.width < 48, `${b.key} ${b.width}px`);
      assert.equal(b.textShown, !b.bare, `${b.key} text`);
      assert.equal(b.title, b.bare ? b.name : '', `${b.key} tooltip`);
      assert.ok(b.handles, `${b.key} resize handles take the pointer`);
    }
    assert.ok(out.bars.some((b) => b.bare), 'precondition: a narrow bar');
    assert.ok(out.more, 'precondition: a "+K" control');
    assert.equal(out.more.text, '+1');
    assert.ok(out.more.fits, '"+K" text is clipped');
    assert.deepEqual([out.more.bg, out.more.fg, out.more.border], [out.more.evBg, out.more.evFg, '0px'], '"+K" is filled as an event');
  } finally {
    await page.close();
  }
});

test('calendar checkboxes take the primary colour and the title follows --fs-text-scale', { skip }, async () => {
  const page = await mount({ view: 'week', events: [] }, '--fs-primary:#ff0000;--fs-text-scale:1.25');
  try {
    const out = await page.evaluate(() => ({
      accent: getComputedStyle(document.querySelector('.fs-sched-groups input')).accentColor,
      size: getComputedStyle(document.querySelector('.fs-sched-bar h2')).fontSize,
    }));
    assert.deepEqual(out, { accent: 'rgb(255, 0, 0)', size: '20px' });
  } finally {
    await page.close();
  }
});

test('month lanes follow --fs-density, show fewer lanes when a week row cannot hold them, and never overflow the pane', { skip }, async () => {
  // Five events a day on the first week's Monday to Wednesday: more than any lane count shows.
  const events = [0, 1, 2].flatMap((d) => [8, 9, 10, 11, 12].map((h) => [`d${d}h${h}`, d, h, 0, 30]));
  const seen = {};
  for (const density of [0.8, 1, 1.3]) {
    const page = await mount({ view: 'month', events }, `--fs-density:${density}`, { width: 1000, height: 760 });
    try {
      const out = await page.evaluate(() => {
        const weeks = document.querySelector('.fs-sched-weeks');
        const cell = document.querySelector('.fs-sched-week .fs-sched-cell:not([hidden]) .fs-sched-more').parentElement;
        const chips = [...cell.parentElement.querySelectorAll('.fs-sched-ev')].map((b) => b.getBoundingClientRect());
        const more = cell.querySelector('.fs-sched-more').getBoundingClientRect();
        const box = cell.getBoundingClientRect();
        return {
          fits: weeks.scrollHeight <= weeks.clientHeight,
          chip: chips[0].height,
          lanes: new Set(chips.map((c) => c.top)).size,
          moreBelowChips: chips.every((c) => c.bottom <= more.top + 0.5),
          moreInCell: more.bottom <= box.bottom + 0.5,
        };
      });
      assert.ok(out.fits, `density ${density}: the weeks overflow`);
      assert.equal(out.chip, Math.max(18, Math.round(22 * density)) - 2, `density ${density}: chip height`);
      assert.ok(out.moreBelowChips && out.moreInCell, `density ${density}: "+N more" placement ${JSON.stringify(out)}`);
      seen[density] = out.lanes;
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(seen, { 0.8: 3, 1: 3, 1.3: 2 }, 'a 740px pane holds the default three lanes, two at spacious');
});
