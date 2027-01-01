// One scenario per component on gantt.html and scheduler.html: the rows, bars, events, and ARIA drawn, the records
// written for a pointer drag and a keyboard move, a prop change through the engine's setter without a new engine, and
// the user's navigation reported to the props. A Gantt header sort reports one column state, and a `columnState` prop
// keeps the Gantt with its collapse and scroll. On the React, Vue, Angular, and Svelte pages only what a wrapper owns
// and wrapper-contract.test.mjs does not check: the Days cell context and live count, the viewport fit, unmount, the
// groups prop, and the custom editor. Each
// scheduler page's `?editor=custom` editor is a component of its framework, passed as `editor`; with `&factory` the page
// passes the vanilla page's core factory as `editorFactory`.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { stepDate } from '../../../packages/scheduler/src/index.ts';
import { ANCHOR } from '../src/scheduler-scenario.ts';
import { sections, typeSections } from './native-sections.mjs';

const app = new URL('..', import.meta.url).pathname;
const skip = browserSkip();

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

const axeSource = skip ? '' : readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
async function axe(tab) {
  await tab.addScriptTag({ content: axeSource });
  const r = await tab.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
}

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (component, fw) => (fw === 'vanilla' ? `${component}.html` : `${component}-${fw}.html`);
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(component, fw, search = '', height = 720) {
  const tab = await browser.newPage({ viewport: { width: 1280, height } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(component, fw)}${search}`);
  await tab.waitForFunction((name) => window[name] && window.demo && performance.getEntriesByName('fs:first-render').length > 0, component);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Counts engine roots added under the page from now on, and remembers the current one. */
const watchRoots = (tab, selector) =>
  tab.evaluate((selector) => {
    window.firstRoot = document.querySelector(selector);
    window.rootsAdded = 0;
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n instanceof Element && (n.matches(selector) || n.querySelector(selector))) window.rootsAdded++;
    }).observe(document.body, { subtree: true, childList: true });
  }, selector);
const sameRoot = (tab, selector) => tab.evaluate((selector) => ({ same: document.querySelector(selector) === window.firstRoot, added: window.rootsAdded }), selector);

async function drag(tab, from, to, steps = 10) {
  await tab.mouse.move(from.x, from.y);
  await tab.mouse.down();
  for (let k = 1; k <= steps; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps);
  await tab.mouse.up();
}

/** Remembers the store's records, so `changed` can list the ones a later edit replaced. */
const markRecords = (tab) => tab.evaluate(() => (window.marked = new Map(window.store.ids().map((id) => [id, window.store.get(id)]))));
const changed = (tab) => tab.evaluate(() => window.store.ids().filter((id) => window.store.get(id) !== window.marked.get(id)).map((id) => window.store.get(id)));

const ganttIdle = (tab) => tab.waitForFunction(() => !document.querySelector('.fs-gantt-right[aria-busy]'));

/** The Gantt's grid ARIA and shown rows with their cell text, the scale text, and every drawn bar with its box. */
const ganttSnapshot = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-gantt .fs-grid');
    const rows = [...g.querySelectorAll('[role=row]')]
      .filter((r) => r.closest('[hidden]') === null)
      .map((r) => ({
        index: r.getAttribute('aria-rowindex'),
        expanded: r.getAttribute('aria-expanded'),
        cells: [...r.querySelectorAll('[role=gridcell],[role=columnheader]')].sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex')).map((c) => c.textContent),
      }))
      .sort((a, b) => a.index - b.index);
    const bars = [...document.querySelectorAll('.fs-gantt-bar')]
      .map((b) => ({ id: b.dataset.id, label: b.getAttribute('aria-label'), left: b.style.left, width: b.style.width, top: b.style.top }))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return { role: g.getAttribute('role'), label: g.getAttribute('aria-label'), rowcount: g.getAttribute('aria-rowcount'), zoom: window.gantt.getZoom(), scale: document.querySelector('.fs-gantt-scale').textContent, rows, bars };
  });

const barBox = async (tab, id) => {
  const b = await tab.locator(`.fs-gantt-bar[data-id="${id}"]`).boundingBox();
  assert.ok(b, `bar ${id} on screen`);
  return b;
};

/** The task grid's headers as `label width sort`, its row count, and the scroll top of the grid and the timeline. */
const ganttColumns = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-gantt .fs-grid');
    return {
      headers: [...g.querySelectorAll('[role=columnheader]')]
        .sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'))
        .map((h) => `${h.querySelector('.fs-grid-label').textContent} ${h.style.width} ${h.getAttribute('aria-sort') ?? 'none'}`),
      rowcount: g.getAttribute('aria-rowcount'),
      scroll: [g.scrollTop, document.querySelector('.fs-gantt-right').scrollTop],
    };
  });

describe('gantt', { skip }, () => {
  test('the vanilla page renders the same Gantt, writes the same records for a drag and a keyboard move, and applies a zoom prop without a new Gantt', async () => {
    const runs = {};
    for (const fw of FRAMEWORKS) {
      const tab = await open('gantt', fw);
      await ganttIdle(tab);
      await watchRoots(tab, '.fs-gantt');
      const run = { initial: await ganttSnapshot(tab) };
      await markRecords(tab);
      const b = await barBox(tab, 't4');
      const mid = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await drag(tab, mid, { x: mid.x + 80, y: mid.y });
      run.dragged = await changed(tab);
      await markRecords(tab);
      await tab.evaluate(() => window.gantt.focusBar('t8'));
      for (const k of ['Enter', 'ArrowRight', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
      run.keyboard = await changed(tab);
      run.focus = await tab.evaluate(() => document.activeElement.dataset.id);
      await ganttIdle(tab);
      await tab.evaluate(() => window.demo.zoom('week'));
      await frames(tab);
      await ganttIdle(tab);
      run.zoomed = await ganttSnapshot(tab);
      assert.deepEqual(await sameRoot(tab, '.fs-gantt'), { same: true, added: 0 }, `${fw}: the zoom prop kept the Gantt`);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    const v = runs.vanilla;
    assert.equal(v.initial.role, 'treegrid');
    assert.ok(v.initial.rows.length > 10 && v.initial.bars.length > 10, `${v.initial.rows.length} rows, ${v.initial.bars.length} bars`);
    assert.ok(v.dragged.some((r) => r.id === 't4'), 'the drag wrote t4');
    assert.ok(v.dragged.length > 1, 'the drag moved successors');
    assert.ok(v.keyboard.some((r) => r.id === 't8'), 'the keyboard move wrote t8');
    assert.equal(v.focus, 't8', 'focus stays on the moved bar');
    assert.equal(v.initial.zoom, 'day');
    assert.equal(v.zoomed.zoom, 'week');
    assert.notEqual(v.zoomed.scale, v.initial.scale, 'the scale changed');
  });

  test('the vanilla page reports one column state for a header Enter sort and applies a columnState prop without a new Gantt, keeping collapse and scroll', async () => {
    const runs = {};
    for (const fw of FRAMEWORKS) {
      const tab = await open('gantt', fw);
      await ganttIdle(tab);
      await watchRoots(tab, '.fs-gantt');
      const run = { initial: await ganttColumns(tab) };
      await tab.click('.fs-gantt [role=row][aria-rowindex="2"] .fs-grid-toggle');
      await tab.focus('.fs-gantt [role=columnheader][aria-colindex="1"]');
      await tab.keyboard.press('Enter');
      await frames(tab);
      run.reported = await tab.evaluate(() => window.columnStates);
      await tab.evaluate(() => (document.querySelector('.fs-gantt .fs-grid').scrollTop = 3000));
      await frames(tab);
      run.sorted = await ganttColumns(tab);
      await tab.evaluate(() => {
        const s = window.gantt.getColumnState();
        window.demo.columnState({ ...s, columns: s.columns.map((c) => (c.id === 'name' ? { ...c, width: 240 } : c.id === 'end' ? { ...c, hidden: true } : c)), sort: [{ col: 'name', dir: 'desc' }] });
      });
      await frames(tab);
      run.set = await ganttColumns(tab);
      run.reportedAfterSet = await tab.evaluate(() => window.columnStates.length);
      assert.deepEqual(await sameRoot(tab, '.fs-gantt'), { same: true, added: 0 }, `${fw}: the columnState prop kept the Gantt`);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    const v = runs.vanilla;
    assert.deepEqual(v.reported.map((s) => s.sort), [[{ col: 'name', dir: 'asc' }]], 'one column state, sorted by Task');
    assert.ok(Number(v.sorted.rowcount) < Number(v.initial.rowcount), 'the first project is collapsed');
    assert.ok(v.sorted.scroll[0] > 0 && v.sorted.scroll[1] === v.sorted.scroll[0], `scrolled ${v.sorted.scroll}`);
    assert.deepEqual(v.set.headers, ['Task 240px descending', 'Start 102px none', 'Days 84px none']);
    assert.equal(v.set.rowcount, v.sorted.rowcount, 'the setter kept the collapse');
    assert.deepEqual(v.set.scroll, v.sorted.scroll, 'the setter kept the scroll');
    assert.equal(v.reportedAfterSet, 1, 'the setter reports no column state');
  });

  test('the vanilla page draws the same split task groups from the segments field of ?split', async () => {
    const runs = {};
    for (const fw of FRAMEWORKS) {
      const tab = await open('gantt', fw, '?split');
      await ganttIdle(tab);
      await tab.evaluate(() => window.gantt.focusBar('t13'));
      await frames(tab);
      runs[fw] = await tab.evaluate(() =>
        [...document.querySelectorAll('.fs-gantt-group')]
          .map((g) => ({
            id: g.dataset.id,
            label: g.getAttribute('aria-label'),
            parts: [...g.children].map((e) => ({ role: e.getAttribute('role'), label: e.getAttribute('aria-label'), left: e.style.left, width: e.style.width, top: e.style.top, fill: e.firstElementChild?.style.width ?? null })),
          }))
          .sort((a, b) => (a.id < b.id ? -1 : 1)),
      );
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    assert.ok(runs.vanilla.some((g) => g.id === 't13') && runs.vanilla.every((g) => g.parts.length === 3), `${runs.vanilla.length} groups of a whole bar and two segments`);
  });

  test('with ?inherit the vanilla page moves a bar on its summary calendar, and without it on the default calendar', async () => {
    const moved = async (fw, search) => {
      const tab = await open('gantt', fw, search);
      await ganttIdle(tab);
      await tab.evaluate(() => window.store.transact((d) => d.update(window.store.get('t8').parent, { calendar: 'all-day' })));
      await markRecords(tab);
      await tab.evaluate(() => window.gantt.focusBar('t8'));
      for (const k of ['Enter', 'ArrowRight', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
      const out = await changed(tab);
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
      return out;
    };
    const plain = await moved('vanilla', '?scheduler=0');
    const runs = {};
    for (const fw of FRAMEWORKS) runs[fw] = await moved(fw, '?scheduler=0&inherit');
    assert.equal(runs.vanilla.length, 1, 'the keyboard move wrote t8 alone');
    assert.notDeepEqual(runs.vanilla, plain, 't8 moved on all-day, inherited from its summary, and not on the 5x8 default');
  });

  for (const fw of WRAPPERS) {
    test(`${fw}: a value provided above the Gantt reaches every Days cell, also after scrolling`, async () => {
      const tab = await open('gantt', fw);
      for (const top of [0, 3000 * 32]) {
        await tab.evaluate((top) => (document.querySelector('.fs-gantt .fs-grid').scrollTop = top), top);
        await frames(tab);
        const cells = await tab.$$eval('.fs-gantt [role=row]:not([hidden]) [role=gridcell] span[data-parent]', (els) => els.map((e) => e.dataset.parent));
        assert.ok(cells.length > 10, `${cells.length} framework cells at ${top}`);
        assert.deepEqual([...new Set(cells)], ['parent']);
      }
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  for (const fw of WRAPPERS) {
    test(`${fw}: a columnState prop that re-lays out and re-sorts leaves one live Days cell per drawn cell, and unmount releases them all`, async () => {
      const tab = await open('gantt', fw);
      const live = () => tab.evaluate(() => ({ alive: window.log.mounted - window.log.unmounted, shown: document.querySelectorAll('.fs-gantt span[data-parent]').length }));
      await tab.evaluate(() => {
        const s = window.gantt.getColumnState();
        window.demo.columnState({ ...s, columns: s.columns.map((c) => (c.id === 'name' ? { ...c, width: 240 } : c)), sort: [{ col: 'name', dir: 'desc' }] });
      });
      await frames(tab);
      const after = await live();
      assert.ok(after.shown > 10, `${after.shown} Days cells drawn`);
      assert.equal(after.alive, after.shown, 'every Days cell mounted by the change and dropped is destroyed');
      await tab.evaluate(() => window.demo.unmount());
      await tab.evaluate(() => new Promise((r) => setTimeout(r, 50)));
      const log = await tab.evaluate(() => window.log);
      assert.equal(log.unmounted, log.mounted, 'unmount destroyed every Days cell');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  for (const fw of FRAMEWORKS) {
    test(`${fw}: the zoom buttons and the whole Gantt fit a 1280x720 viewport`, async () => {
      const tab = await open('gantt', fw);
      const boxes = await tab.evaluate(() => ['#zoom-in', '#zoom-out', '.fs-gantt'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
      for (const b of boxes) assert.ok(b.top >= 0 && b.bottom <= 720 && b.height > 0, JSON.stringify(b));
      assert.ok(boxes[2].height > 600, `Gantt ${boxes[2].height}px high`);
      await tab.close();
    });
  }

  for (const fw of FRAMEWORKS) {
    test(`${fw}: unmount destroys the Gantt`, async () => {
      const tab = await open('gantt', fw);
      await ganttIdle(tab);
      const label = () => tab.evaluate(() => window.detached.querySelector('.fs-gantt-bar[data-id="t4"]').getAttribute('aria-label'));
      await tab.evaluate(() => (window.detached = document.querySelector('.fs-gantt')));
      const before = await label();
      await tab.evaluate(() => window.demo.unmount());
      await tab.evaluate(() => new Promise((r) => setTimeout(r, 50)));
      assert.equal(await tab.$('.fs-gantt').then((h) => h === null), true);
      await tab.evaluate(() => window.store.transact((d) => d.update('t4', (r) => ({ ...r, name: 'after unmount' }))));
      await frames(tab);
      assert.equal(await label(), before, 'a destroyed Gantt no longer redraws on a store write');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

const HOUR = 3_600_000;
const DAY = 86_400_000;
const HH = 48;
const at = (day, hour = 0) => ANCHOR + day * DAY + hour * HOUR;
const key = (id, start) => `[data-key="${id}@${start}"]`;

/** Viewport point at `hour` in time-grid day column `day`. */
const timePoint = (tab, day, hour) =>
  tab.evaluate(([day, hour, hh]) => {
    const col = document.querySelectorAll('.fs-sched-col')[day];
    const r = col.getBoundingClientRect();
    return { x: r.left + col.clientLeft + col.clientWidth / 2, y: r.top + col.clientTop + hour * hh };
  }, [day, hour, HH]);
const grabPoint = (tab, selector) =>
  tab.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 20), y: r.top + Math.min(r.height / 2, 8) };
  }, selector);

/** The scheduler's region, heading, pressed view, and every drawn event with its label and box. */
const schedulerSnapshot = (tab) =>
  tab.evaluate(() => {
    const root = document.querySelector('.fs-sched');
    const events = [...root.querySelectorAll('.fs-sched-ev')]
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { key: e.dataset.key, label: e.getAttribute('aria-label'), box: [r.left, r.top, r.width, r.height].map(Math.round) };
      })
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.box[0] - b.box[0]));
    return {
      label: root.getAttribute('aria-label'),
      heading: root.querySelector('h2').textContent,
      pressed: root.querySelector('[data-view][aria-pressed=true]').dataset.view,
      view: window.scheduler.getView(),
      date: window.scheduler.getDate(),
      cells: [...root.querySelectorAll('[role=gridcell]')].map((c) => c.getAttribute('aria-label') ?? c.textContent),
      events,
    };
  });

/** Each drawn event and agenda row: its key, where it is drawn, its accessible text, its record's title, and the app content inside it. */
const eventContents = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-sched .fs-sched-ev, .fs-sched .fs-sched-agenda-row[data-key]')]
      .map((e) => ({
        key: e.dataset.key,
        surface: e.dataset.surface ?? 'agenda',
        name: e.querySelector('.fs-sched-sr')?.textContent ?? e.getAttribute('aria-label'),
        title: window.store.get(e.dataset.key.split('@')[0]).title,
        content: [...e.querySelectorAll('[data-parent]')].map((s) => `${s.dataset.parent}:${s.textContent}`),
      }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.surface < b.surface ? -1 : 1)),
  );

describe('scheduler', { skip }, () => {
  test('the vanilla page renders the same week, and the same month after a view and date prop change, without a new scheduler', async () => {
    const runs = {};
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw);
      await watchRoots(tab, '.fs-sched');
      const run = { week: await schedulerSnapshot(tab) };
      await tab.evaluate((date) => window.demo.show('month', date), at(28));
      await frames(tab);
      run.month = await schedulerSnapshot(tab);
      assert.deepEqual(await sameRoot(tab, '.fs-sched'), { same: true, added: 0 }, `${fw}: the props kept the scheduler`);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    const v = runs.vanilla;
    assert.equal(v.week.view, 'week');
    assert.ok(v.week.events.length > 20, `${v.week.events.length} week events`);
    assert.equal(v.month.view, 'month');
    assert.equal(v.month.pressed, 'month');
    assert.equal(v.month.date, at(28));
    assert.notEqual(v.month.heading, v.week.heading);
  });

  test('the vanilla page writes the same record, in one transaction each, for a pointer move and a keyboard move', async () => {
    const runs = {};
    const a = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
    const k = { id: 'k', title: 'Sync', start: at(0, 14), end: at(0, 15) };
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0');
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [a, k]);
      await frames(tab);
      const tx = await tab.evaluate(() => window.txLog.length);
      const grab = await grabPoint(tab, key('a', a.start));
      const to = await timePoint(tab, 2, 11.25);
      await drag(tab, grab, { x: to.x, y: to.y + (grab.y - (await timePoint(tab, 0, 9)).y) });
      await tab.focus(key('k', k.start));
      for (const p of ['Enter', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'Enter']) await tab.keyboard.press(p);
      runs[fw] = {
        a: await tab.evaluate(() => window.store.get('a')),
        k: await tab.evaluate(() => window.store.get('k')),
        transactions: (await tab.evaluate(() => window.txLog.length)) - tx,
        focus: await tab.evaluate(() => document.activeElement.dataset.key),
      };
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, { a: { ...a, start: at(2, 11.25), end: at(2, 12.25) }, k: { ...k, start: at(1, 14.5), end: at(1, 15.5) }, transactions: 2, focus: `k@${at(1, 14.5)}` });
  });

  test('every Gantt page hands `editor` on: F2 on a bar opens the task dialog', async () => {
    for (const fw of WRAPPERS) {
      const tab = await open('gantt', fw, '?editor');
      await tab.locator('.fs-gantt-bar').first().focus();
      await tab.keyboard.press('F2');
      await tab.locator('dialog[open]').waitFor({ timeout: 5000 }).catch(() => assert.fail(`${fw}: no dialog`));
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
  });

  test('every page opens the custom editor of ?editor=custom, as a component and as a core factory, writes its draft in one transaction, and releases it once per open and on unmount', async () => {
    const runs = {};
    const a = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
    for (const [fw, search] of [...['vanilla', ...WRAPPERS].map((fw) => [fw, '']), ...WRAPPERS.map((fw) => [fw, '&factory'])]) {
      const tab = await open('scheduler', fw, `?events=0&editor=custom${search}`);
      await tab.evaluate((r) => window.store.transact((d) => d.add(r)), a);
      await frames(tab);
      const tx = await tab.evaluate(() => window.txLog.length);
      await tab.focus(key('a', a.start));
      await tab.keyboard.press('F2');
      const opened = await tab.evaluate(() => {
        const d = document.querySelector('.fs-sched-editor[open]');
        if (!d) return null;
        return {
          modal: d.matches(':modal'),
          name: document.getElementById(d.getAttribute('aria-labelledby')).textContent,
          fields: [...d.querySelectorAll('input, textarea')].map((e) => `${e.tagName.toLowerCase()} ${e.name}=${e.value}`),
          focus: document.activeElement.tagName.toLowerCase(),
        };
      });
      const made = await tab.evaluate(() => document.activeElement.dataset);
      assert.deepEqual({ ...made }, fw !== 'vanilla' && !search ? { editor: fw, parent: 'parent' } : {}, `${fw}${search}: the editor component reads the value provided above`);
      await tab.fill('.fs-sched-editor textarea', 'Planning, custom');
      await tab.click('.fs-sched-editor button:text-is("Save")');
      await frames(tab);
      await tab.keyboard.press('F2');
      await tab.keyboard.press('Escape');
      const a2 = await tab.evaluate(() => window.store.get('a'));
      const transactions = (await tab.evaluate(() => window.txLog.length)) - tx;
      await tab.keyboard.press('F2');
      await tab.evaluate(() => window.demo.unmount());
      runs[fw + search] = { opened, a: a2, transactions, destroyed: await tab.evaluate(() => window.editorLog.destroyed) };
      assert.deepEqual(tab.errors, [], fw + search);
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, { opened: { modal: true, name: 'Edit Planning', fields: ['textarea title=Planning'], focus: 'textarea' }, a: { ...a, title: 'Planning, custom' }, transactions: 1, destroyed: 3 });
    for (const [run, shot] of Object.entries(runs)) assert.deepEqual(shot, runs.vanilla, run);
  });

  test('svelte: an event editor opened and closed in one task runs its onDestroy once', async () => {
    const tab = await open('scheduler', 'svelte', '?events=0&editor=custom');
    const a = { id: 'a', title: 'Planning', start: at(0, 9), end: at(0, 10) };
    await tab.evaluate((r) => window.store.transact((d) => d.add(r)), a);
    await frames(tab);
    const drawn = await tab.evaluate((selector) => {
      document.querySelector(selector).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const dialog = document.querySelector('.fs-sched-editor[open]');
      const editors = dialog.querySelectorAll('textarea[data-editor="svelte"]').length;
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return editors;
    }, key('a', a.start));
    await frames(tab);
    assert.deepEqual({ drawn, destroyed: await tab.evaluate(() => window.editorLog.destroyed) }, { drawn: 1, destroyed: 1 }, 'one mount, one onDestroy');
    assert.ok((await tab.$('.fs-sched-editor[open]')) === null);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test('the vanilla page draws the same app content in every event of the week, month, and agenda views, and releases each content view once', async () => {
    const runs = {};
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?content=app');
      const run = {};
      for (const view of ['week', 'month', 'agenda']) {
        await tab.evaluate((view) => window.demo.show(view, window.scheduler.getDate()), view);
        await frames(tab);
        run[view] = await eventContents(tab);
      }
      await tab.evaluate(() => (document.querySelector('.fs-sched [role=list]').scrollTop = 2000));
      await frames(tab);
      run.agendaScrolled = await eventContents(tab);
      await tab.evaluate(() => window.demo.show('week', window.scheduler.getDate()));
      await frames(tab);
      await tab.evaluate(() => window.demo.unmount());
      await frames(tab);
      const log = await tab.evaluate(() => window.contentLog);
      assert.ok(log.mounted > 50, `${fw}: ${log.mounted} content views`);
      assert.equal(log.unmounted, log.mounted, `${fw}: unmount released every content view`);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    const v = runs.vanilla;
    assert.ok(v.week.some((e) => e.surface === 'time') && v.week.some((e) => e.surface === 'days'), 'the week draws timed and all-day events');
    assert.ok(v.month.length > 20 && v.agenda.length > 5, `${v.month.length} month events, ${v.agenda.length} agenda rows`);
    assert.notDeepEqual(v.agendaScrolled, v.agenda, 'scrolling recycled the agenda rows');
    for (const [step, events] of Object.entries(v)) for (const e of events) assert.deepEqual(e.content, [`parent:${e.title}`], `${step} ${e.key}`);
  });

  test('the vanilla page reports the view and date the user picks, and not the ones its props set, keeping one scheduler', async () => {
    const runs = {};
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0');
      await watchRoots(tab, '.fs-sched');
      await tab.click('.fs-sched-bar [data-view=month]');
      await tab.click('.fs-sched-bar [aria-label="Next month"]');
      await tab.click('.fs-sched-bar button:text-is("Today")');
      await frames(tab);
      const picked = await tab.evaluate(() => ({ view: window.scheduler.getView(), date: window.scheduler.getDate() }));
      await tab.evaluate((date) => window.demo.show('day', date), at(3));
      await frames(tab);
      runs[fw] = { picked, log: await tab.evaluate(() => window.navLog), shown: await tab.evaluate(() => ({ view: window.scheduler.getView(), date: window.scheduler.getDate() })) };
      assert.deepEqual(await sameRoot(tab, '.fs-sched'), { same: true, added: 0 }, `${fw}: navigation kept the scheduler`);
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const now = at(0, 10.5);
    assert.deepEqual(runs.vanilla, {
      picked: { view: 'month', date: now },
      log: ['view month', `date ${stepDate('month', ANCHOR, 1)}`, `date ${now}`],
      shown: { view: 'day', date: at(3) },
    });
  });

  for (const fw of FRAMEWORKS) {
    test(`${fw}: unmount destroys the scheduler`, async () => {
      const tab = await open('scheduler', fw, '?events=0');
      await tab.evaluate(() => (window.detached = document.querySelector('.fs-sched')));
      await tab.evaluate(() => window.demo.unmount());
      await frames(tab);
      assert.equal(await tab.$('.fs-sched').then((h) => h === null), true);
      await tab.evaluate((ev) => window.store.transact((d) => d.add(ev)), { id: 'late', title: 'Late', start: at(0, 9), end: at(0, 10) });
      await frames(tab);
      assert.equal(await tab.evaluate(() => window.detached.querySelector('[data-key^="late@"]')), null, 'a destroyed scheduler no longer redraws on a store write');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  test('the vanilla page leaves hiddenWeekdays out of the week and month views, cuts events to shown days, and steps pointer and keys past them', async () => {
    const runs = {};
    const fs = { id: 'fs', title: 'Offsite', start: at(4), end: at(7), allDay: true };
    const sat = { id: 'sat', title: 'Saturday', start: at(5, 9), end: at(5, 10) };
    const f = { id: 'f', title: 'Friday', start: at(4, 9), end: at(4, 10) };
    const t = { id: 't', title: 'Tuesday', start: at(1, 9), end: at(1, 10) };
    const shownDays = () => [...document.querySelectorAll('.fs-sched-dayhead')].filter((h) => h.checkVisibility()).map((h) => h.getAttribute('aria-label'));
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&hide=3,6,0');
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [fs, sat, f, t]);
      await frames(tab);
      const run = {};
      run.weekDays = await tab.evaluate(shownDays);
      run.weekColumns = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-col')].filter((c) => c.checkVisibility()).map((c) => c.dataset.day));
      run.offsite = await tab.evaluate((s) => {
        const e = document.querySelector(s).getBoundingClientRect();
        const fri = document.querySelectorAll('.fs-sched-col')[4].getBoundingClientRect();
        return { startsOnFriday: Math.abs(e.left - fri.left) <= 2, fitsFriday: e.width <= fri.width };
      }, key('fs', fs.start));
      run.saturdayDrawn = await tab.evaluate(() => document.querySelectorAll('[data-key^="sat@"]').length);
      const grab = await grabPoint(tab, key('t', t.start));
      const to = await timePoint(tab, 3, 11);
      await drag(tab, grab, { x: to.x, y: to.y + (grab.y - (await timePoint(tab, 1, 9)).y) });
      run.dragged = await tab.evaluate(() => window.store.get('t'));
      await tab.focus('.fs-sched-slot');
      run.slotDays = [];
      for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']) {
        await tab.keyboard.press(k);
        run.slotDays.push(await tab.evaluate(() => document.activeElement.closest('.fs-sched-col')?.dataset.day));
      }
      await tab.evaluate((date) => window.demo.show('month', date), at(0));
      await frames(tab);
      run.monthDays = await tab.evaluate(shownDays);
      run.monthCells = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-week')].map((w) => [...w.querySelectorAll('.fs-sched-cell')].filter((c) => c.checkVisibility()).length));
      await tab.focus('.fs-sched-cell[tabindex="0"]');
      const cellAt = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-cell')].indexOf(document.activeElement));
      run.monthCellsVisited = [await cellAt()];
      for (const k of ['End', 'ArrowRight', 'Home', 'ArrowLeft']) {
        await tab.keyboard.press(k);
        run.monthCellsVisited.push(await cellAt());
      }
      await tab.focus(key('f', f.start));
      for (const k of ['Enter', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
      run.moved = await tab.evaluate(() => window.store.get('f'));
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      weekDays: ['Monday, March 16, 2026', 'Tuesday, March 17, 2026', 'Thursday, March 19, 2026', 'Friday, March 20, 2026'],
      weekColumns: ['0', '1', '3', '4'],
      offsite: { startsOnFriday: true, fitsFriday: true },
      saturdayDrawn: 0,
      dragged: { ...t, start: at(3, 11), end: at(3, 12) },
      slotDays: ['1', '3', '4', '4', '4', '3'],
      monthDays: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
      monthCells: [4, 4, 4, 4, 4, 4],
      monthCellsVisited: [24, 25, 28, 28, 25],
      moved: { ...f, start: at(7, 9), end: at(7, 10) },
    });
  });

  test('the vanilla page shows the period view from the period function, end day excluded, moves by whole periods, and keeps hidden weekdays and groups out', async () => {
    const runs = {};
    const mon = { id: 'mon', title: 'Kickoff', start: at(0, 9), end: at(0, 10) };
    const wed = { id: 'wed', title: 'Hidden day', start: at(2, 9), end: at(2, 10) };
    const trip = { id: 'trip', title: 'Flight', start: at(1, 9), end: at(1, 10), group: 'trips' };
    const fri = { id: 'fri', title: 'Review', start: at(4, 9), end: at(4, 10) };
    const state = () => ({
      title: document.querySelector('.fs-sched h2').textContent,
      days: [...document.querySelectorAll('.fs-sched-dayhead')].filter((h) => h.checkVisibility()).map((h) => h.getAttribute('aria-label')),
      drawn: [...new Set([...document.querySelectorAll('.fs-sched-ev[data-key]')].map((b) => b.dataset.key.split('@')[0]))].sort(),
    });
    const press = (label) => [...document.querySelectorAll('.fs-sched button')].find((b) => b.getAttribute('aria-label') === label || b.textContent === label).click();
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&period=4&hide=3&groups');
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [mon, wed, trip, fri]);
      await tab.evaluate(press, 'Period');
      await frames(tab);
      const run = { shown: [await tab.evaluate(state)] };
      run.pressed = await tab.evaluate(() => document.querySelector('.fs-sched button[data-view="period"]').getAttribute('aria-pressed'));
      for (const label of ['Next period', 'Previous period', 'Previous period']) {
        await tab.evaluate(press, label);
        await frames(tab);
        run.shown.push(await tab.evaluate(state));
      }
      run.nav = await tab.evaluate(() => window.navLog.filter((l) => !l.startsWith('hidden')));
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      shown: [
        { title: 'Mar 16 – 19, 2026', days: ['Monday, March 16, 2026', 'Tuesday, March 17, 2026', 'Thursday, March 19, 2026'], drawn: ['mon'] },
        { title: 'Mar 20 – 23, 2026', days: ['Friday, March 20, 2026', 'Saturday, March 21, 2026', 'Sunday, March 22, 2026', 'Monday, March 23, 2026'], drawn: ['fri'] },
        { title: 'Mar 16 – 19, 2026', days: ['Monday, March 16, 2026', 'Tuesday, March 17, 2026', 'Thursday, March 19, 2026'], drawn: ['mon'] },
        { title: 'Mar 12 – 15, 2026', days: ['Thursday, March 12, 2026', 'Friday, March 13, 2026', 'Saturday, March 14, 2026', 'Sunday, March 15, 2026'], drawn: [] },
      ],
      pressed: 'true',
      nav: ['view period', `date ${at(4)}`, `date ${at(0)}`, `date ${at(-4)}`],
    });
  });

  test('the vanilla page shows the year view with days a shown event overlaps marked, and a day picked by keyboard lists its events', async () => {
    const runs = {};
    const across = { id: 'across', title: 'Workshop', start: at(-10, 10), end: at(-7, 10) };
    const toMidnight = { id: 'late', title: 'Late call', start: at(1, 22), end: at(2) };
    const trip = { id: 'trip', title: 'Flight', start: at(3, 9), end: at(3, 10), group: 'trips' };
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&hide=6,0&groups');
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [across, toMidnight, trip]);
      await tab.evaluate(() => [...document.querySelectorAll('.fs-sched button')].find((b) => b.textContent === 'Year').click());
      await frames(tab);
      const run = await tab.evaluate(() => ({
        title: document.querySelector('.fs-sched h2').textContent,
        months: document.querySelectorAll('.fs-sched-ymonth[role=grid]').length,
        marked: [...document.querySelectorAll('.fs-sched-ycell[data-count]')].filter((c) => c.checkVisibility()).map((c) => c.getAttribute('aria-label')),
        weekendCells: [...document.querySelectorAll('.fs-sched-ycell[data-day]')].filter((c) => c.checkVisibility() && [0, 6].includes(new Date(Number(c.dataset.day)).getUTCDay())).length,
        stop: document.querySelector('.fs-sched-ycell[tabindex="0"]').getAttribute('aria-label'),
      }));
      await tab.evaluate(() => document.querySelector('.fs-sched-ycell[tabindex="0"]').focus());
      for (const k of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
      await frames(tab);
      run.list = await tab.evaluate(() => {
        const pop = document.querySelector('.fs-sched [popover]:popover-open');
        return pop && { heading: pop.querySelector('h3').textContent, items: [...pop.querySelectorAll('li button')].map((b) => b.querySelector('.fs-sched-sr').textContent.split(',')[0]) };
      });
      run.axe = await axe(tab);
      run.yearEdge = [];
      for (const [day, k] of [[Date.UTC(2026, 0, 15), 'PageUp'], [Date.UTC(2026, 11, 15), 'PageDown']]) {
        await tab.evaluate((d) => document.querySelector(`.fs-sched-ycell[data-day="${d}"]`).focus(), day);
        await tab.keyboard.press(k);
        run.yearEdge.push(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')));
      }
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      title: '2026',
      months: 12,
      marked: ['Friday, March 6, 1 event', 'Monday, March 9, 1 event', 'Tuesday, March 17, 1 event'],
      weekendCells: 0,
      stop: 'Monday, March 16, 0 events',
      list: { heading: 'Monday, March 9, 2026', items: ['Workshop'] },
      axe: [],
      yearEdge: ['Thursday, January 15, 0 events', 'Tuesday, December 15, 0 events'],
    });
  });

  test('the vanilla page writes times in the hourCycle and lays out the month and year views on the persian months Intl reads', async () => {
    const runs = {};
    const ev = { id: 'pm', title: 'Review', start: at(0, 13), end: at(0, 14) };
    for (const fw of FRAMEWORKS) {
      const run = {};
      for (const hc of ['h12', 'h23']) {
        const tab = await open('scheduler', fw, `?events=0&hourCycle=${hc}&calendarSystem=persian`);
        await tab.evaluate((r) => window.store.transact((d) => d.add(r)), ev);
        await frames(tab);
        run[hc] = await tab.evaluate(([hc, start]) => {
          const f = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hourCycle: hc, timeZone: 'UTC' });
          const hours = [...document.querySelectorAll('.fs-sched-hour')].map((h, i) => [h.textContent, f.format(i * 3_600_000)]);
          const want = `Review ${f.format(start)}`;
          return { hours, event: [document.querySelector('.fs-sched-ev[data-key^="pm@"]').textContent.slice(0, want.length), want] };
        }, [hc, ev.start]);
        assert.ok(run[hc].hours.length >= 24, `${fw} ${hc} hour labels`);
        for (const [shown, want] of [...run[hc].hours, run[hc].event]) assert.equal(shown, want, `${fw} ${hc}`);
        if (hc === 'h23') {
          await tab.evaluate((d) => window.demo.show('month', d), at(0));
          await frames(tab);
          run.month = await tab.evaluate(() => {
            const parts = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
            const part = (t) => Object.fromEntries(parts.formatToParts(t).map((p) => [p.type, p.value]));
            const { from } = window.scheduler.getRange();
            const month = part(window.scheduler.getDate()).month;
            const cells = [...document.querySelectorAll('.fs-sched-cell')].map((c, i) => {
              const p = part(from + i * 86_400_000);
              return [c.querySelector('.fs-sched-num [aria-hidden]').textContent, c.hasAttribute('data-out'), p.day, p.month !== month];
            });
            return { title: document.querySelector('.fs-sched h2').textContent, want: new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', month: 'long', year: 'numeric' }).format(window.scheduler.getDate()), cells };
          });
          await tab.evaluate((d) => window.demo.show('year', d), at(0));
          await frames(tab);
          run.year = await tab.evaluate(() => {
            const parts = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
            const part = (t) => Object.fromEntries(parts.formatToParts(t).map((p) => [p.type, p.value]));
            const name = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', month: 'long' });
            const months = [...document.querySelectorAll('.fs-sched-ymonthbox')].map((box) => {
              const days = [...box.querySelectorAll('.fs-sched-ycell[data-day]')].map((c) => [c.textContent, part(Number(c.dataset.day)).day, part(Number(c.dataset.day)).month]);
              const first = Number(box.querySelector('[data-day]').dataset.day);
              const last = Number([...box.querySelectorAll('[data-day]')].at(-1).dataset.day);
              return { head: [box.querySelector('h3').textContent, name.format(first)], days, before: part(first - 86_400_000).month, after: part(last + 86_400_000).day };
            });
            const year = new Intl.DateTimeFormat('en-US', { calendar: 'persian', timeZone: 'UTC', year: 'numeric' }).format(window.scheduler.getRange().from);
            return { title: document.querySelector('.fs-sched h2').textContent, want: year, months };
          });
        }
        assert.deepEqual(tab.errors, [], `${fw} ${hc}`);
        await tab.close();
      }
      assert.equal(run.month.title, run.month.want, `${fw} month title`);
      assert.ok(run.month.cells.some(([, out]) => !out) && run.month.cells.length % 7 === 0, `${fw} month cells`);
      for (const [shown, out, day, other] of run.month.cells) assert.deepEqual([shown, out], [day, other], `${fw} month cell ${day}`);
      assert.equal(run.year.title, run.year.want, `${fw} year title`);
      assert.equal(run.year.months.length, 12, `${fw} persian months`);
      run.year.months.forEach((m, i) => {
        assert.equal(m.head[0], m.head[1], `${fw} month ${i + 1} head`);
        assert.deepEqual([m.days[0][1], m.days[0][2], m.after], ['1', String(i + 1), '1'], `${fw} month ${i + 1} starts on day 1 and ends before the next day 1`);
        assert.equal(m.before, String(i === 0 ? 12 : i), `${fw} month ${i + 1} follows the month before`);
        for (const [shown, day, month] of m.days) assert.deepEqual([shown, month], [day, String(i + 1)], `${fw} month ${i + 1} day ${day}`);
      });
      runs[fw] = run;
    }
  });

  test('the vanilla page writes the same Gregorian YYYY-MM-DD dates for a keyboard move in the month view, whatever the locale, hourCycle, and calendarSystem', async () => {
    const runs = {};
    for (const fw of FRAMEWORKS) {
      for (const search of ['?format=jira&view=month', '?format=jira&view=month&locale=de-DE&hourCycle=h23&calendarSystem=persian']) {
        const tab = await open('scheduler', fw, search);
        await markRecords(tab);
        await tab.focus(key('40002', Date.UTC(2026, 10, 16)));
        for (const k of ['Enter', 'ArrowRight', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
        await frames(tab);
        (runs[fw] ??= []).push(await changed(tab));
        assert.deepEqual(tab.errors, [], `${fw} ${search}`);
        await tab.close();
      }
    }
    const [plain, persian] = runs.vanilla;
    assert.deepEqual(plain.map((r) => [r.key, r.fields.customfield_10300, r.fields.duedate]), [['ORB-2', '2026-11-18', '2026-11-29']]);
    assert.deepEqual(persian, plain, 'the options change no written value');
  });

  test('the vanilla page lists the week agenda by weekday, moves an event by the days from the box it was grabbed in, moves by keys, opens the editor before a new event is written, and steps E and Shift+E by day before place in the box', async () => {
    const runs = {};
    const standup = { id: 'team', title: 'Standup', start: at(0, 9), end: at(0, 9.5), group: 'team' };
    const offsite = { id: 'multi', title: 'Offsite', start: at(1, 10), end: at(2, 10) };
    const review = { id: 'wed', title: 'Review', start: at(2, 12), end: at(2, 20) };
    const sat = { id: 'sat', title: 'Saturday', start: at(5, 9), end: at(5, 10) };
    const trip = { id: 'trip', title: 'Flight', start: at(3, 9), end: at(3, 10), group: 'trips' };
    const boxes = () =>
      [...document.querySelectorAll('.fs-sched-wa .fs-sched-cell')]
        .filter((c) => c.checkVisibility())
        .map((c) => [c.querySelector('.fs-sched-num .fs-sched-sr').textContent, ...[...c.querySelectorAll('.fs-sched-ev')].map((b) => b.firstChild.textContent)].join(': '));
    const boxPoint = (tab, i) =>
      tab.evaluate((i) => {
        const r = document.querySelectorAll('.fs-sched-wa .fs-sched-cell')[i].getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, i);
    const focused = (tab) => tab.evaluate(() => document.activeElement.dataset.nav === 'slot' ? `box ${document.activeElement.querySelector('.fs-sched-sr').textContent}` : document.activeElement.firstChild.textContent);
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&hide=6,0&groups');
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [standup, offsite, review, sat, trip]);
      await tab.evaluate(() => [...document.querySelectorAll('.fs-sched button')].find((b) => b.textContent === 'Week agenda').click());
      await frames(tab);
      const run = { title: await tab.textContent('.fs-sched h2'), boxes: await tab.evaluate(boxes), axe: await axe(tab) };
      const tx = await tab.evaluate(() => window.txLog.length);
      await drag(tab, await grabPoint(tab, `[data-nav="multi@${offsite.start}/d2"]`), await boxPoint(tab, 4));
      run.dragged = await tab.evaluate(() => window.store.get('multi'));
      await drag(tab, await grabPoint(tab, key('team', standup.start)), await boxPoint(tab, 1));
      run.readOnly = [await tab.evaluate(() => window.store.get('team')), await tab.textContent('.fs-sched [role=status]')];
      await tab.focus(key('wed', review.start));
      for (const k of ['Enter', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
      run.moved = await tab.evaluate(() => window.store.get('wed'));
      run.walk = [await focused(tab)];
      for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'Escape', 'Home', 'End', 'ArrowRight']) {
        await tab.keyboard.press(k);
        run.walk.push(await focused(tab));
      }
      run.writes = (await tab.evaluate(() => window.txLog.length)) - tx;
      await tab.keyboard.press('ArrowLeft');
      await tab.keyboard.press('Enter');
      run.editor = await tab.evaluate(() => document.querySelector('.fs-sched-editor[open] h2')?.textContent ?? null);
      run.ids = await tab.evaluate(() => window.store.ids().length);
      await tab.keyboard.press('Escape');
      run.cancelled = [await tab.evaluate(() => window.txLog.length) - tx, await tab.evaluate(() => window.store.ids().length), await focused(tab)];
      await tab.dblclick('.fs-sched-wa .fs-sched-cell:nth-child(4) .fs-sched-num');
      await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-editor[open] button')].find((b) => b.textContent === 'Save').click());
      await frames(tab);
      run.created = [await tab.evaluate(() => window.txLog.length) - tx, await tab.evaluate(() => window.store.get(window.store.ids().at(-1))), await tab.textContent('.fs-sched [role=status]'), await focused(tab)];
      run.after = await tab.evaluate(boxes);
      const long = Array.from({ length: 30 }, (_, i) => ({ id: `a${i}`, title: `A${String(i).padStart(2, '0')}`, start: at(0, 10 + i / 4), end: at(0, 10.25 + i / 4) }));
      const tue = [{ id: 'b0', title: 'B00', start: at(1, 9), end: at(1, 10) }, { id: 'b1', title: 'B01', start: at(1, 11), end: at(1, 12) }];
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [...long, ...tue]);
      await frames(tab);
      run.byE = [];
      for (const k of ['e', 'Shift+E']) {
        await tab.focus('.fs-sched-wa .fs-sched-cell:nth-child(2)');
        await tab.keyboard.press(k);
        run.byE.push(await focused(tab));
      }
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      title: 'Mar 16 – 22, 2026',
      boxes: ['Monday, March 16: 9:00 AM Standup', 'Tuesday, March 17: 10:00 AM Offsite', 'Wednesday, March 18: Until 10:00 AM Offsite: 12:00 PM Review', 'Thursday, March 19', 'Friday, March 20'],
      axe: [],
      dragged: { ...offsite, start: at(3, 10), end: at(4, 10) },
      readOnly: [standup, 'Standup is read only'],
      moved: { ...review, start: at(3, 12), end: at(3, 20) },
      walk: ['12:00 PM Review', '10:00 AM Offsite', '9:00 AM Standup', '9:00 AM Standup', 'box Monday, March 16', 'box Monday, March 16', 'box Friday, March 20', 'box Friday, March 20'],
      writes: 2,
      editor: 'Edit New event',
      ids: 5,
      cancelled: [2, 5, 'box Thursday, March 19'],
      created: [3, { id: 'new1', title: 'New event', start: at(3), end: at(4), allDay: true }, 'Created event, Thursday, March 19, all day', 'New event'],
      after: ['Monday, March 16: 9:00 AM Standup', 'Tuesday, March 17', 'Wednesday, March 18', 'Thursday, March 19: New event: 10:00 AM Offsite: 12:00 PM Review', 'Friday, March 20: Until 10:00 AM Offsite'],
      byE: ['9:00 AM B00', '5:15 PM A29'],
    });
  });

  test('the vanilla page draws the day timeline with a part of each event per shown day, moves and resizes across days by pointer and keys, steps E by day then place, and opens the editor before a keyboard event is written', async () => {
    const runs = {};
    const standup = { id: 'team', title: 'Standup', start: at(0, 9), end: at(0, 9.5), group: 'team' };
    const night = { id: 'night', title: 'Night', start: at(0, 22), end: at(1, 2) };
    const offsite = { id: 'multi', title: 'Offsite', start: at(1, 10), end: at(3, 11) };
    const review = { id: 'wed', title: 'Review', start: at(2, 12), end: at(2, 14) };
    const sat = { id: 'sat', title: 'Saturday', start: at(5, 9), end: at(5, 10) };
    const trip = { id: 'trip', title: 'Flight', start: at(3, 9), end: at(3, 10), group: 'trips' };
    /** Each shown day row: its header, then each drawn part as `text from-to hours, handles, continues`. */
    const parts = () => {
      const hour = document.querySelector('.fs-sched-tick').getBoundingClientRect().width;
      return [...document.querySelectorAll('.fs-sched-lrow')]
        .filter((r) => !r.hidden)
        .map((r) => [
          r.querySelector('.fs-sched-rname').textContent,
          ...[...r.querySelectorAll('.fs-sched-ev')].map((b) => {
            const left = r.querySelector('.fs-sched-lane').getBoundingClientRect().left;
            const box = b.getBoundingClientRect();
            const from = (box.left - left) / hour;
            const to = (box.right - left) / hour;
            const marks = [b.querySelectorAll('.fs-sched-rs').length, 'before' in b.dataset ? '<' : '', 'after' in b.dataset ? '>' : ''].join('');
            return `${b.firstChild.textContent} ${from.toFixed(2)}-${to.toFixed(2)} ${marks}`;
          }),
        ].join(': '));
    };
    const rowPoint = (tab, row, hour) =>
      tab.evaluate(([row, hour]) => {
        const lane = document.querySelectorAll('.fs-sched-lrow:not([hidden]) .fs-sched-lane')[row];
        const r = lane.getBoundingClientRect();
        return { x: r.left + (hour * r.width) / 24, y: r.top + 8 };
      }, [row, hour]);
    const edgePoint = (tab, selector) =>
      tab.evaluate((s) => {
        const r = document.querySelector(`${s} .fs-sched-rs[data-edge=end]`).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, selector);
    const focused = (tab) => tab.evaluate(() => document.activeElement.querySelector('.fs-sched-sr')?.textContent ?? document.activeElement.getAttribute('aria-label'));
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&hide=6,0&groups');
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [standup, night, offsite, review, sat, trip]);
      await tab.evaluate(() => [...document.querySelectorAll('.fs-sched button')].find((b) => b.textContent === 'Day timeline').click());
      await frames(tab);
      const run = {
        title: await tab.textContent('.fs-sched h2'),
        parts: await tab.evaluate(parts),
        names: await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-ev[data-key^="multi@"] .fs-sched-sr')].map((s) => s.textContent)),
        axe: await axe(tab),
      };
      const tx = await tab.evaluate(() => window.txLog.length);
      const grabbed = await rowPoint(tab, 2, 6);
      const dropped = await rowPoint(tab, 3, 7);
      await drag(tab, grabbed, dropped);
      run.dragged = await tab.evaluate(() => window.store.get('multi'));
      await drag(tab, await edgePoint(tab, key('wed', review.start)), await rowPoint(tab, 3, 15));
      run.resized = await tab.evaluate(() => window.store.get('wed'));
      await drag(tab, await grabPoint(tab, key('team', standup.start)), await rowPoint(tab, 1, 9.25));
      run.readOnly = [await tab.evaluate(() => window.store.get('team')), await tab.textContent('.fs-sched [role=status]')];
      await tab.focus(key('night', night.start));
      for (const k of ['Enter', 'ArrowDown', 'ArrowRight', 'Shift+ArrowRight', 'Enter']) await tab.keyboard.press(k);
      run.moved = await tab.evaluate(() => window.store.get('night'));
      run.writes = (await tab.evaluate(() => window.txLog.length)) - tx;
      run.walk = [await focused(tab)];
      for (const k of ['Escape', 'ArrowUp', 'ArrowRight', 'e', 'Escape', 'Shift+E', 'Escape', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'e']) {
        await tab.keyboard.press(k);
        run.walk.push(await focused(tab));
      }
      await tab.keyboard.press('Escape');
      await tab.keyboard.press('Enter');
      run.editor = await tab.evaluate(() => document.querySelector('.fs-sched-editor[open] h2')?.textContent ?? null);
      run.unwritten = [(await tab.evaluate(() => window.txLog.length)) - tx, await tab.evaluate(() => window.store.ids().length)];
      await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-editor[open] button')].find((b) => b.textContent === 'Save').click());
      await frames(tab);
      run.created = [(await tab.evaluate(() => window.txLog.length)) - tx, await tab.evaluate(() => window.store.get(window.store.ids().at(-1))), await tab.textContent('.fs-sched [role=status]')];
      run.after = await tab.evaluate(parts);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    const multi = (part, continues) => `Offsite, Tuesday, March 17, 10:00 AM to Thursday, March 19, 11:00 AM, ${part} part, continues ${continues}`;
    assert.deepEqual(runs.vanilla, {
      title: 'Mar 16 – 22, 2026',
      parts: [
        'Mon, Mar 16: 9:00 AM Standup 9.00-9.50 2: 10:00 PM Night 22.00-24.00 1>',
        'Tue, Mar 17: Night 0.00-2.00 1<: 10:00 AM Offsite 10.00-24.00 1>',
        'Wed, Mar 18: Offsite 0.00-24.00 0<>: 12:00 PM Review 12.00-14.00 2',
        'Thu, Mar 19: Offsite 0.00-11.00 1<',
        'Fri, Mar 20',
      ],
      names: [multi('Tuesday, March 17', 'to the next day'), multi('Wednesday, March 18', 'from the previous day and to the next day'), multi('Thursday, March 19', 'from the previous day')],
      axe: [],
      dragged: { ...offsite, start: at(2, 11), end: at(4, 12) },
      resized: { ...review, end: at(3, 15) },
      readOnly: [standup, 'Standup is read only'],
      moved: { ...night, start: at(1, 22.25), end: at(2, 2.5) },
      writes: 3,
      walk: [
        'Night, Tuesday, March 17, 10:15 PM to Wednesday, March 18, 2:30 AM, Tuesday, March 17 part, continues to the next day',
        'Time slot, Tuesday, March 17, 10:15 PM to 10:30 PM',
        'Time slot, Monday, March 16, 10:15 PM to 10:30 PM',
        'Time slot, Monday, March 16, 10:30 PM to 10:45 PM',
        'Night, Tuesday, March 17, 10:15 PM to Wednesday, March 18, 2:30 AM, Tuesday, March 17 part, continues to the next day',
        'Time slot, Tuesday, March 17, 10:15 PM to 10:30 PM',
        'Standup, Monday, March 16, 9:00 AM to 9:30 AM, selected',
        'Time slot, Monday, March 16, 9:00 AM to 9:15 AM',
        'Time slot, Tuesday, March 17, 9:00 AM to 9:15 AM',
        'Time slot, Wednesday, March 18, 9:00 AM to 9:15 AM',
        'Time slot, Thursday, March 19, 9:00 AM to 9:15 AM',
        'Offsite, Wednesday, March 18, 11:00 AM to Friday, March 20, 12:00 PM, Friday, March 20 part, continues from the previous day',
      ],
      editor: 'Edit New event',
      unwritten: [3, 6],
      created: [4, { id: 'new0', title: 'New event', start: at(4), end: at(4, 0.25) }, 'Created event, Friday, March 20, 12:00 AM to 12:15 AM'],
      after: [
        'Mon, Mar 16: 9:00 AM Standup 9.00-9.50 2',
        'Tue, Mar 17: 10:15 PM Night 22.25-24.00 1>',
        'Wed, Mar 18: Night 0.00-2.50 1<: 11:00 AM Offsite 11.00-24.00 1>: 12:00 PM Review 12.00-24.00 1>',
        'Thu, Mar 19: Offsite 0.00-24.00 0<>: Review 0.00-15.00 1<',
        'Fri, Mar 20: Offsite 0.00-12.00 1<: 12:00 AM New event 0.00-0.26 2',
      ],
    });
  });

  test('the vanilla page lists the month as grid rows by start, sorts by a header from the keyboard, and saves a cell edit in the notation it read; a new start keeps the length', async () => {
    const runs = {};
    const rows = () => [...document.querySelectorAll('.fs-sched [role=row]')].slice(1).map((r) => [...r.querySelectorAll('[role=gridcell]')].map((c) => c.textContent).join(' | ')).filter((t) => t.replace(/[ |]/g, ''));
    const sorts = () => [...document.querySelectorAll('.fs-sched [role=columnheader]')].map((h) => `${h.querySelector('.fs-grid-label').textContent}:${h.getAttribute('aria-sort') ?? '-'}`);
    const cellOf = (tab, title, col) => tab.locator('.fs-sched [role=row]').filter({ has: tab.getByRole('gridcell', { name: title, exact: true }) }).getByRole('gridcell').nth(col);
    const saved = (keys) => keys.map((k) => window.store.get(window.store.ids().find((id) => window.store.get(id).key === k)).fields).map((f) => [f.customfield_10300, f.duedate]);
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?format=jira&grid');
      await tab.evaluate(() => [...document.querySelectorAll('.fs-sched button')].find((b) => b.textContent === 'Grid').click());
      await frames(tab);
      const run = await tab.evaluate(() => ({ title: document.querySelector('.fs-sched h2').textContent, buttons: [...document.querySelectorAll('.fs-sched-bar [data-view]')].map((b) => b.textContent), grid: document.querySelector('.fs-sched [role=grid]').getAttribute('aria-label') }));
      run.rows = await tab.evaluate(rows);
      const tx = await tab.evaluate(() => window.txLog.length);
      await cellOf(tab, 'Book vehicle rentals', 2).click();
      await tab.keyboard.press('F2');
      await typeSections(tab, sections('11302026'), 'ArrowRight');
      await tab.keyboard.press('Enter');
      await cellOf(tab, 'Route plan per site', 1).click();
      await tab.keyboard.press('F2');
      await typeSections(tab, sections('11012026'), 'ArrowRight');
      await tab.keyboard.press('Enter');
      await frames(tab);
      run.saved = await tab.evaluate(saved, ['ORB-2', 'ORB-8']);
      run.writes = (await tab.evaluate(() => window.txLog.length)) - tx;
      run.resorted = await tab.evaluate(rows);
      for (const k of ['Control+Home', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
      run.ascending = { headers: await tab.evaluate(sorts), rows: await tab.evaluate(rows) };
      await tab.keyboard.press('Enter');
      run.descending = { headers: await tab.evaluate(sorts), rows: await tab.evaluate(rows) };
      run.axe = await axe(tab);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      title: 'November 2026',
      buttons: ['Day', 'Week', 'Month', 'Year', 'Week agenda', 'Day timeline', 'Agenda', 'Grid'],
      grid: 'November 2026',
      rows: ['Field season logistics | 10/19/2026 | 12/18/2026 | ORB-1', 'Photo upload fails on slow links |  | 11/13/2026 | ORB-7', 'Book vehicle rentals | 11/16/2026 | 11/27/2026 | ORB-2', 'Route plan per site | 11/30/2026 | 12/04/2026 | ORB-8'],
      saved: [['2026-11-16', '2026-11-30'], ['2026-11-01', '2026-11-05']],
      writes: 2,
      resorted: ['Field season logistics | 10/19/2026 | 12/18/2026 | ORB-1', 'Route plan per site | 11/01/2026 | 11/05/2026 | ORB-8', 'Photo upload fails on slow links |  | 11/13/2026 | ORB-7', 'Book vehicle rentals | 11/16/2026 | 11/30/2026 | ORB-2'],
      ascending: {
        headers: ['Title:-', 'Start:ascending', 'End:-', 'Key:-'],
        rows: ['Field season logistics | 10/19/2026 | 12/18/2026 | ORB-1', 'Route plan per site | 11/01/2026 | 11/05/2026 | ORB-8', 'Book vehicle rentals | 11/16/2026 | 11/30/2026 | ORB-2', 'Photo upload fails on slow links |  | 11/13/2026 | ORB-7'],
      },
      descending: {
        headers: ['Title:-', 'Start:descending', 'End:-', 'Key:-'],
        rows: ['Book vehicle rentals | 11/16/2026 | 11/30/2026 | ORB-2', 'Route plan per site | 11/01/2026 | 11/05/2026 | ORB-8', 'Field season logistics | 10/19/2026 | 12/18/2026 | ORB-1', 'Photo upload fails on slow links |  | 11/13/2026 | ORB-7'],
      },
      axe: [],
    });
  });

  test('the vanilla page shows only the views listed, in their order; Tab passes only those buttons; an option view left out has no button', async () => {
    const runs = {};
    const focused = () => {
      const a = document.activeElement;
      return a.closest('.fs-sched-bar [role=group]') ? a.dataset.view : 'outside';
    };
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&grid&period=4&views=agenda,day,grid,month&view=day');
      const run = { buttons: await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-bar [data-view]')].map((b) => b.dataset.view)) };
      await tab.focus('.fs-sched-bar [data-view=agenda]');
      run.tabbed = [await tab.evaluate(focused)];
      for (let i = 0; i < 4; i++) {
        await tab.keyboard.press('Tab');
        run.tabbed.push(await tab.evaluate(focused));
      }
      await tab.focus('.fs-sched-bar [data-view=agenda]');
      await tab.keyboard.press('Shift+Tab');
      run.before = await tab.evaluate(focused);
      await tab.click('.fs-sched-bar [data-view=month]');
      await frames(tab);
      run.pressed = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-bar [aria-pressed=true]')].map((b) => b.dataset.view));
      run.nav = await tab.evaluate(() => window.navLog);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      buttons: ['agenda', 'day', 'grid', 'month'],
      tabbed: ['agenda', 'day', 'grid', 'month', 'outside'],
      before: 'outside',
      pressed: ['month'],
      nav: ['view month'],
    });
  });

  test('a view change that fails leaves the view, date, and range as they were; period and grid need their options', async () => {
    const tab = await open('scheduler', 'vanilla', '?events=0');
    const was = await tab.evaluate(() => ({ view: window.scheduler.getView(), date: window.scheduler.getDate(), range: window.scheduler.getRange(), title: document.querySelector('.fs-sched h2').textContent }));
    for (const view of ['period', 'grid']) {
      const after = await tab.evaluate((v) => {
        let error = null;
        try {
          window.scheduler.setView(v);
        } catch (e) {
          error = e.constructor.name;
        }
        return { error, view: window.scheduler.getView(), date: window.scheduler.getDate(), range: window.scheduler.getRange(), title: document.querySelector('.fs-sched h2').textContent };
      }, view);
      assert.deepEqual(after, { error: 'TypeError', ...was }, view);
    }
    assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-bar [data-view]')].map((b) => b.dataset.view)), ['day', 'week', 'month', 'year', 'week-agenda', 'day-timeline', 'agenda']);
    await tab.close();
  });

  test('the vanilla page lists record groups as checkboxes, hides a group without writing, and refuses changes to a read-only group', async () => {
    const runs = {};
    const home = { id: 'home', title: 'Dentist', start: at(0, 9), end: at(0, 10), group: 'home' };
    const own = { id: 'own', title: 'Gym', start: at(0, 11), end: at(0, 12), group: 'home', color: '#7c3aed' };
    const team = { id: 'team', title: 'Standup', start: at(1, 9), end: at(1, 10), group: 'team' };
    const trip = { id: 'trip', title: 'Flight', start: at(2, 9), end: at(2, 10), group: 'trips' };
    const none = { id: 'none', title: 'Errand', start: at(3, 9), end: at(3, 10) };
    const unknown = { id: 'unknown', title: 'Lunch', start: at(3, 11), end: at(3, 12), group: 'zz' };
    const drawn = () => [...new Set([...document.querySelectorAll('.fs-sched-ev[data-key]')].map((b) => b.dataset.key.split('@')[0]))].sort();
    const live = () => document.querySelector('.fs-sched [role=status]').textContent;
    const toggle = (name) => [...document.querySelectorAll('.fs-sched-groups input')].find((i) => i.labels[0].textContent.startsWith(name)).click();
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&groups');
      await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [home, own, team, trip, none, unknown]);
      await frames(tab);
      const run = {};
      run.boxes = await tab.evaluate(() => [...document.querySelectorAll('.fs-sched-groups input')].map((i) => [i.labels[0].textContent, i.checked]));
      run.groupName = await tab.evaluate(() => document.querySelector('.fs-sched-groups').getAttribute('aria-label'));
      run.drawn = await tab.evaluate(drawn);
      run.colors = await tab.evaluate((ids) => ids.map((id) => getComputedStyle(document.querySelector(`[data-key^="${id}@"]`)).getPropertyValue('--fs-sched-ev-line').trim()), ['home', 'own', 'team', 'none', 'unknown']);
      const tx = await tab.evaluate(() => window.txLog.length);
      await tab.evaluate(toggle, 'Home');
      await frames(tab);
      run.homeHidden = await tab.evaluate(drawn);
      await tab.evaluate(toggle, 'Trips');
      await frames(tab);
      run.tripsShown = await tab.evaluate(drawn);
      run.hiddenLog = await tab.evaluate(() => window.navLog.filter((l) => l.startsWith('hidden')));
      run.toggleWrites = (await tab.evaluate(() => window.txLog.length)) - tx;
      const grab = await grabPoint(tab, key('team', team.start));
      await drag(tab, grab, { x: grab.x + 200, y: grab.y + 96 });
      run.dragSaid = await tab.evaluate(live);
      await tab.focus(key('team', team.start));
      for (const k of ['Enter', 'F2', 'Delete']) await tab.keyboard.press(k);
      await tab.dblclick(key('team', team.start));
      run.keysSaid = await tab.evaluate(live);
      run.editorOpen = await tab.evaluate(() => document.querySelectorAll('.fs-sched-editor[open]').length);
      run.team = await tab.evaluate(() => window.store.get('team'));
      run.readOnlyWrites = (await tab.evaluate(() => window.txLog.length)) - tx;
      run.axe = await axe(tab);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      boxes: [['Home', true], ['Team, read only', true], ['Trips', false]],
      groupName: 'Groups',
      drawn: ['home', 'none', 'own', 'team', 'unknown'],
      colors: ['#c2410c', '#7c3aed', '#15803d', '#276ee1', '#276ee1'], // no group colour: the ui-css --fs-primary
      homeHidden: ['none', 'team', 'unknown'],
      tripsShown: ['none', 'team', 'trip', 'unknown'],
      hiddenLog: ['hidden trips,home', 'hidden home'],
      toggleWrites: 0,
      dragSaid: 'Standup is read only',
      keysSaid: 'Standup is read only',
      editorOpen: 0,
      team,
      readOnlyWrites: 0,
      axe: [],
    });
  });

  test('every wrapper page keeps its scheduler for a new groups prop that changes only onHiddenChange and calls the new callback; a new hidden list makes one new scheduler', async () => {
    const runs = {};
    const clickHome = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-groups input')].find((i) => i.labels[0].textContent.startsWith('Home')).click());
    const shown = (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-groups input')].filter((i) => i.checked).map((i) => i.labels[0].textContent));
    for (const fw of WRAPPERS) {
      const tab = await open('scheduler', fw, '?events=0&groups');
      await watchRoots(tab, '.fs-sched');
      await tab.evaluate(() => window.demo.regroup());
      await frames(tab);
      await clickHome(tab);
      const kept = await sameRoot(tab, '.fs-sched');
      await tab.evaluate(() => window.demo.regroup(true));
      await frames(tab);
      const groups = await shown(tab);
      await clickHome(tab);
      runs[fw] = { kept, remade: await sameRoot(tab, '.fs-sched'), groups, log: await tab.evaluate(() => window.navLog.filter((l) => /^(hidden|regrouped) /.test(l))) };
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const want = { kept: { same: true, added: 0 }, remade: { same: false, added: 1 }, groups: ['Home', 'Team, read only', 'Trips'], log: ['regrouped trips,home', 'regrouped home'] };
    assert.deepEqual(runs, Object.fromEntries(WRAPPERS.map((fw) => [fw, want])), JSON.stringify(runs));
  });

  test('hiddenWeekdays hiding all seven weekdays throws RangeError and draws nothing; so does a value that is not a weekday; six make a scheduler', async () => {
    const tab = await open('scheduler', 'vanilla', '?events=0');
    const make = (hidden) =>
      tab.evaluate((hidden) => {
        const host = document.body.appendChild(document.createElement('div'));
        try {
          window.createScheduler(host, { ...window.options, hiddenWeekdays: hidden }).destroy();
          return { error: null, drawn: host.childElementCount };
        } catch (e) {
          return { error: `${e.constructor.name}: ${e.message}`, drawn: host.childElementCount };
        } finally {
          host.remove();
        }
      }, hidden);
    const all = { error: 'RangeError: hiddenWeekdays must leave a weekday shown', drawn: 0 };
    assert.deepEqual(await make([0, 1, 2, 3, 4, 5, 6]), all);
    assert.deepEqual(await make([6, 5, 4, 3, 2, 1, 0, 0]), all, 'any order, repeats');
    assert.deepEqual(await make(['SA', 'SU']), { error: 'RangeError: hiddenWeekdays must be 0..6: SA', drawn: 0 });
    assert.deepEqual(await make([1, 2, 3, 4, 5, 6]), { error: null, drawn: 0 }, 'six weekdays: made, then destroyed');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test('a hidden weekday today puts the grid Tab stop on the nearest shown day in the week and month views', async () => {
    const stops = () => [...document.querySelectorAll('.fs-sched-main [tabindex="0"]')].map((e) => e.getAttribute('aria-label') ?? e.querySelector('.fs-sched-sr')?.textContent);
    const runs = {};
    for (const hide of ['1', '1,2']) {
      const tab = await open('scheduler', 'vanilla', `?events=0&hide=${hide}`);
      runs[hide] = { week: await tab.evaluate(stops) };
      await tab.evaluate((date) => window.demo.show('month', date), at(0));
      await frames(tab);
      runs[hide].month = await tab.evaluate(stops);
      await tab.focus('.fs-sched-main [tabindex="0"]');
      await tab.keyboard.press('ArrowRight');
      runs[hide].right = await tab.evaluate(() => document.activeElement.querySelector('.fs-sched-sr')?.textContent);
      assert.deepEqual(tab.errors, [], hide);
      await tab.close();
    }
    assert.deepEqual(runs, {
      1: { week: ['Time slot, Tuesday, March 17, 7:00 AM to 7:15 AM'], month: ['Tuesday, March 17'], right: 'Wednesday, March 18' },
      '1,2': { week: ['Time slot, Wednesday, March 18, 7:00 AM to 7:15 AM'], month: ['Wednesday, March 18'], right: 'Thursday, March 19' },
    });
  });

  test('a week with one shown day draws its all-day events without resize handles; with two shown days they have both', async () => {
    const d = { id: 'd', title: 'Offsite', start: at(4), end: at(5), allDay: true };
    const a = { id: 'a', title: 'Review', start: at(4, 9), end: at(4, 10) };
    const runs = {};
    for (const hide of ['1,2,3,4,6,0', '1,2,3,6,0']) {
      const tab = await open('scheduler', 'vanilla', `?events=0&hide=${hide}`);
      await tab.evaluate((rs) => window.store.transact((t) => rs.forEach((r) => t.add(r))), [d, a]);
      await frames(tab);
      runs[hide] = await tab.evaluate((ss) => ss.map((s) => [...document.querySelector(s).querySelectorAll('.fs-sched-rs')].map((h) => h.dataset.edge)), [key('d', d.start), key('a', a.start)]);
      assert.deepEqual(tab.errors, [], hide);
      await tab.close();
    }
    assert.deepEqual(runs, { '1,2,3,4,6,0': [[], ['start', 'end']], '1,2,3,6,0': [['start', 'end'], ['start', 'end']] });
  });

  test('a hidden group stays out of the month, agenda, and repeating events, and a read-only group refuses changes there and in the "+K" list', async () => {
    const team = { id: 'team', title: 'Standup', start: at(2, 11), end: at(2, 12), group: 'team' };
    const homes = [8, 9, 10].map((h) => ({ id: `h${h}`, title: `Home ${h}`, start: at(2, h), end: at(2, h + 1), group: 'home' }));
    const rep = { id: 'rep', title: 'Sync', start: at(0, 14), end: at(0, 15), group: 'team', rrule: 'FREQ=DAILY;COUNT=5' };
    const trip = { id: 'trip', title: 'Flight', start: at(2, 7), end: at(2, 8), group: 'trips' };
    const tripRep = { id: 'tripRep', title: 'Commute', start: at(0, 7), end: at(0, 8), group: 'trips', rrule: 'FREQ=DAILY;COUNT=5' };
    // 800 px: a month week then holds the default 3 lanes under the page header, so "+2 more" below.
    const tab = await open('scheduler', 'vanilla', '?events=0&groups', 800);
    await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [team, ...homes, rep, trip, tripRep]);
    await frames(tab);
    const tx = await tab.evaluate(() => window.txLog.length);
    const drawn = () => [...new Set([...document.querySelectorAll('.fs-sched-ev[data-key], .fs-sched-agenda-row[data-key]')].map((b) => b.dataset.key.split('@')[0]))].sort();
    const said = async (action) => {
      await tab.evaluate(() => (document.querySelector('.fs-sched [role=status]').textContent = ''));
      await action();
      await frames(tab);
      return tab.evaluate(() => ({ live: document.querySelector('.fs-sched [role=status]').textContent, dialogs: document.querySelectorAll('dialog[open]').length }));
    };
    const keys = (selector, k) => said(async () => {
      await tab.focus(selector);
      await tab.keyboard.press(k);
    });
    const grabbed = (selector) => said(async () => {
      const g = await grabPoint(tab, selector);
      await drag(tab, g, { x: g.x + 150, y: g.y + 60 });
    });
    const refused = (title) => ({ live: `${title} is read only`, dialogs: 0 });
    const run = {};

    run.week = await tab.evaluate(drawn);
    const repTue = key('rep', at(1, 14));
    run.weekRepeating = [await grabbed(repTue), await keys(repTue, 'Enter'), await keys(repTue, 'Delete'), await keys(repTue, 'F2')];

    await tab.evaluate((date) => window.demo.show('month', date), at(0));
    await frames(tab);
    run.month = await tab.evaluate(drawn);
    const repMon = key('rep', at(0, 14));
    run.monthRepeating = [await grabbed(repMon), await keys(repMon, 'Enter'), await keys(repMon, 'Delete'), await keys(repMon, 'F2')];
    const more = '.fs-sched-more[aria-label$="Wednesday, March 18"]';
    run.more = await tab.textContent(more);
    const inList = async (title, act) => {
      await tab.click(more);
      const item = tab.locator('.fs-sched-pop button', { hasText: title });
      return said(() => (act === 'click' ? item.click() : item.press(act)));
    };
    run.listed = await (async () => {
      await tab.click(more);
      const t = await tab.$$eval('.fs-sched-pop button', (bs) => bs.map((b) => b.querySelector('.fs-sched-sr').textContent.split(',')[0]));
      await tab.keyboard.press('Escape');
      return t;
    })();
    run.moreList = [await inList('Standup', 'Enter'), await inList('Standup', 'F2'), await inList('Standup', 'Delete'), await inList('Standup', 'click'), await inList('Sync', 'Delete')];

    await tab.evaluate((date) => window.demo.show('agenda', date), at(0));
    await frames(tab);
    run.agenda = await tab.evaluate(drawn);
    const row = (id, start) => `.fs-sched-agenda-row[data-key="${id}@${start}"]`;
    run.agendaRows = [await said(() => tab.click(row('team', team.start))), await keys(row('team', team.start), 'Delete'), await keys(row('rep', at(1, 14)), 'Delete'), await said(() => tab.click(row('rep', at(1, 14))))];

    run.writes = (await tab.evaluate(() => window.txLog.length)) - tx;
    run.records = await tab.evaluate(() => ['team', 'rep'].map((id) => window.store.get(id)));
    assert.deepEqual(tab.errors, []);
    await tab.close();

    const visible = ['h10', 'h8', 'h9', 'rep', 'team'];
    assert.deepEqual(run, {
      week: visible,
      weekRepeating: [refused('Sync'), refused('Sync'), refused('Sync'), refused('Sync')],
      month: ['h10', 'h8', 'h9', 'rep'],
      monthRepeating: [refused('Sync'), refused('Sync'), refused('Sync'), refused('Sync')],
      more: '+2 more',
      listed: ['Home 8', 'Home 9', 'Home 10', 'Standup', 'Sync'],
      moreList: [refused('Standup'), refused('Standup'), refused('Standup'), refused('Standup'), refused('Sync')],
      agenda: visible,
      agendaRows: [refused('Standup'), refused('Standup'), refused('Sync'), refused('Sync')],
      writes: 0,
      records: [team, rep],
    });
  });

  test('the period view steps keys and drags past hidden weekdays, refuses a read-only group, and makes nothing when create returns null', async () => {
    const t = { id: 't', title: 'Tuesday', start: at(1, 9), end: at(1, 10) };
    const team = { id: 'team', title: 'Standup', start: at(0, 13), end: at(0, 14), group: 'team' };
    const tab = await open('scheduler', 'vanilla', '?events=0&view=period&period=4&hide=3&groups&create=refuse');
    await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [t, team]);
    await frames(tab);
    const tx = await tab.evaluate(() => window.txLog.length);
    const live = () => tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent);
    const writes = async () => (await tab.evaluate(() => window.txLog.length)) - tx;
    const run = { title: await tab.textContent('.fs-sched h2') };

    const grab = await grabPoint(tab, key('t', t.start));
    const to = await timePoint(tab, 3, 11);
    await drag(tab, grab, { x: to.x, y: to.y + (grab.y - (await timePoint(tab, 1, 9)).y) });
    run.dragged = [await tab.evaluate(() => window.store.get('t')), await writes()];

    await tab.focus(key('t', at(3, 11)));
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('ArrowLeft');
    run.keyPreview = await live();
    await tab.keyboard.press('ArrowLeft');
    run.keyEdge = await live();
    await tab.keyboard.press('Enter');
    run.keyed = [await tab.evaluate(() => window.store.get('t')), await writes()];

    const g = await grabPoint(tab, key('team', team.start));
    await drag(tab, g, { x: g.x + 150, y: g.y + 60 });
    run.teamDrag = await live();
    await tab.evaluate(() => (document.querySelector('.fs-sched [role=status]').textContent = ''));
    await tab.focus(key('team', team.start));
    await tab.keyboard.press('Enter');
    run.teamKeys = await live();

    const from = await timePoint(tab, 0, 16);
    await drag(tab, from, { x: from.x, y: from.y + 2 * HH });
    run.drawCreate = await live();
    await tab.focus('.fs-sched-slot');
    await tab.keyboard.press('Enter');
    await tab.keyboard.press('Enter');
    run.keyCreate = await live();
    run.afterAll = [await writes(), await tab.evaluate(() => window.store.ids().length), await tab.evaluate(() => window.store.get('team'))];
    assert.deepEqual(tab.errors, []);
    await tab.close();

    assert.deepEqual(run, {
      title: 'Mar 16 – 19, 2026',
      dragged: [{ ...t, start: at(3, 11), end: at(3, 12) }, 1],
      keyPreview: 'Tuesday, Tuesday, March 17, 11:00 AM to 12:00 PM',
      keyEdge: 'Tuesday, Monday, March 16, 11:00 AM to 12:00 PM',
      keyed: [{ ...t, start: at(0, 11), end: at(0, 12) }, 2],
      teamDrag: 'Standup is read only',
      teamKeys: 'Standup is read only',
      drawCreate: 'Create cancelled',
      keyCreate: 'Create cancelled',
      afterAll: [2, 2, team],
    });
  });

  test('the vanilla page moves an event to the second scheduler on the same store, writing only its times and group, and one undo restores it', async () => {
    const runs = {};
    const ev = { id: 'e1', title: 'Planning', start: at(1, 9), end: at(1, 11), group: 'a', color: '#7c3aed' };
    const drawn = () => [...document.querySelectorAll('.fs-sched')].map((s) => [...new Set([...s.querySelectorAll('.fs-sched-ev[data-key]')].map((b) => b.dataset.key))]);
    for (const fw of FRAMEWORKS) {
      const tab = await open('scheduler', fw, '?events=0&between');
      await tab.evaluate((r) => window.store.transact((d) => d.add(r)), ev);
      await frames(tab);
      const run = { before: await tab.evaluate(drawn) };
      const tx = await tab.evaluate(() => window.txLog.length);
      const grab = await tab.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: r.left + 20, y: r.top + 8 };
      }, key('e1', ev.start));
      const to = await tab.evaluate((hh) => {
        const col = document.querySelectorAll('.fs-sched')[1].querySelectorAll('.fs-sched-col')[3];
        const r = col.getBoundingClientRect();
        return { x: r.left + col.clientWidth / 2, y: r.top + col.clientTop + (14 + 10 / 60) * hh };
      }, HH);
      await drag(tab, grab, to);
      await frames(tab);
      run.writes = (await tab.evaluate(() => window.txLog.length)) - tx;
      run.moved = await tab.evaluate(() => window.store.get('e1'));
      run.changed = Object.keys(run.moved).filter((k) => run.moved[k] !== ev[k]).sort();
      run.after = await tab.evaluate(drawn);
      run.said = await tab.evaluate(() => document.querySelector('.fs-sched [role=status]').textContent);
      run.focus = await tab.evaluate(() => ({ side: [...document.querySelectorAll('.fs-sched')].findIndex((s) => s.contains(document.activeElement)), key: document.activeElement.dataset.key ?? null }));
      run.axe = await axe(tab);
      await tab.evaluate(() => window.store.undo());
      await frames(tab);
      run.undone = await tab.evaluate(() => window.store.get('e1'));
      run.undoneDrawn = await tab.evaluate(drawn);
      assert.deepEqual(tab.errors, [], fw);
      runs[fw] = run;
      await tab.close();
    }
    assert.deepEqual(runs.vanilla, {
      before: [[`e1@${ev.start}`], []],
      writes: 1,
      moved: { ...ev, start: at(3, 14), end: at(3, 16), group: 'b' },
      changed: ['end', 'group', 'start'],
      after: [[], [`e1@${at(3, 14)}`]],
      said: 'Moved Planning to Other calendar, Thursday, March 19, 2:00 PM to 4:00 PM',
      focus: { side: 1, key: `e1@${at(3, 14)}` },
      axe: [],
      undone: ev,
      undoneDrawn: [[`e1@${ev.start}`], []],
    });
  });
});

// An Angular component draws its engine straight into its `fs-*` host. Content the page puts inside the host,
// other than the component's templates, is not drawn there, so it cannot mix with the engine's DOM.
const projection = (tab, host, root) =>
  tab.evaluate(([host, root]) => ({ root: !!document.querySelector(host).querySelector(root), projected: document.querySelectorAll('.projected').length }), [host, root]);

for (const [component, root] of [['gantt', '.fs-gantt'], ['scheduler', '.fs-sched']]) {
  test(`angular: content inside fs-${component} besides its templates is not drawn, and the engine draws in the host`, { skip }, async () => {
    const tab = await open(component, 'angular');
    assert.deepEqual(await projection(tab, `fs-${component}`, root), { root: true, projected: 0 });
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}
