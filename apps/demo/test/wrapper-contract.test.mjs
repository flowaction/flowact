// Wrapper contract: what each React, Vue, Angular, and Svelte wrapper owns, checked once per
// wrapper and component on the component's wrapper page. Scenario behavior runs on the vanilla pages only.
// (1) Create and destroy: one core instance, the instance the wrapper exposes is that instance, unmount calls its
// destroy, removes its DOM, and leaves no template mounted. (2) Props and events per kind of the `options.ts` tables:
// a `setter` key reaches the same instance, a `recreate` key destroys it and makes one new instance, a `callback`
// key brings the core payload to the page's event or prop, an editor `value` goes both ways. An `update` or `live`
// key is declared like the others; that a change of one keeps the instance is in wrapper-live-options.test.mjs. (3) Templates: framework
// cells, cards, event contents, and rows mount as framework components, as many alive as drawn after virtualized
// reuse, none after unmount, and see what the framework provides above the component. (4) Scenes and sheets: the
// component's scene function, and the Gantt's, Scheduler's, chart's and plot's table function, give from the exposed instance
// what they give from the vanilla page's instance.
// Builds the demo first, with a probe entry for (4). Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { build } from 'vite';
import { browserSkip, launch, lifeline } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { testFont } from '../../../packages/export/test/test-font.ts';

const skip = browserSkip();
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];

const app = new URL('..', import.meta.url).pathname;
const PROBE = join(app, 'src', 'scene-probe.ts');
/**
 * The demo build with one more entry, `scene-probe`, that puts the eight scene functions and the four table
 * functions on `window.probe`. A build
 * keeps one copy of each module across its entries, so a page that imports the probe's chunk calls the scene functions
 * whose `STATE` WeakMaps the page's own instances registered in.
 */
async function demoBuild() {
  const dir = mkdtempSync(join(tmpdir(), 'fs-demo-'));
  lifeline('rm -rf -- "$1"', dir);
  const source = `import { readFont } from '@flowact/export';
import { chartScene, chartSheet, plotScene, plotSheet } from '@flowact/chart';
import { ganttScene, ganttSheet } from '@flowact/gantt';
import { graphScene } from '@flowact/graph';
import { gridScene } from '@flowact/grid';
import { kanbanScene } from '@flowact/kanban';
import { schedulerScene, schedulerSheet } from '@flowact/scheduler';
import { timelineViewScene } from '@flowact/timeline-view';
window.probe = { readFont, chartScene, chartSheet, plotScene, plotSheet, ganttScene, ganttSheet, graphScene, gridScene, kanbanScene, schedulerScene, schedulerSheet, timelineViewScene };`;
  // vite.config.ts names the pages relative to `root`, and the build resolves them against the working directory.
  const cwd = process.cwd();
  process.chdir(app);
  await build({
    root: app,
    logLevel: 'silent',
    build: { outDir: dir, emptyOutDir: true, rollupOptions: { input: { 'scene-probe': PROBE } } },
    plugins: [{ name: 'scene-probe', resolveId: (id) => (id === PROBE ? id : null), load: (id) => (id === PROBE ? source : null) }],
  }).finally(() => process.chdir(cwd));
  return dir;
}

let dist, server, browser, base, probe;
before(async () => {
  if (skip) return;
  dist = await demoBuild();
  probe = `/assets/${readdirSync(join(dist, 'assets')).find((f) => /^scene-probe-[\w-]+\.js$/.test(f))}`;
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  if (dist) rmSync(dist, { recursive: true, force: true });
});

async function open(page) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // These pages draw no menu of their own, and the browser's own one would take the next clicks in WebKit.
  await tab.addInitScript(() => window.addEventListener('contextmenu', (e) => e.preventDefault()));
  await tab.goto(`${base}/${page}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const settle = (tab) => tab.evaluate(() => new Promise((r) => setTimeout(r, 50)));

/**
 * From now on: counts roots added under the page, remembers the current root and the exposed instance, and counts
 * that instance's destroy calls. `name` is the window property the page sets from the wrapper's ref, expose, or
 * component instance; null for the editors, which expose none.
 */
const watch = (tab, root, name) =>
  tab.evaluate(
    ([root, name]) => {
      const w = (window.contract = { root: document.querySelector(root), instance: name && window[name], added: 0, destroyed: 0 });
      if (w.instance) {
        const destroy = w.instance.destroy;
        w.instance.destroy = function (...args) {
          w.destroyed++;
          return destroy.apply(this, args);
        };
      }
      new MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) if (n instanceof Element && (n.matches(root) || n.querySelector(root))) w.added++;
      }).observe(document.body, { subtree: true, childList: true });
    },
    [root, name],
  );
/** Roots on the page, whether the root and the exposed instance are the watched ones, and roots added and destroy calls since. */
const watched = (tab, root, name) =>
  tab.evaluate(
    ([root, name]) => {
      const w = window.contract;
      return { count: document.querySelectorAll(root).length, sameRoot: document.querySelector(root) === w.root, sameInstance: name ? window[name] === w.instance : null, added: w.added, destroyed: w.destroyed };
    },
    [root, name],
  );

const KEPT = (name) => ({ count: 1, sameRoot: true, sameInstance: name ? true : null, added: 0, destroyed: 0 });
const REMADE = (name) => ({ count: 1, sameRoot: false, sameInstance: name ? false : null, added: 1, destroyed: name ? 1 : 0 });

/** The recreate, setter, update, live, and callback keys of each `options.ts` table, read from the wrapper's source. */
const kinds = (fw) =>
  Object.fromEntries(
    [...readFileSync(new URL(`../../../packages/${fw}/src/options.ts`, import.meta.url), 'utf8').matchAll(/^export const (\w+) = \{$(.*?)^\} as const/gms)].map(([, table, body]) => [
      table,
      Object.fromEntries(['recreate', 'setter', 'update', 'live', 'callback'].map((kind) => [kind, [...body.matchAll(new RegExp(`(\\w+): '${kind}'`, 'g'))].map((m) => m[1]).sort()])),
    ]),
  );

/** A payload as plain data: maps and sets as arrays, functions dropped, so two pages' payloads compare deeply. */
const plainLog = (tab, expr) =>
  tab.evaluate((expr) => {
    const plain = (v) => (v instanceof Map ? [...v].map(plain) : v instanceof Set ? [...v].map(plain) : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x !== 'function').map(([k, x]) => [k, plain(x)])) : v);
    return plain((0, eval)(expr));
  }, expr);

/**
 * Framework template content alive (mounted, not unmounted), drawn (every visible Region cell or card, with or without
 * content), and drawn places that do not hold the template showing their record's value, so a blank one counts.
 */
const templates = {
  grid: (tab) =>
    tab.evaluate(() => {
      // The leave step scrolls the Region header out of the column window; its cells then use the index last read.
      const header = [...document.querySelectorAll('.fs-grid [role=columnheader]')].find((h) => h.querySelector('.fs-grid-label')?.textContent === 'Region');
      const col = (window.regionCol = header?.getAttribute('aria-colindex') ?? window.regionCol);
      const record = (cell) => window.store.get(Number(/^\d+$/.exec(cell.closest('[role=row]').querySelector('[aria-colindex="2"]')?.textContent ?? '')?.[0]));
      const drawn = [...document.querySelectorAll(`.fs-grid [role=row][aria-level]:not([hidden]) [role=gridcell][aria-colindex="${col}"]`)].filter(record);
      const stale = drawn.filter((cell) => cell.querySelector('span[data-parent]')?.textContent !== String(record(cell).region));
      return { alive: window.log.mounted - window.log.unmounted, drawn: drawn.length, stale: stale.length, twice: window.log.twice };
    }),
  gantt: (tab) => tab.evaluate(() => ({ alive: window.log.mounted - window.log.unmounted, drawn: document.querySelectorAll('.fs-gantt span[data-parent]').length, stale: 0 })),
  kanban: (tab) =>
    tab.evaluate(() => {
      const cards = [...document.querySelectorAll('.fs-kb-card')];
      const stale = cards.filter((c) => c.querySelector('[data-parent]')?.textContent !== window.store.get(Number(c.dataset.id)).title);
      return { alive: window.log.created - window.log.destroyed, drawn: cards.length, stale: stale.length, ids: cards.map((c) => c.dataset.id).sort().join() };
    }),
  scheduler: (tab) => tab.evaluate(() => ({ alive: window.contentLog.mounted - window.contentLog.unmounted, drawn: document.querySelectorAll('.fs-sched span[data-parent]').length, stale: 0 })),
};
const graphTemplates = (tab) =>
  tab.evaluate(() => {
    const nodes = [...document.querySelectorAll('.fs-graph-node')];
    const stale = nodes.filter((n) => n.querySelector('[data-parent]')?.textContent !== window.store.get(Number(n.dataset.id)).title);
    return { alive: window.log.created - window.log.destroyed, drawn: nodes.length, stale: stale.length, ids: nodes.map((n) => n.dataset.id).sort().join() };
  });
const parents = (tab, selector) => tab.$$eval(selector, (els) => [...new Set(els.map((e) => e.dataset.parent))]);
const ganttColumns = (tab) =>
  tab.evaluate(() =>
    [...document.querySelectorAll('.fs-gantt .fs-grid [role=columnheader]')]
      .sort((a, b) => a.getAttribute('aria-colindex') - b.getAttribute('aria-colindex'))
      .map((h) => `${h.querySelector('.fs-grid-label').textContent} ${h.style.width} ${h.getAttribute('aria-sort') ?? 'none'}`),
  );
/** Whether a text element of the plot's svg reads `text`. */
const plotText = (tab, text) => tab.$$eval('.fs-plot svg text', (els, t) => els.some((e) => e.textContent === t), text);
/** Runs the demo action `key` after making the exposed plot's update record its argument in `window.axesCall`; Vue calls it on a later tick. */
const axesCall = (tab, key) =>
  tab.evaluate((key) => {
    const update = window.plot.update;
    window.plot.update = (change) => update((window.axesCall = change));
    window.demo[key]();
  }, key);
const DAY = 86_400_000;

/** Presses on Kanban card `id`, moves in steps to the top of card `to`, and releases unless `release` is false. */
async function drag(tab, id, to, release = true) {
  const box = await (await tab.$(`.fs-kb-card[data-id="${id}"]`)).boundingBox();
  const target = await (await tab.$(`.fs-kb-card[data-id="${to}"]`)).boundingBox();
  await tab.mouse.move(box.x + 30, box.y + 20);
  await tab.mouse.down();
  await tab.mouse.move(box.x + 40, box.y + 30, { steps: 2 });
  await tab.mouse.move(target.x + 40, target.y + 6, { steps: 8 });
  if (release) await tab.mouse.up();
}

/**
 * One entry per component and its `options.ts` table. `setters` names every setter key: a prop change through the page
 * hook and what it must show, on the main page or (`events: true`) on the callback page. `callbacks` runs user actions on
 * `events.page` and reads the page's record of every callback; `fired` maps each callback key to the names it records.
 * The wrapper page's record must equal the vanilla page's, where the core callback is the page's own.
 */
const COMPONENTS = {
  Grid: {
    table: 'GRID',
    page: (fw) => `grid-${fw}.html`,
    root: '.fs-grid',
    instance: 'grid',
    setters: {
      query: { change: (tab) => tab.evaluate(() => window.demo.filter('Greenhouse')), shows: (tab) => tab.evaluate(() => { const n = [...document.querySelectorAll('.fs-grid [role=row]:not([hidden]) [role=gridcell][aria-colindex="1"]')].map((c) => c.textContent).filter((t) => / (retrofit|logistics|pipeline|platform)\b/.test(t)); return n.length > 0 && n.every((t) => t.includes('Greenhouse')); }), expect: true },
      columns: { change: (tab) => tab.evaluate(() => window.demo.columns(6)), shows: (tab) => tab.evaluate(() => window.grid.getColumnState().columns.length), expect: 6 },
      // Rows of 900 h or more take `demo-row-high`; the page starts with no rowClass, so any such row proves it arrived.
      rowClass: {
        // Rows of 900 h or more take `demo-row-high`. The page starts with no rowClass, which `change` asserts, so a
        // row with that class proves the prop reached the grid rather than having been there all along.
        change: async (tab) => {
          assert.equal(await tab.$$eval('.fs-grid .demo-row-high', (els) => els.length), 0, 'no row class before the setter');
          await tab.evaluate(() => window.demo.rowClass());
        },
        shows: (tab) => tab.evaluate(() => document.querySelectorAll('.fs-grid [role=row]:not([hidden]).demo-row-high').length > 0),
        expect: true,
      },
      rowHeights: {
        // Every row is the plain height before the setter, which `change` asserts, so a record row of 60 px proves
        // the prop reached the grid. Group rows keep the plain height, and an earlier setter has filtered the rows,
        // so only the record rows are read.
        change: async (tab) => {
          assert.deepEqual(await tab.$$eval('.fs-grid [role=row]:not([hidden])', (els) => [...new Set(els.map((e) => e.offsetHeight))]), [32], 'every row is 32 px before the setter');
          await tab.evaluate(() => window.demo.rowHeights(() => 60));
        },
        shows: (tab) =>
          tab.evaluate(() => {
            const rows = window.grid.getRows().rows;
            const heads = document.querySelectorAll('.fs-grid > .fs-grid-head').length;
            return [
              ...new Set(
                [...document.querySelectorAll('.fs-grid .fs-grid-body > [role=row]:not([hidden])')]
                  .filter((e) => rows[Number(e.getAttribute('aria-rowindex')) - 1 - heads]?.kind === 'record')
                  .map((e) => e.offsetHeight),
              ),
            ];
          }),
        expect: [60],
      },
      search: {
        // No cell is marked before the setter, which `change` asserts, so a marked cell proves the prop reached the
        // grid. Every row left holds the word, so the count of rows with no marked cell says the filter ran too.
        change: async (tab) => {
          assert.equal(await tab.$$eval('.fs-grid [role=gridcell][data-found]', (els) => els.length), 0, 'nothing found before the setter');
          await tab.evaluate(() => window.demo.search('north'));
        },
        shows: (tab) => tab.evaluate(() => [document.querySelectorAll('.fs-grid [role=gridcell][data-found]').length > 0, [...document.querySelectorAll('.fs-grid [role=row]:not([hidden])[aria-level="3"]')].filter((r) => !r.querySelector('[data-found]')).length]),
        expect: [true, 0],
      },
      columnState: { change: (tab) => tab.evaluate(() => { const s = window.grid.getColumnState(); window.demo.columnState({ ...s, sort: [{ col: 'id', dir: 'desc' }] }); }), shows: (tab) => tab.evaluate(() => window.grid.getColumnState().sort), expect: [{ col: 'id', dir: 'desc' }] },
      selection: {
        events: true,
        change: (tab) => tab.evaluate(() => window.demo.selection({ rows: window.grid.getRows().rows.filter((r) => r.kind === 'record').slice(1, 4).map((r) => r.id), anchor: null, ranges: [] })),
        shows: (tab) => tab.evaluate(() => [window.grid.getSelection().ids.length, document.querySelectorAll('.fs-grid [role=row][aria-selected=true]').length]),
        expect: [3, 3],
      },
    },
    recreate: { keys: 'messages', change: (tab) => tab.evaluate(() => window.demo.messages({})) },
    events: {
      page: (fw) => `grid${fw === 'vanilla' ? '' : `-${fw}`}.html?select=all&rows=200`,
      options: { permissions: ['clipboard-read', 'clipboard-write'] },
      act: async (tab) => {
        await tab.evaluate(() => window.gridEvents.splice(0));
        const row = () => tab.evaluate(() => Number(document.querySelector('.fs-grid [role=row]:not([hidden])[aria-level="2"]').getAttribute('aria-rowindex')) - 3);
        await tab.evaluate((row) => window.grid.focusCell(row, 2), await row());
        await tab.keyboard.press('ArrowDown');
        await tab.keyboard.press('Space');
        await tab.evaluate(() => window.grid.focusCell(-2, 4));
        await tab.keyboard.press('Enter');
        await frames(tab);
        await tab.evaluate(() => window.grid.focusCell(0, 1));
        await tab.keyboard.press('Enter');
        await frames(tab);
        await tab.evaluate((row) => window.grid.focusCell(row, 4), await row());
        await tab.evaluate(() => navigator.clipboard.writeText('7\t8'));
        await tab.keyboard.press('ControlOrMeta+v');
        await frames(tab);
        // The focus is still on that record's cell: Ctrl/Cmd+Enter there asks the app to open the record.
        await tab.keyboard.press('ControlOrMeta+Enter');
        await tab.keyboard.press('Shift+F10');
        await frames(tab);
      },
      // The vanilla page has a toolbar above its grid, so a menu's place differs in y.
      log: 'window.gridEvents.map(([n, v]) => [n, n === "menu" ? { ...v, y: 0 } : v])',
      fired: { onFocusChange: 'focus', onSelectionChange: 'selection', onColumnStateChange: 'columnState', onRowsChange: 'rows', onQueryChange: 'query', onPaste: 'paste', onOpen: 'open', onMenu: 'menu' },
    },
    template: {
      log: templates.grid,
      context: '.fs-grid [role=row]:not([hidden]) span[data-parent]',
      reuse: (tab) => tab.evaluate(() => (document.querySelector('.fs-grid').scrollTop = 4000 * 32)),
      leave: (tab) => tab.evaluate(() => (document.querySelector('.fs-grid').scrollLeft = 2500)),
      unmounted: (tab) => tab.evaluate(() => ({ alive: window.log.mounted - window.log.unmounted, twice: window.log.twice, editors: window.log.editors })),
      none: { alive: 0, twice: 0, editors: 0 },
    },
  },
  Kanban: {
    table: 'KANBAN',
    page: (fw) => `kanban-${fw}.html`,
    root: '.fs-kb',
    instance: 'kanban',
    setters: {
      // First, so the cells it checks still hold many cards.
      sort: {
        change: (tab) => tab.evaluate(() => window.demo.sort([{ value: (t) => t.points, dir: 'desc' }])),
        shows: (tab) => tab.evaluate(() => window.kanban.getBoard().cells.flat().every((c) => c.ids.every((id, i) => i === 0 || window.store.get(c.ids[i - 1]).points >= window.store.get(id).points))),
        expect: true,
      },
      // Before the filter, which hides the cards it picks; the board drops a card it no longer holds. Read from the
      // instance: the sort above moves these cards down their cell, out of the drawn window, so what is drawn here
      // says nothing. That the cards show it is in kanban-selection.test.mjs.
      selection: {
        change: (tab) => tab.evaluate(() => window.demo.selection([2, 3, 4])),
        shows: (tab) => tab.evaluate(() => window.kanban.getSelection().length),
        expect: 3,
      },
      collapsed: {
        change: (tab) => tab.evaluate(() => window.demo.collapsed({ columns: ['done'], lanes: ['gamma'] })),
        shows: (tab) => tab.evaluate(() => [window.kanban.getCollapsed(), document.querySelectorAll('.fs-kb-colhead.fs-collapsed').length]),
        expect: [{ columns: ['done'], lanes: ['gamma'] }, 1],
      },
      filter: { change: (tab) => tab.evaluate(() => window.demo.filter('Pick vent supplier')), shows: (tab) => tab.$$eval('.fs-kb-card[data-id]', (els) => els.length > 0 && els.every((e) => e.innerText.trim().startsWith('Pick vent supplier'))), expect: true },
      cardHeight: { change: (tab) => tab.evaluate(() => window.demo.cardHeight(90)), shows: (tab) => tab.$eval('.fs-kb-card[data-id]', (e) => Math.round(e.getBoundingClientRect().height)), expect: 90 },
      columns: { change: (tab) => tab.evaluate(() => window.demo.columns(window.columns.filter((c) => c.id !== 'testing'))), shows: (tab) => tab.$$eval('.fs-kb-colhead .fs-kb-label', (els) => els.map((e) => e.textContent).includes('Testing')), expect: false },
      lanes: { change: (tab) => tab.evaluate(() => window.demo.lanes(window.lanes.slice(0, 1))), shows: (tab) => tab.evaluate(() => [...document.querySelectorAll('.fs-kb [role=list]')].some((l) => /Team beta/.test(l.getAttribute('aria-label')))), expect: false },
    },
    recreate: { keys: 'messages', change: (tab) => tab.evaluate(() => window.demo.messages({})) },
    events: {
      // `?open=prevent` adds an open handler that stops the editor, so the double click below opens no modal dialog.
      page: (fw) => `kanban${fw === 'vanilla' ? '' : `-${fw}`}.html?open=prevent&menu=pass&columns`,
      act: async (tab) => {
        await tab.evaluate(() => window.events.splice(0));
        await (await tab.$('.fs-kb-card[data-id="2"]')).click();
        await frames(tab);
        // A frame between the drags: the drop before repaints the cells, and a box read across that is the old one.
        await drag(tab, 1, 4502);
        await frames(tab);
        await drag(tab, 4, 7602);
        await frames(tab);
        await drag(tab, 3, 4502, false);
        await tab.keyboard.press('Escape');
        await frames(tab);
        await tab.dblclick('.fs-kb-card[data-id="2"]');
        await tab.click('.fs-kb-card[data-id="2"]', { button: 'right' });
        await tab.click('button[aria-label="Collapse column Testing"]');
        await tab.focus('button[aria-label="Collapse column Backlog"]');
        await tab.keyboard.press('Control+Shift+ArrowRight');
        await frames(tab);
        // Prop changes report nothing on the vanilla page; a wrapper must not add events for them.
        await tab.evaluate(() => window.demo.filter('Task'));
        await tab.evaluate(() => window.demo.cardHeight(80));
        await tab.evaluate(() => window.demo.lanes(window.lanes.filter((l) => l.id !== 'delta')));
        await tab.evaluate(() => window.demo.columns(window.columns.filter((c) => c.id !== 'review')));
        await frames(tab);
      },
      log: '[...window.events, ...window.opens.map((o) => ["open", o]), ...window.menus.map(({ x, y, ...m }) => ["menu", m])]',
      fired: { onSelectionChange: 'selectionChange', onFocusChange: 'focusChange', onDragStart: 'dragStart', onDragCancel: 'dragCancel', onMove: 'move', onMoveRefused: 'moveRefused', onCollapsedChange: 'collapsedChange', onColumnChange: 'columnChange', onOpen: 'open', onMenu: 'menu' },
    },
    template: {
      log: templates.kanban,
      context: '.fs-kb-card [data-parent]',
      reuse: (tab) => tab.$eval('[role=list][aria-label^="Backlog, Team beta,"]', (e) => (e.scrollTop = 640)),
      reused: true,
      pooled: true,
      unmounted: (tab) => tab.evaluate(() => ({ alive: window.log.created - window.log.destroyed })),
      none: { alive: 0 },
    },
  },
  Gantt: {
    table: 'GANTT',
    // `?baselines=1` maps the saved plans and draws the date pair, so the `baselines` setter has plans to pick from.
    page: (fw) => `gantt-${fw}.html?baselines=1`,
    root: '.fs-gantt',
    instance: 'gantt',
    setters: {
      zoom: { change: (tab) => tab.evaluate(() => window.demo.zoom('week')), shows: (tab) => tab.evaluate(() => window.gantt.getZoom()), expect: 'week' },
      markers: { change: (tab) => tab.evaluate(() => window.demo.markers([{ at: Math.round(window.gantt.timeAt(400)), label: 'Contract' }])), shows: (tab) => tab.$$eval('.fs-gantt-marker', (els) => els.map((m) => m.textContent)), expect: ['Contract'] },
      statusDate: {
        change: (tab) => tab.evaluate(() => window.demo.statusDate(Math.round(window.gantt.timeAt(400)))),
        shows: (tab) => tab.$$eval('.fs-gantt-status .fs-gantt-marker-desc', (els) => els.map((e) => e.textContent?.startsWith('Status date') ?? false)),
        expect: [true],
      },
      layers: { change: (tab) => tab.evaluate(() => window.demo.layers([window.demoLayer('bars')])), shows: (tab) => tab.evaluate(() => document.querySelectorAll('.fs-gantt .demo-layer-box').length > 0), expect: true },
      baselines: {
        change: (tab) => tab.evaluate(() => window.demo.baselines([{}, { key: '1', name: 'Plan 1' }, { key: '2', name: 'Plan 2' }])),
        shows: (tab) => tab.evaluate(() => [...new Set([...document.querySelectorAll('.fs-gantt-baseline')].map((e) => e.dataset.key ?? ''))].sort()),
        expect: ['', '1', '2'],
      },
      alternative: {
        change: (tab) => tab.evaluate(() => window.demo.alternative(new Map([...document.querySelectorAll('.fs-gantt-bar[data-id]')].slice(0, 5).map((b) => window.store.get(b.dataset.id)).filter((r) => typeof r.start === 'number').map((r) => [r.id, { start: r.start + 2880, end: r.end + 2880 }])))),
        shows: (tab) => tab.evaluate(() => document.querySelectorAll('.fs-gantt [data-alt]').length > 0),
        expect: true,
      },
      columnState: {
        change: (tab) => tab.evaluate(() => { const s = window.gantt.getColumnState(); window.demo.columnState({ ...s, columns: s.columns.map((c) => (c.id === 'name' ? { ...c, width: 240 } : c.id === 'end' ? { ...c, hidden: true } : c)), sort: [{ col: 'name', dir: 'desc' }] }); }),
        shows: (tab) => tab.evaluate(() => window.gantt.getColumnState().sort),
        expect: [{ col: 'name', dir: 'desc' }],
      },
      collapsed: {
        change: (tab) => tab.evaluate(() => window.demo.collapsed({ ids: window.store.ids().slice(0, 1) })),
        shows: (tab) => tab.evaluate(() => window.gantt.getCollapsed().ids.length),
        expect: 1,
      },
      // The map a task's `calendar` key picks from. The page puts one task on `all-day` and lets the schedule place it,
      // so the dates then agree with the calendars in force, which `change` asserts. `all-day` taken over by the 5x8
      // calendar moves that task, so a full pass has a record to write; nothing else here moves a date.
      calendars: {
        change: async (tab) => {
          await tab.evaluate(() => {
            const id = window.store.ids().find((x) => window.store.get(x).kind === 'task' && window.store.get(x).duration > 0);
            window.store.transact((d) => d.update(id, (r) => ({ ...r, calendar: 'all-day' })));
            window.gantt.recalculate();
          });
          await frames(tab);
          assert.equal(await tab.evaluate(() => window.gantt.recalculate()), 0, 'the dates agree with the task calendars before the map changes');
          await tab.evaluate(() => window.demo.calendars(window.ONE_CALENDAR));
        },
        shows: (tab) => tab.evaluate(() => window.gantt.recalculate() > 0),
        expect: true,
      },
      // Every day worked, which leaves no non-working time to shade. A set equal to it after that must leave the
      // chart as it is, not draw it again.
      // Read from the instance: the steps before this one scroll and zoom away from the bars, so what is drawn here
      // says nothing. That the rows and bars show it is in gantt-selection.test.mjs.
      selection: {
        change: (tab) => tab.evaluate(() => window.demo.selection(window.store.ids().slice(0, 3))),
        shows: (tab) => tab.evaluate(() => window.gantt.getSelection().length),
        expect: 3,
      },
      calendar: {
        change: async (tab) => {
          await tab.evaluate(() => window.demo.calendars(window.ALL_DAY));
          await frames(tab);
          const drawn = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar')].map((b) => b.style.cssText));
          await tab.evaluate(() => window.demo.calendars({ calendar: window.ALL_DAY.calendar, calendars: window.ALL_DAY.calendars }));
          await frames(tab);
          assert.deepEqual(await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-bar')].map((b) => b.style.cssText)), drawn, 'an equal set draws the same bars');
        },
        shows: (tab) => tab.evaluate(() => document.querySelectorAll('.fs-gantt-shade').length),
        expect: 0,
      },
    },
    recreate: { keys: 'columns', change: (tab) => tab.evaluate(() => window.demo.columns(3)), shows: ganttColumns, expect: ['Task 240px descending', 'Start 102px none'], why: 'the new Gantt keeps the columnState prop' },
    events: {
      page: (fw) => `gantt${fw === 'vanilla' ? '' : `-${fw}`}.html?links&resources=3&menu=pass`,
      act: async (tab) => {
        await tab.focus('.fs-gantt [role=columnheader][aria-colindex="2"]');
        await tab.keyboard.press('Enter');
        await frames(tab);
        // The zoom keys are the timeline pane's, and one press moves one level, so one report.
        await tab.focus('.fs-gantt-right');
        await tab.keyboard.press('-');
        await frames(tab);
        // Space on a bar selects its task, Ctrl/Cmd+Enter asks to open it.
        await tab.evaluate(() => window.gantt.focusBar(document.querySelector('.fs-gantt-bar[data-id]').dataset.id));
        await tab.keyboard.press('Space');
        await frames(tab);
        await tab.keyboard.press('ControlOrMeta+Enter');
        await frames(tab);
        await tab.click('.fs-gantt-bar[data-id][data-kind=task]', { button: 'right' });
        await tab.evaluate(() => window.gantt.focusBar(window.store.ids().find((id) => window.store.get(id).preds?.length)));
        await tab.keyboard.press('k');
        await tab.click('.fs-gantt .fs-grid-toggle');
        await tab.focus('.fs-gantt-load');
        await tab.keyboard.press('ArrowRight');
        await tab.keyboard.press('Enter');
        await frames(tab);
      },
      log: 'window.columnStates.map((s) => ["columnState", s]).concat(window.zooms.map((z) => ["zoom", z]), window.selections.map((s) => ["selection", s]), window.opens.map((o) => ["open", o]), window.menus.map(({ x: _x, y: _y, ...m }) => ["menu", m]), window.signals)',
      fired: { onCollapsedChange: 'collapsed', onLinkSelectionChange: 'links', onLoadSelectionChange: 'load', onMenu: 'menu', onColumnStateChange: 'columnState', onZoomChange: 'zoom', onSelectionChange: 'selection', onOpen: 'open' },
    },
    template: {
      log: templates.gantt,
      context: '.fs-gantt [role=row]:not([hidden]) [role=gridcell] span[data-parent]',
      reuse: (tab) => tab.evaluate(() => (document.querySelector('.fs-gantt .fs-grid').scrollTop = 3000 * 32)),
      unmounted: (tab) => tab.evaluate(() => ({ alive: window.log.mounted - window.log.unmounted })),
      none: { alive: 0 },
    },
  },
  Scheduler: {
    table: 'SCHEDULER',
    page: (fw) => `scheduler-${fw}.html?content=app`,
    root: '.fs-sched',
    instance: 'scheduler',
    setters: {
      view: { change: (tab) => tab.evaluate(() => window.demo.show('month', window.scheduler.getDate())), shows: (tab) => tab.evaluate(() => window.scheduler.getView()), expect: 'month' },
      date: { change: (tab) => tab.evaluate((d) => (window.movedTo = window.scheduler.getDate() + 35 * d) && window.demo.show(window.scheduler.getView(), window.movedTo), DAY), shows: (tab) => tab.evaluate(() => window.scheduler.getDate() === window.movedTo), expect: true },
      // The page starts with no calendar, which `change` asserts, so a shade proves the prop reached the scheduler.
      // Passing an equal but new calendar after it must leave those shades alone, not draw the grid again.
      calendar: {
        change: async (tab) => {
          assert.equal(await tab.$$eval('.fs-sched-shade', (els) => els.length), 0, 'nothing shaded before the setter');
          await tab.evaluate(() => window.demo.calendar());
          await frames(tab);
          const shaded = await tab.$$eval('.fs-sched-shade', (els) => els.map((e) => e.style.cssText));
          await tab.evaluate(() => window.demo.calendar(true));
          await frames(tab);
          assert.deepEqual(await tab.$$eval('.fs-sched-shade', (els) => els.map((e) => e.style.cssText)), shaded, 'an equal but new calendar shades the same');
        },
        shows: (tab) => tab.evaluate(() => document.querySelectorAll('.fs-sched-shade').length > 0),
        expect: true,
      },
      // Read from the instance: one record is drawn once per occurrence and per day it spans, so counting marks
      // here says nothing. That every box of a record shows it is in scheduler-selection.test.mjs.
      selection: {
        change: (tab) => tab.evaluate(() => window.demo.selection(window.store.ids().slice(0, 3))),
        shows: (tab) => tab.evaluate(() => window.scheduler.getSelection().length),
        expect: 3,
      },
      // What a fold draws is scheduler-groups.test.mjs; here the state only has to reach the instance.
      collapsed: {
        change: (tab) => tab.evaluate(() => window.demo.collapsed({ ids: ['t0'] })),
        shows: (tab) => tab.evaluate(() => window.scheduler.getCollapsed().ids),
        expect: ['t0'],
      },
      // A text no sample title holds, so the count after it is the same whatever month the setters above left open.
      // Which records a filter keeps is scheduler-filter.test.mjs; here it only has to reach the instance.
      filter: {
        change: async (tab) => {
          assert.ok((await tab.$$eval('.fs-sched-ev', (els) => els.length)) > 0, 'boxes are drawn before the filter');
          await tab.evaluate(() => window.demo.filter('no sample title holds this'));
        },
        shows: (tab) => tab.$$eval('.fs-sched-ev', (els) => els.length),
        expect: 0,
      },
    },
    // `toolbar` has no setter in any wrapper, so all four make the scheduler again with it off.
    recreate: {
      keys: 'toolbar',
      change: (tab) => tab.evaluate(() => window.demo.toolbar(false)),
      shows: (tab) => tab.$$eval('.fs-sched-bar[role=toolbar], .fs-sched-bar button', (els) => els.length),
      expect: 0,
      why: 'the new scheduler draws no toolbar',
    },
    events: {
      page: (fw) => `scheduler${fw === 'vanilla' ? '' : `-${fw}`}.html?events=5&open&menu=pass&resources=6&teams=2&links=4`,
      act: async (tab) => {
        // Space on an event selects its record, Ctrl/Cmd+Enter asks to open it. Before the navigation, which leaves
        // the day view three days on, where the page may draw no event.
        await tab.click('.fs-sched-ev', { button: 'right' });
        await tab.focus('.fs-sched-ev');
        await tab.keyboard.press('Space');
        await frames(tab);
        await tab.keyboard.press('ControlOrMeta+Enter');
        await frames(tab);
        await tab.click('.fs-sched-bar [data-view=month]');
        await tab.click('.fs-sched-bar [aria-label="Next month"]');
        await tab.click('.fs-sched-bar button:text-is("Today")');
        await frames(tab);
        await tab.evaluate((d) => window.demo.show('resource-week', window.scheduler.getDate() + 3 * d), DAY);
        await frames(tab);
        await tab.click('.fs-sched-fold');
        await frames(tab);
        // K on an event chooses its first link.
        await tab.evaluate(() => window.demo.show('resource-week', window.scheduler.getDate()));
        await frames(tab);
        await tab.focus('.fs-sched-ev');
        await tab.keyboard.press('k');
        await frames(tab);
      },
      log: 'window.navLog.map((e) => [e.split(" ")[0], e.split(" ")[1]]).concat(window.selections.map((s) => ["selection", s]), window.opens.map((o) => ["open", o]), window.menus.map(({ x, y, ...m }) => ["menu", m]))',
      fired: { onViewChange: 'view', onDateChange: 'date', onSelectionChange: 'selection', onOpen: 'open', onMenu: 'menu', onCollapsedChange: 'collapsed', onLinkSelectionChange: 'links' },
      after: (log) => assert.equal(log.length, 8, 'the view and date the props set are not reported back'),
    },
    template: {
      log: templates.scheduler,
      context: '.fs-sched span[data-parent]',
      reuse: (tab) => tab.evaluate(() => window.demo.show('week', window.scheduler.getDate())),
      unmounted: (tab) => tab.evaluate(() => ({ alive: window.contentLog.mounted - window.contentLog.unmounted })),
      none: { alive: 0 },
    },
  },
  'Timeline view': {
    table: 'TIMELINE_VIEW',
    page: (fw) => `timeline-view-${fw}.html`,
    root: '.fs-tl',
    instance: 'timeline',
    setters: {
      // First, as the quarter preset's week cells always hold a working minute and so shade nothing. The month
      // preset's day cells shade the Gantt calendar's weekends; the around-the-clock calendar shades nothing. An
      // equal but new calendar after it must leave the view as it is, not draw it again.
      calendar: {
        change: async (tab) => {
          assert.ok((await tab.$$eval('.fs-tl-shade', (els) => els.length)) > 0, 'shaded before the setter');
          await tab.evaluate(() => window.demo.allDay());
          await frames(tab);
          await tab.evaluate(() => window.demo.allDay(true));
          await frames(tab);
        },
        shows: (tab) => tab.evaluate(() => document.querySelectorAll('.fs-tl-shade').length),
        expect: 0,
      },
      filter: {
        change: (tab) => tab.evaluate(() => window.demo.filter((window.kept = document.querySelector('.fs-tl-item').innerText.trim()))),
        shows: (tab) => tab.evaluate(() => {
          const titles = [...document.querySelectorAll('.fs-tl-item')].map((e) => window.store.get(e.dataset.key).title);
          return titles.length > 0 && titles.every((title) => title.includes(window.kept));
        }),
        expect: true,
      },
      preset: { change: (tab) => tab.evaluate(() => window.demo.show('quarter', window.timeline.getDate())), shows: (tab) => tab.evaluate(() => window.timeline.getPreset()), expect: 'quarter' },
      date: { change: (tab) => tab.evaluate((d) => (window.movedFrom = window.timeline.getDate()) && window.demo.show(window.timeline.getPreset(), window.timeline.getDate() + 120 * d), DAY), shows: (tab) => tab.evaluate(() => window.timeline.getDate() > window.movedFrom), expect: true },
      // Read from the instance: the steps before this one filter and move the view, so what is drawn here says
      // nothing. That every box of a record shows it is in timeline-selection.test.mjs.
      selection: {
        change: (tab) => tab.evaluate(() => window.demo.selection(window.store.ids().slice(0, 3))),
        shows: (tab) => tab.evaluate(() => window.timeline.getSelection().length),
        expect: 3,
      },
    },
    // `toolbar` has no setter in any wrapper, so all four make the view again with it off.
    recreate: {
      keys: 'toolbar',
      change: (tab) => tab.evaluate(() => window.demo.toolbar(false)),
      shows: (tab) => tab.$$eval('.fs-tl-bar button', (els) => els.length),
      expect: 0,
      why: 'the new view draws no toolbar',
    },
    events: {
      page: (fw) => `timeline-view${fw === 'vanilla' ? '' : `-${fw}`}.html?open&menu=pass`,
      act: async (tab) => {
        // Space on an item selects its record, Ctrl/Cmd+Enter asks to open it. Before the navigation, which leaves
        // the day preset three days on, where the page may draw no item.
        await tab.click('.fs-tl-item', { button: 'right' });
        await tab.focus('.fs-tl-item');
        await tab.keyboard.press('Space');
        await frames(tab);
        await tab.keyboard.press('ControlOrMeta+Enter');
        await frames(tab);
        await tab.click('.fs-tl button:text-is("Week")');
        await tab.click('.fs-tl button[aria-label="Next week"]');
        await tab.click('.fs-tl button[aria-label="Next week"]');
        await frames(tab);
        await tab.evaluate((d) => window.demo.show('day', window.timeline.getDate() + 3 * d), DAY);
        await frames(tab);
      },
      log: 'window.changes.concat(window.selections.map((s) => ["selection", s]), window.opens.map((o) => ["open", o]), window.menus.map(({ x, y, ...m }) => ["menu", m]))',
      fired: { onPresetChange: 'preset', onDateChange: 'date', onSelectionChange: 'selection', onOpen: 'open', onMenu: 'menu' },
      after: (log) => assert.equal(log.length, 7, 'the preset and date the props set are not reported back'),
    },
  },
  Chart: {
    table: 'CHART',
    page: (fw) => `chart-${fw}.html`,
    root: '.fs-chart',
    instance: 'chart',
    setters: {
      data: { change: (tab) => tab.evaluate(() => (window.dataBefore = document.querySelector('.fs-chart svg').getAttribute('aria-label')) && window.demo.record()), shows: (tab) => tab.evaluate(() => document.querySelector('.fs-chart svg').getAttribute('aria-label') !== window.dataBefore), expect: true },
      areas: { change: (tab) => tab.evaluate(() => (window.areasBefore = document.querySelectorAll('.fs-chart .fs-chart-area').length) + window.demo.addPeriod()), shows: (tab) => tab.evaluate(() => document.querySelectorAll('.fs-chart .fs-chart-area').length > window.areasBefore), expect: true },
      rangeButtons: { change: () => {}, shows: (tab) => tab.$$eval('.fs-chart button', (els) => els.map((e) => e.textContent)), expect: ['Period 1', 'Period 2', 'Period 3'] },
    },
    recreate: { keys: 'zone', change: (tab) => tab.evaluate(() => window.demo.setZone('Asia/Tokyo')) },
    events: {
      page: (fw) => `chart${fw === 'vanilla' ? '' : `-${fw}`}.html?brush&press`,
      act: async (tab) => {
        const box = await tab.$eval('.fs-chart svg', (s) => s.getBoundingClientRect().toJSON());
        const y = box.y + box.height / 2;
        // The keyboard cursor on the first point, a click in the box it outlines, then Enter on the same point.
        await tab.focus('.fs-chart svg');
        await tab.keyboard.press('ArrowRight');
        await frames(tab);
        const point = await tab.$eval('.fs-chart .fs-chart-cursor', (r) => r.getBoundingClientRect().toJSON());
        await tab.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
        await tab.keyboard.press('Enter');
        await tab.keyboard.press('Shift+F10');
        await frames(tab);
        await tab.mouse.move(box.x + box.width * 0.3, y);
        await tab.mouse.down();
        await tab.mouse.move(box.x + box.width * 0.6, y, { steps: 5 });
        await tab.mouse.up();
        await frames(tab);
        await tab.focus('.fs-chart svg');
        await tab.keyboard.press('Escape');
        await frames(tab);
      },
      log: '[...window.brushes.map((r) => ["brush", r]), ...window.presses.map((p) => ["press", p]), ...window.chartMenus.map((m) => ["menu", m])]',
      fired: { onBrush: 'brush', onPress: 'press', onMenu: 'menu' },
    },
  },
  // Series come from kind factories, so the wrappers hold no kind code. The one template is the tooltip's
  // content: one mount the tooltip keeps while hidden and passes each item it shows.
  Plot: {
    table: 'PLOT',
    page: (fw) => `chart-plot-${fw}.html`,
    root: '.fs-plot',
    instance: 'plot',
    setters: {
      dataset: { change: (tab) => tab.evaluate(() => window.demo.dataset()), shows: (tab) => plotText(tab, 'Week 6'), expect: true },
      series: { change: (tab) => tab.evaluate(() => window.demo.series()), shows: (tab) => tab.$eval('.fs-plot', (e) => e.textContent.includes('Review')), expect: true },
      // With an overview strip in its zoom.
      x: { change: (tab) => tab.evaluate(() => window.demo.x()), shows: async (tab) => [await plotText(tab, 'Calendar week'), await tab.$$eval('.fs-plot-overview-picture rect', (els) => els.length > 4)], expect: [true, true] },
      y: { change: (tab) => tab.evaluate(() => window.demo.y()), shows: (tab) => plotText(tab, 'Hours spent'), expect: true },
      // A bar plot draws no polar axis, so these check the list the wrapper passed to the exposed instance's update.
      rotation: { change: (tab) => axesCall(tab, 'rotation'), shows: (tab) => tab.evaluate(() => window.axesCall.rotation), expect: [{ id: 'turn', field: 'week' }] },
      radius: { change: (tab) => axesCall(tab, 'radius'), shows: (tab) => tab.evaluate(() => window.axesCall.radius), expect: [{ id: 'reach', min: 0 }] },
      tooltipItem: { change: (tab) => tab.evaluate(() => window.demo.tooltipItem()), shows: (tab) => tab.$eval('.fs-plot .fs-chart-tooltip', (e) => [e.hidden, e.textContent]), expect: [false, 'Week 4'] },
      // A cursor alone draws nothing, so this checks the change the wrapper passed to the exposed instance's update.
      cursor: { change: (tab) => axesCall(tab, 'cursor'), shows: (tab) => tab.evaluate(() => Object.keys(window.axesCall)), expect: ['cursor'] },
      // Before loading, which empties the legend.
      hidden: { change: (tab) => tab.evaluate(() => window.demo.hidden()), shows: (tab) => tab.$$eval('.fs-plot .fs-chart-legend button', (els) => els.map((e) => e.getAttribute('aria-pressed'))), expect: ['true', 'true', 'false', 'true'] },
      // Before loading, which draws no axis or marks.
      zoomed: { change: (tab) => tab.evaluate(() => window.demo.zoomed()), shows: (tab) => tab.$$eval('.fs-plot svg text', (els) => els.map((e) => e.textContent).filter((t) => t.startsWith('Week'))), expect: ['Week 2', 'Week 3'] },
      references: { change: (tab) => tab.evaluate(() => window.demo.references()), shows: (tab) => plotText(tab, 'Floor'), expect: true },
      highlighted: { change: (tab) => tab.evaluate(() => window.demo.highlighted()), shows: (tab) => tab.$$eval('.fs-plot .fs-plot-highlight', (els) => els.length), expect: 1 },
      loading: { change: (tab) => tab.evaluate(() => window.demo.loading()), shows: (tab) => tab.$eval('.fs-plot-note', (e) => [e.hidden, e.textContent]), expect: [false, 'Loading…'] },
      // Last: the level has rows and axes of its own. The path's last item and the level's first category.
      drilled: { change: (tab) => tab.evaluate(async () => (window.demo.drilled(), new Promise(requestAnimationFrame))), shows: (tab) => tab.$eval('.fs-plot-path [aria-current]', (e) => e.textContent), expect: 'Week 5' },
      // Motion is not a drawn state, so this checks the change the wrapper passed to the exposed instance's update: the
      // `plotAnimation()` the page starts with, taken off.
      animation: { change: (tab) => axesCall(tab, 'animation'), shows: (tab) => tab.evaluate(() => ({ keys: Object.keys(window.axesCall), off: window.axesCall.animation === undefined })), expect: { keys: ['animation'], off: true } },
    },
    recreate: {
      keys: 'label',
      change: (tab) => tab.evaluate(() => window.demo.label('Hours per week')),
      shows: (tab) => tab.$eval('.fs-chart-svg', (s) => s.getAttribute('aria-label').startsWith('Hours per week')),
      expect: true,
      why: 'the new plot has the new label',
    },
    template: {
      log: (tab) =>
        tab.evaluate(() => {
          const drawn = [...document.querySelectorAll('.fs-plot .fs-chart-tooltip [data-parent]')];
          return { alive: window.tipLog.mounted - window.tipLog.unmounted, drawn: drawn.length, stale: 0, ids: drawn.map((e) => e.textContent).join() };
        }),
      context: '.fs-chart-tooltip [data-parent]',
      reuse: (tab) => tab.evaluate(() => window.plot.setTooltipItem({ series: 'bar-1', index: 4 })),
      reused: true,
      unmounted: (tab) => tab.evaluate(() => ({ alive: window.tipLog.mounted - window.tipLog.unmounted })),
      none: { alive: 0 },
    },
    events: {
      page: (fw) => `chart-plot${fw === 'vanilla' ? '' : `-${fw}`}.html`,
      act: async (tab) => {
        await tab.setViewportSize({ width: 600, height: 720 });
        await tab.waitForFunction(() => innerWidth === 600 && innerHeight === 720);
        await frames(tab);
        // WebKit may take the new height a frame before the new width and draw once between them, so only the draw
        // the plot settled on is compared.
        await tab.evaluate(() => window.overlays.splice(0, window.overlays.length - 1));
        // The middle of the plot is over Week 3: the axis tooltip moves there from the first bar's tooltip. Then the first
        // bar, Week 1 of the first series, highlights, and off the plot both clear.
        const plot = await tab.$eval('.fs-plot svg', (s) => s.getBoundingClientRect().toJSON());
        await tab.mouse.move(plot.x + plot.width / 2, plot.y + plot.height / 2);
        const bar = await tab.$eval('.fs-plot svg rect:not(.fs-chart-cursor)', (r) => r.getBoundingClientRect().toJSON());
        await tab.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
        // A press on that bar, then Enter on the point two keys of the keyboard cursor away.
        await tab.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
        await frames(tab);
        await tab.focus('.fs-plot svg');
        await tab.keyboard.press('ArrowRight');
        await tab.keyboard.press('ArrowRight');
        await tab.keyboard.press('Enter');
        await tab.keyboard.press('Shift+F10');
        await frames(tab);
        await tab.mouse.move(1, 700);
        await frames(tab);
        // Then zoom, brush, and clear the brush.
        await tab.focus('.fs-plot svg');
        await tab.keyboard.press('+');
        await frames(tab);
        const box = await tab.$eval('.fs-plot svg', (s) => s.getBoundingClientRect().toJSON());
        const y = box.y + box.height / 2;
        await tab.mouse.move(box.x + box.width * 0.3, y);
        await tab.mouse.down();
        await tab.mouse.move(box.x + box.width * 0.7, y, { steps: 5 });
        await tab.mouse.up();
        await frames(tab);
        await tab.keyboard.press('Escape');
        await frames(tab);
        // Then open the level under Week 5, which is the last, and go back.
        await tab.keyboard.press('End');
        await tab.keyboard.press('Enter');
        await frames(tab);
        await tab.keyboard.press('Backspace');
        await frames(tab);
        // Then hide and show Test from the legend.
        await tab.click('.fs-plot .fs-chart-legend button >> text=Test');
        await tab.focus('.fs-plot .fs-chart-legend button >> text=Test');
        await tab.keyboard.press('Enter');
      },
      log: '[...window.overlays.map((a) => ["overlay", a]), ...window.zooms.map((z) => ["zoom", z]), ...window.brushes.map((r) => ["brush", r]), ...window.highlights.map((h) => ["highlight", h]), ...window.plotEvents, ...window.tooltipItems.map((i) => ["tooltip", i])]',
      fired: { overlay: 'overlay', onZoomChange: 'zoom', onBrush: 'brush', onHighlightChange: 'highlight', onHiddenChange: 'hidden', onLegendClick: 'legendClick', onTooltipItemChange: 'tooltip', onPress: 'press', onMenu: 'menu', onDrillChange: 'drill' },
    },
  },
  Graph: {
    table: 'GRAPH',
    page: (fw) => `graph-${fw}.html`,
    root: '.fs-graph',
    instance: 'graph',
    setters: {
      selection: {
        change: (tab) => tab.evaluate(() => window.demo.selection([1, 2, 3])),
        shows: (tab) => tab.evaluate(() => window.graph.getSelection().length),
        expect: 3,
      },
      collapsed: {
        change: (tab) => tab.evaluate(() => window.demo.set({ collapsed: { ids: [2] } })),
        shows: (tab) => tab.evaluate(() => window.graph.getCollapsed()),
        expect: { ids: [2] },
      },
      filter: {
        change: (tab) => tab.evaluate(() => window.demo.set({ filter: (r) => r.id <= 5 })),
        shows: (tab) => tab.evaluate(() => [window.graph.scrollToNode(5), window.graph.scrollToNode(6)]),
        expect: [true, false],
      },
      view: {
        change: (tab) => tab.evaluate(() => window.demo.set({ view: { zoom: 2, x: 10, y: 0 } })),
        shows: (tab) => tab.evaluate(() => window.graph.getView()),
        expect: { zoom: 2, x: 10, y: 0 },
      },
    },
    recreate: { keys: 'label', change: (tab) => tab.evaluate(() => window.demo.label('Renamed network')) },
    events: {
      // `?open` adds the open handler, which the page leaves out otherwise, as an app with no detail screen does.
      page: (fw) => `graph${fw === 'vanilla' ? '' : `-${fw}`}.html?layered&groups&open&menu=pass`,
      act: async (tab) => {
        await tab.click('.fs-graph-node[data-id="2"]');
        await tab.keyboard.press('Space');
        await frames(tab);
        await tab.click('.fs-graph-node[data-id="1"]', { button: 'right' });
        await tab.click('.fs-graph-node[data-id="1"]');
        await frames(tab);
        await tab.keyboard.press('ControlOrMeta+Enter');
        await frames(tab);
        await tab.evaluate(() => window.graph.fit());
        await frames(tab);
      },
      log: 'window.selections.map((s) => ["selection", s]).concat(window.opens.map((o) => ["open", o]), window.menus.map(({ x, y, ...m }) => ["menu", m]), window.collapses.map((c) => ["collapsed", c]), window.views.map((v) => ["view", v]))',
      fired: { onSelectionChange: 'selection', onCollapsedChange: 'collapsed', onViewChange: 'view', onOpen: 'open', onMenu: 'menu' },
    },
    template: {
      log: graphTemplates,
      context: '.fs-graph-node [data-parent]',
      reuse: (tab) => tab.$eval('.fs-graph', (e) => e.scrollTo(12_000, 6_000)),
      reused: true,
      // With mounts equal to drawn nodes after the scroll, no first node drawn means each one that left unmounted.
      disjoint: true,
      unmounted: (tab) => tab.evaluate(() => ({ alive: window.log.created - window.log.destroyed })),
      none: { alive: 0 },
    },
  },
};

const EDITOR_TABLES = ['TIME_EDITOR', 'TIME_RANGE_EDITOR', 'DURATION_EDITOR', 'RECURRENCE_EDITOR', 'WORK_CALENDAR_EDITOR'];

/** Grid keys whose checks through the four wrappers stand beside the feature: grid-row-pins, grid-row-pages, grid-row-detail, and grid-selection-summary. */
const GRID_ROWS = { setter: ['openDetails', 'page', 'pinnedRows'], callback: ['onOpenDetailsChange', 'onPageChange', 'onSelectionSummaryChange'] };

test('every setter and callback key of each wrapper options.ts table has a contract check', () => {
  for (const fw of WRAPPERS) {
    const table = kinds(fw);
    for (const [component, spec] of Object.entries(COMPONENTS)) {
      const rows = component === 'Grid' ? GRID_ROWS : { setter: [], callback: [] };
      assert.deepEqual([...Object.keys(spec.setters), ...rows.setter].sort(), table[spec.table].setter, `${fw} ${component} setter keys`);
      assert.deepEqual([...Object.keys(spec.events?.fired ?? {}), ...rows.callback].sort(), table[spec.table].callback, `${fw} ${component} callback keys`);
    }
    assert.deepEqual(Object.keys(PIVOT_PANEL.setters).sort(), table.PIVOT_PANEL.setter, `${fw} PivotPanel setter keys`);
    assert.deepEqual(Object.keys(PIVOT_PANEL.fired).sort(), table.PIVOT_PANEL.callback, `${fw} PivotPanel callback keys`);
    assert.deepEqual(Object.keys(FILTER_PANEL.setters).sort(), table.FILTER_PANEL.setter, `${fw} FilterPanel setter keys`);
    assert.deepEqual(Object.keys(FILTER_PANEL.fired).sort(), table.FILTER_PANEL.callback, `${fw} FilterPanel callback keys`);
    for (const t of EDITOR_TABLES) assert.deepEqual([table[t].setter, table[t].callback], [[], ['onChange']], `${fw} ${t}: value and onChange only`);
  }
});

const wrapperSource = (fw) =>
  readdirSync(new URL(`../../../packages/${fw}/src/`, import.meta.url))
    .filter((f) => f.endsWith('.ts') && f !== 'options.ts')
    .map((f) => readFileSync(new URL(`../../../packages/${fw}/src/${f}`, import.meta.url), 'utf8'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
/** The keys of the `props` object of `export const <name> = defineComponent({`, top level only. */
function vueProps(source, name) {
  const from = source.search(new RegExp(`export const ${name} =\\s+defineComponent\\(`));
  assert.ok(from >= 0, `vue component ${name} not found`);
  const at = source.indexOf('props: {', from);
  const keys = [];
  for (let i = at + 'props: '.length, depth = 0, start = true; ; i++) {
    const c = source[i];
    if ('{[('.includes(c)) depth++;
    else if ('}])'.includes(c) && --depth === 0) return keys.sort();
    else if (depth === 1 && c === ',') start = true;
    else if (depth === 1 && start && /\w/.test(c)) keys.push(/^\w+/.exec(source.slice(i))[0]), (start = false);
  }
}
/** The `@Input` names of `export class <name>`, up to the next export. */
const angularInputs = (source, name) =>
  [...source.split(/\nexport /).find((part) => part.startsWith(`class ${name}<`) || part.startsWith(`class ${name} `)).matchAll(/@Input\([^)]*\)\s*(?:set\s+)?(\w+)/g)].map((m) => m[1]).sort();
const componentName = (table) => table.toLowerCase().replace(/(^|_)(\w)/g, (_, __, c) => c.toUpperCase());

// React and Svelte pass their props object itself to the core (`...options` in react/src/*.tsx, `defined(props,
// OPTIONS)` in svelte/src/*.svelte), so a key the page sets reaches the core with no list. Vue and Angular pass only
// the props they declare (`defined(props, OPTIONS)`, `defined(this, OPTIONS)`, OPTIONS from the same table), and an
// undeclared one stays a Vue attribute or an unknown Angular binding: each must declare every recreate, setter,
// update and live key.
test('every recreate, setter, update and live key of each options.ts table is a Vue prop and an Angular input', () => {
  for (const fw of ['vue', 'angular']) {
    const source = wrapperSource(fw);
    for (const [table, keys] of Object.entries(kinds(fw))) {
      const name = componentName(table);
      const declared = fw === 'vue' ? vueProps(source, name) : angularInputs(source, name);
      const missing = [...keys.recreate, ...keys.setter, ...keys.update, ...keys.live].filter((k) => !declared.includes(k));
      assert.deepEqual(missing, [], `${fw} ${name} declares every recreate, setter, update and live key`);
    }
  }
});

/** The vanilla page's record of the same actions, once per component: there the core callback is the page's own. */
const vanillaLogs = {};
async function eventLog(spec, fw) {
  const tab = await open(spec.events.page(fw), spec.events.options);
  for (const [key, setter] of Object.entries(spec.setters).filter(([, x]) => x.events)) {
    await watch(tab, spec.root, spec.instance);
    await setter.change(tab);
    await frames(tab);
    assert.deepEqual(await watched(tab, spec.root, spec.instance), KEPT(spec.instance), `setter ${key} keeps the instance`);
    assert.deepEqual(await setter.shows(tab), setter.expect, `setter ${key} reaches the instance`);
  }
  await spec.events.act(tab);
  await frames(tab);
  const log = await plainLog(tab, spec.events.log);
  assert.deepEqual(tab.errors, []);
  await tab.close();
  return log;
}

for (const [component, spec] of Object.entries(COMPONENTS))
  for (const fw of WRAPPERS) {
    test(`${fw} ${component}: one instance exposed and destroyed with its DOM and templates; every setter key keeps it, recreate replaces it; templates mount as drawn and see the provided context`, { skip }, async () => {
      const { root, instance } = spec;
      const tab = await open(spec.page(fw));
      await watch(tab, root, instance);
      assert.equal(await tab.$$eval(root, (els) => els.length), 1, 'one root');
      assert.ok(await tab.evaluate((n) => window[n] && typeof window[n].destroy === 'function', instance), 'the wrapper exposes the core instance');

      if (spec.template) {
        const tpl = spec.template;
        assert.deepEqual(await parents(tab, tpl.context), ['parent'], 'context reaches every template');
        const first = await tpl.log(tab);
        assert.ok(first.drawn > 0, `${first.drawn} templates drawn`);
        assert.deepEqual([first.alive, first.stale], [first.drawn, 0], 'one framework mount per drawn template, each showing its record');
        await tpl.reuse(tab);
        await frames(tab);
        const reused = await tpl.log(tab);
        if (tpl.reused) assert.notEqual(reused.ids, first.ids, 'the scroll drew other records');
        if (tpl.disjoint) assert.deepEqual(reused.ids.split(',').filter((id) => first.ids.split(',').includes(id)), [], 'records the scroll moved away from are no longer drawn');
        assert.deepEqual([reused.alive, reused.stale], [reused.drawn, 0], 'after reuse, one framework mount per drawn template, each showing its record');
        assert.deepEqual(await parents(tab, tpl.context), ['parent'], 'context reaches reused templates');
        if (tpl.leave) {
          await tpl.leave(tab);
          await frames(tab);
          assert.deepEqual(await tpl.log(tab), { ...reused, alive: 0, drawn: 0 }, 'templates whose cells leave the window unmount');
        }
      }

      for (const [key, setter] of Object.entries(spec.setters).filter(([, x]) => !x.events)) {
        await setter.change(tab);
        await frames(tab);
        assert.deepEqual(await watched(tab, root, instance), KEPT(instance), `setter ${key} keeps the instance`);
        assert.deepEqual(await setter.shows(tab), setter.expect, `setter ${key} reaches the instance`);
        if (spec.template) {
          const t = await spec.template.log(tab);
          // Kanban keeps the card views of cards a filter hides in its pool, mounted, until the board goes.
          const alive = spec.template.pooled ? Math.min(t.alive, t.drawn) : t.alive;
          assert.deepEqual([alive, t.stale, t.twice ?? 0], [t.drawn, 0, 0], `after setter ${key}, one framework mount per drawn template, each showing its record`);
        }
      }

      await spec.recreate.change(tab);
      await frames(tab);
      assert.deepEqual(await watched(tab, root, instance), REMADE(instance), `recreate keys (${spec.recreate.keys}) destroy the instance and make one new one`);
      if (spec.recreate.shows) assert.deepEqual(await spec.recreate.shows(tab), spec.recreate.expect, spec.recreate.why);

      await watch(tab, root, instance);
      await tab.evaluate(() => window.demo.unmount());
      await settle(tab);
      const gone = await watched(tab, root, instance);
      assert.deepEqual([gone.count, gone.destroyed], [0, 1], 'unmount destroys the exposed instance and removes its DOM');
      if (spec.template) assert.deepEqual(await spec.template.unmounted(tab), spec.template.none, 'no template left mounted');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    if (spec.events) {
      test(`${fw} ${component} callbacks: every callback key brings the payloads the vanilla page's core callback gets`, { skip }, async () => {
        vanillaLogs[component] ??= await eventLog(spec, 'vanilla');
        const want = vanillaLogs[component];
        for (const [key, name] of Object.entries(spec.events.fired)) assert.ok(want.some(([n]) => n === name), `the actions fire ${key}`);
        const log = await eventLog(spec, fw);
        assert.deepEqual(log, want);
        spec.events.after?.(log);
      });
    }
  }

for (const fw of WRAPPERS) {
  test(`${fw} Graph: a messages or locale change after creation makes one new view, which shows and announces the new texts`, { skip }, async () => {
    const tab = await open(`graph-${fw}.html`);
    /** The table disclosure's label, and the announcement of one `+` from the root of a view still at zoom 1. */
    const texts = async () => {
      await tab.focus('.fs-graph');
      await tab.keyboard.press('+');
      await frames(tab);
      return tab.evaluate(() => [document.querySelector('.fs-graph-table summary').textContent, document.querySelector('.fs-graph [role=status]').textContent]);
    };
    assert.deepEqual(await texts(), ['Data table', 'Zoom 125%'], 'the defaults');
    await watch(tab, '.fs-graph', 'graph');
    await tab.evaluate(() => window.demo.messages({ table: 'Edge list', zoom: (p) => `Zoomed to ${p}` }));
    await frames(tab);
    assert.deepEqual(await watched(tab, '.fs-graph', 'graph'), REMADE('graph'), 'messages remakes the view');
    assert.deepEqual(await texts(), ['Edge list', 'Zoomed to 125%'], 'the new view speaks the new messages');
    await watch(tab, '.fs-graph', 'graph');
    await tab.evaluate(() => window.demo.locale('ar-EG'));
    await frames(tab);
    assert.deepEqual(await watched(tab, '.fs-graph', 'graph'), REMADE('graph'), 'locale remakes the view');
    const arabic = await tab.evaluate(() => new Intl.NumberFormat('ar-EG', { style: 'percent', maximumFractionDigits: 0 }).format(1.25));
    assert.notEqual(arabic, '125%');
    assert.deepEqual(await texts(), ['Edge list', `Zoomed to ${arabic}`], 'the new view formats numbers in the new locale and keeps the messages');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

// Axis and series setters called one after the other cannot do both: the axes first throw for the removed axis the old
// series still use, the series first throw for the added axis the new series use. The wrapper sends both to `update`.
for (const fw of WRAPPERS)
  test(`${fw} Plot: one render that adds or removes a y axis with the series on it changes both and keeps the plot`, { skip }, async () => {
    const tab = await open(`chart-plot-${fw}.html`);
    await watch(tab, '.fs-plot', 'plot');
    const shown = async () => [await plotText(tab, 'Share'), await tab.$eval('.fs-plot', (e) => e.textContent.includes('Review'))];
    await tab.evaluate(() => window.demo.twin(true));
    await frames(tab);
    assert.deepEqual(await shown(), [true, true], 'the Share axis and the Review series on it are drawn');
    await tab.evaluate(() => window.demo.twin(false));
    await frames(tab);
    assert.deepEqual(await shown(), [false, false], 'the Share axis and the Review series are both gone');
    assert.deepEqual(await watched(tab, '.fs-plot', 'plot'), KEPT('plot'), 'the same plot');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

for (const fw of WRAPPERS)
  test(`${fw} Plot: axe finds no serious or critical violation, table open`, { skip }, async () => {
    const tab = await open(`chart-plot-${fw}.html`);
    await tab.click('.fs-chart-table summary');
    await tab.waitForSelector('.fs-chart-table table');
    await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
    const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
    assert.deepEqual(v, []);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

const EDITORS = '.fs-time-editor, .fs-time-range, .fs-recurrence';
const field = (tab, name) => tab.locator('form').getByLabel(name, { exact: true });

for (const fw of WRAPPERS) {
  test(`${fw} time value editors (TimeEditor, TimeRangeEditor, DurationEditor, RecurrenceEditor): each value goes both ways on the same editor, a recreate key makes the editors it reaches again, unmount destroys every editor`, { skip }, async () => {
    const tab = await open(`time-editor-${fw}.html`);
    assert.equal(await tab.$$eval(EDITORS, (els) => els.length), 13, 'four values, two ranges of two inputs, two lengths, one recurrence');

    await field(tab, 'Estimate').evaluate((el) => (window.kept = el));
    await field(tab, 'Estimate').fill('3h');
    await field(tab, 'Interval in weeks').fill('3');
    await frames(tab);
    const entered = await tab.evaluate(() => window.entered());
    assert.deepEqual([entered.durations.estimate, /INTERVAL=3/.test(entered.repeat.rrule)], [180, true], 'onChange brings each edit to the bound value');
    assert.equal(await tab.evaluate(() => window.kept.isConnected), true, 'the value coming back keeps the editor');

    await tab.evaluate(() => window.demo.set({ ...window.entered(), durations: { estimate: 30, tracked: null } }));
    await frames(tab);
    assert.deepEqual([await field(tab, 'Estimate').inputValue(), await field(tab, 'Tracked').inputValue()], ['30m', ''], 'a value set from outside shows');

    await tab.evaluate((selector) => {
      window.made = 0;
      new MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches(selector)) window.made++;
      }).observe(document.querySelector('form'), { childList: true, subtree: true });
    }, EDITORS);
    await tab.evaluate(() => window.demo.retune({ zone: 'Asia/Kolkata' }));
    await frames(tab);
    assert.equal(await tab.evaluate(() => window.made), 6, 'a zone change makes the value and range editors again');

    await tab.evaluate(() => window.demo.unmount());
    await settle(tab);
    assert.equal(await tab.$$eval(EDITORS, (els) => els.length), 0, 'no editor left after unmount');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

/** One edit in each editor kind, then Save: the vanilla page reads its editors, a wrapper page saves what onChange bound. */
async function editorRecord(fw) {
  const tab = await open(fw === 'vanilla' ? 'time-editor.html' : `time-editor-${fw}.html`);
  await field(tab, 'Due').fill('2026-07-18');
  await field(tab, 'Plan end').fill('2026-03-14');
  await field(tab, 'Estimate').fill('1d 4h');
  await field(tab, 'Interval in weeks').fill('2');
  await tab.getByRole('button', { name: 'Save', exact: true }).click();
  const saved = await tab.evaluate(() => ({ record: window.record(), series: window.series() }));
  assert.deepEqual(tab.errors, []);
  await tab.close();
  return saved;
}

for (const fw of WRAPPERS) {
  test(`${fw} time value editors: onChange of TimeEditor, TimeRangeEditor, DurationEditor, and RecurrenceEditor saves the record the vanilla page's editors read`, { skip }, async () => {
    vanillaLogs.editors ??= await editorRecord('vanilla');
    assert.deepEqual(await editorRecord(fw), vanillaLogs.editors);
  });
}

const CALENDAR_FORM = '.fs-workcal-form[role=group]';
/** The work calendar editor's Set, which takes the open entry. */
const setEntry = (tab) => tab.locator(CALENDAR_FORM).getByRole('button', { name: 'Set', exact: true }).click();

for (const fw of WRAPPERS) {
  test(`${fw} WorkCalendarEditor: the calendar goes both ways, an equal one keeps the editor and its focus, a recreate key makes it again, unmount destroys it`, { skip }, async () => {
    const tab = await open(`work-calendar-${fw}.html`);
    assert.equal(await tab.$$eval('.fs-workcal', (els) => els.length), 1, 'one editor');
    await watch(tab, '.fs-workcal', null);

    await tab.click('button[aria-label="Edit Monday"]');
    await tab.locator(CALENDAR_FORM).getByRole('button', { name: 'Remove Start – End' }).last().click();
    await tab.locator(`${CALENDAR_FORM} input[type=time]`).nth(1).fill('18:00');
    await setEntry(tab);
    await frames(tab);
    assert.deepEqual(await tab.evaluate(() => window.entered().week[1]), [[540, 1080]], 'onChange brings the edit to the bound value');
    assert.deepEqual(await watched(tab, '.fs-workcal', null), KEPT(null), 'the value coming back keeps the editor');

    await tab.focus('button[aria-label="Edit Monday"]');
    await tab.evaluate(() => window.demo.set(JSON.parse(JSON.stringify(window.entered()))));
    await frames(tab);
    assert.deepEqual(await watched(tab, '.fs-workcal', null), KEPT(null), 'the same calendar in new objects keeps the editor');
    assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Edit Monday', 'and keeps the focus');

    await tab.evaluate(() => window.demo.set({ ...window.entered(), week: [[], [[480, 720]], [], [], [], [], []] }));
    await frames(tab);
    assert.deepEqual(await watched(tab, '.fs-workcal', null), REMADE(null), 'another calendar makes the editor again');
    assert.equal(await tab.$$eval('.fs-workcal > fieldset:nth-of-type(1) > ul > li > .fs-workcal-line', (els) => els[0].children[1].textContent), '08:00 AM – 12:00 PM (4 h)', 'and shows it, Monday first');

    await watch(tab, '.fs-workcal', null);
    await tab.evaluate(() => window.demo.retune({ label: 'Shop hours' }));
    await frames(tab);
    assert.deepEqual(await watched(tab, '.fs-workcal', null), REMADE(null), 'a recreate key makes the editor again');
    assert.equal(await tab.$eval('.fs-workcal > legend', (el) => el.textContent), 'Shop hours', 'with the new label');

    await tab.evaluate(() => window.demo.unmount());
    await settle(tab);
    assert.equal(await tab.$$eval('.fs-workcal', (els) => els.length), 0, 'no editor left after unmount');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

/** One weekday and one exception entered, then Save: the vanilla page reads its editor, a wrapper page saves what onChange bound. */
async function calendarRecord(fw) {
  const tab = await open(fw === 'vanilla' ? 'work-calendar.html' : `work-calendar-${fw}.html`);
  await tab.click('button[aria-label="Edit Tuesday"]');
  await tab.locator(`${CALENDAR_FORM} input[type=time]`).nth(1).fill('11:30');
  await setEntry(tab);
  await tab.getByRole('button', { name: 'Add exception', exact: true }).click();
  await tab.locator(`${CALENDAR_FORM} input[type=date]`).nth(0).fill('2027-05-01');
  await tab.locator(`${CALENDAR_FORM} input[type=date]`).nth(1).fill('2027-05-01');
  await tab.locator(`${CALENDAR_FORM} input[type=text]`).fill('May Day');
  await setEntry(tab);
  await frames(tab);
  await tab.getByRole('button', { name: 'Save', exact: true }).click();
  const saved = await tab.evaluate(() => window.saved());
  assert.deepEqual(tab.errors, []);
  await tab.close();
  return saved;
}

for (const fw of WRAPPERS) {
  test(`${fw} WorkCalendarEditor: onChange saves the calendar the vanilla page's editor reads`, { skip }, async () => {
    vanillaLogs.workCalendar ??= await calendarRecord('vanilla');
    assert.deepEqual(await calendarRecord(fw), vanillaLogs.workCalendar);
  });
}

/**
 * PivotPanel shares `pivot` and `columnState` with a Grid on its page. Its `columns` setter and the `columnState` it gets
 * back from the Grid have no page hook, so only the keys below are checked.
 */
const PIVOT_PANEL = {
  setters: { pivot: 'checked', columns: 'no page hook', columnState: 'no page hook' },
  fired: { onPivotChange: 'pivot', onColumnStateChange: 'columnState' },
};
async function pivotPanel(fw) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/grid-pivot-panel${fw === 'vanilla' ? '' : `-${fw}`}.html?more`);
  await tab.waitForFunction(() => window.grid && window.demo && document.querySelector('.fs-pivot-panel [role=option]') && performance.getEntriesByName('fs:first-render').length > 0);
  await watch(tab, '.fs-pivot-panel', null);
  assert.equal(await tab.$$eval('.fs-pivot-panel', (els) => els.length), 1, 'one panel');
  await tab.focus('.fs-pivot-panel [role=listbox][data-zone=values]');
  await tab.keyboard.press('Enter');
  assert.ok(await tab.locator('.fs-pivot-panel [role=dialog] option[value=running-total-down]').count(), 'moreValues reaches the panel');
  await tab.keyboard.press('Escape');
  await tab.focus('.fs-pivot-panel [role=listbox][data-zone=fields]');
  await tab.keyboard.press('ArrowDown');
  await tab.keyboard.press('Enter');
  await tab.click('.fs-pivot-panel [role=dialog] button:text-is("Add to Columns")');
  await tab.waitForFunction(() => window.demo.current().columns.length === 2);
  await tab.waitForFunction(() => [...document.querySelectorAll('.fs-grid .fs-grid-band')].some((b) => b.textContent === 'Doing'));
  await frames(tab);
  assert.equal(await tab.$$eval('.fs-pivot-panel [role=listbox][data-zone=columns] [role=option]', (os) => os.length), 2, 'the pivot prop shows in the panel');
  assert.deepEqual(await watched(tab, '.fs-pivot-panel', null), KEPT(null), 'the pivot prop goes through the panel setter');
  await tab.focus('.fs-pivot-panel [role=listbox][data-zone=columns]');
  await tab.keyboard.press('Home');
  await tab.keyboard.press('Enter');
  await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due from"]', '2026-01-01');
  await tab.fill('.fs-pivot-panel [role=dialog] input[aria-label="Due to"]', '2026-01-31');
  await tab.waitForFunction(() => window.grid?.getColumnState().filters.due?.to === '2026-01-31');
  await tab.keyboard.press('Escape');
  const log = await plainLog(tab, '[["pivot", window.demo.current()], ["columnState", window.grid.getColumnState().filters]]');
  assert.deepEqual(errors, []);
  await tab.close();
  return log;
}

for (const fw of WRAPPERS) {
  test(`${fw} PivotPanel: one panel; onPivotChange and onColumnStateChange bring the vanilla page's payloads to the Grid, and the pivot setter takes the pivot back without a new panel`, { skip }, async () => {
    vanillaLogs.PivotPanel ??= await pivotPanel('vanilla');
    assert.deepEqual(await pivotPanel(fw), vanillaLogs.PivotPanel);
  });
}

/**
 * FilterPanel gives a Grid on its page the tree it builds. Its `columns` setter has no page hook; `where` goes back
 * through the page, which is how an app shows the tree the grid kept.
 */
const FILTER_PANEL = {
  setters: { where: 'checked', columns: 'no page hook' },
  fired: { onWhereChange: 'where' },
};
async function filterPanel(fw) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/grid-filter-panel${fw === 'vanilla' ? '' : `-${fw}`}.html`);
  await tab.waitForFunction(() => window.grid && window.demo && document.querySelector('.fs-filter-panel button') && performance.getEntriesByName('fs:first-render').length > 0);
  await watch(tab, '.fs-filter-panel', null);
  assert.equal(await tab.$$eval('.fs-filter-panel', (els) => els.length), 1, 'one panel');
  // A condition built in the panel: its tree reaches the Grid through the page.
  await tab.evaluate(() => [...document.querySelectorAll('.fs-filter-panel button')].find((b) => b.textContent === 'Add condition').click());
  await tab.fill('.fs-filter-panel input[aria-label="Name filter"]', 'Design');
  await tab.waitForFunction(() => window.grid?.getColumnState().where !== undefined);
  // A tree the page puts into its own state: it shows in the panel and reaches the Grid the same way.
  await tab.evaluate(() => window.demo.set({ kind: 'or', nodes: [{ kind: 'condition', key: 'name', filter: { kind: 'text', op: 'startsWith', value: 'Phase' } }] }));
  await tab.waitForFunction(() => window.grid?.getColumnState().where?.kind === 'or');
  await frames(tab);
  assert.equal(await tab.$eval('.fs-filter-panel input[aria-label="Name filter"]', (e) => e.value), 'Phase', 'the where prop shows in the panel');
  assert.deepEqual(await watched(tab, '.fs-filter-panel', null), KEPT(null), 'the where prop goes through the panel setter');
  const log = await plainLog(tab, '[["where", window.demo.current()], ["state", window.grid.getColumnState().where]]');
  assert.deepEqual(errors, []);
  await tab.close();
  return log;
}

for (const fw of WRAPPERS) {
  test(`${fw} FilterPanel: one panel; onWhereChange brings the vanilla page's tree to the Grid, and the where setter takes one back without a new panel`, { skip }, async () => {
    vanillaLogs.FilterPanel ??= await filterPanel('vanilla');
    assert.deepEqual(await filterPanel(fw), vanillaLogs.FilterPanel);
  });
}

const rows = (tab) =>
  tab.$$eval('#root [data-index]', (els) =>
    els.filter((e) => e.closest('[hidden]') === null).map((e) => ({ i: Number(e.dataset.index), text: e.textContent, app: e.dataset.app ?? null, parent: e.dataset.parent ?? null, directive: e.dataset.directive ?? null, component: e.querySelector('b.mark') !== null })),
  );
const scrollList = (tab, px) =>
  tab.evaluate(async (px) => {
    document.querySelector('#root div[style*="overflow"]').scrollTop = px;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, px);
// What a row sees from above the list: an app-level provide, a provide or context provider in a parent component,
// and (Vue) a globally registered component and directive.
const LIST_CONTEXT = {
  react: { app: null, parent: 'parent', directive: null, component: false },
  vue: { app: 'app', parent: 'parent', directive: 'yes', component: true },
};

for (const fw of ['react', 'vue']) {
  test(`${fw} VirtualList: rows mount as components, are reused on scroll and see the provided context, a count prop shows the rest, unmount releases every row`, { skip }, async () => {
    const tab = await open(`${fw}.html`);
    const first = await rows(tab);
    assert.ok(first.length > 0 && (await tab.evaluate(() => window.log.mounted)) <= 60);
    for (const r of first) assert.deepEqual({ ...r, i: 0, text: '' }, { i: 0, text: '', ...LIST_CONTEXT[fw] });
    await scrollList(tab, 5000 * 32);
    const mounted = await tab.evaluate(() => window.log.mounted);
    await scrollList(tab, 8000 * 32);
    const recycled = await rows(tab);
    assert.ok(recycled.some((r) => r.i === 8000));
    for (const r of recycled) assert.deepEqual(r, { i: r.i, text: `row ${r.i}`, ...LIST_CONTEXT[fw] }, 'recycled rows show their row and the context');
    assert.equal(await tab.evaluate(() => window.log.mounted), mounted, 'no remount on scroll');
    await tab.evaluate(() => window.demo.setCount(10));
    await frames(tab);
    assert.deepEqual((await rows(tab)).map((r) => r.i).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    await tab.evaluate(() => window.demo.unmount());
    await settle(tab);
    const log = await tab.evaluate(() => window.log);
    assert.ok(log.mounted > 0);
    assert.equal(log.unmounted, log.mounted, 'unmount releases every row component');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}

const SCENE_FONT = [...testFont({ widths: Object.fromEntries([...' 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()·.,-:+%/#'].map((c, i) => [c, 400 + (i % 7) * 50])), name: 'WrapperSceneTest' })];
/**
 * The page and scene function of each component. `query` keeps a scene to a few MB; Scheduler draws each view
 * its scene function draws, the resource views with three people and the grid view from `?grid`.
 */
const SCENES = {
  Grid: { page: 'grid', query: '?rows=200', scene: 'gridScene' },
  Kanban: { page: 'kanban', scene: 'kanbanScene' },
  Gantt: { page: 'gantt', scene: 'ganttScene' },
  Scheduler: { page: 'scheduler', query: '?resources=3&grid', scene: 'schedulerScene', views: ['week', 'day', 'week-agenda', 'month', 'year', 'resource-day', 'resource-week', 'day-timeline', 'agenda', 'grid'] },
  'Timeline view': { page: 'timeline-view', scene: 'timelineViewScene' },
  Chart: { page: 'chart', scene: 'chartScene' },
  Plot: { page: 'chart-plot', scene: 'plotScene' },
  Graph: { page: 'graph', scene: 'graphScene' },
};

/**
 * Draws, on `fw`'s page of `component`, the scene (or, with `fn`, the sheet of that table function) of the instance the
 * page took from the wrapper, once per state: the SHA-256 and length of each as JSON, fonts as their count. Also draws
 * a proxy and a copy of that instance, which a scene or table function must refuse: it finds an instance's state by
 * identity, so a wrapper that exposed either would not draw the vanilla output.
 */
async function scenes(component, fw, fn = SCENES[component].scene) {
  const spec = SCENES[component];
  const tab = await open(`${spec.page}${fw === 'vanilla' ? '' : `-${fw}`}.html${spec.query ?? ''}`);
  const drawn = [];
  for (const view of spec.views ?? [null]) {
    if (view) {
      await tab.evaluate((view) => window.demo.show(view, window.scheduler.getDate()), view);
      await frames(tab);
    }
    drawn.push(
      await tab.evaluate(
        async ([probe, font, name, scene, view]) => {
          await import(probe);
          const draw = window.probe[scene];
          const fonts = [window.probe.readFont(new Uint8Array(font))];
          const instance = window[name];
          const refused = [new Proxy(instance, {}), { ...instance }].map((other) => {
            try {
              draw(other, { fonts });
              return 'drawn';
            } catch (e) {
              return e.constructor.name;
            }
          });
          const s = scene.endsWith('Sheet') ? draw(instance) : draw(instance, { fonts });
          const json = new TextEncoder().encode(JSON.stringify(s.fonts ? { ...s, fonts: s.fonts.length } : s));
          const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', json))].map((b) => b.toString(16).padStart(2, '0')).join('');
          return { view, refused, sha, bytes: json.length, rows: s.rows?.length };
        },
        [probe, SCENE_FONT, COMPONENTS[component].instance, fn, view],
      ),
    );
  }
  assert.deepEqual(tab.errors, []);
  await tab.close();
  return drawn;
}

const vanillaScenes = {};
for (const component of Object.keys(SCENES))
  for (const fw of WRAPPERS) {
    test(`${fw} ${component}: a scene from the wrapper instance equals the vanilla scene; a proxy or copy of it is refused`, { skip }, async () => {
      vanillaScenes[component] ??= await scenes(component, 'vanilla');
      const want = vanillaScenes[component];
      const got = await scenes(component, fw);
      for (const s of [...want, ...got]) assert.deepEqual(s.refused, ['TypeError', 'TypeError'], `${s.view ?? component}: a proxy and a copy of the instance are refused`);
      assert.deepEqual(got, want);
    });
  }

/** The table functions and the component whose instance each takes. */
const SHEETS = { Gantt: 'ganttSheet', Scheduler: 'schedulerSheet', Chart: 'chartSheet', Plot: 'plotSheet' };
const vanillaSheets = {};
for (const [component, fn] of Object.entries(SHEETS))
  for (const fw of WRAPPERS) {
    test(`${fw} ${component}: ${fn} of the wrapper instance equals the vanilla sheet; a proxy or copy of it is refused`, { skip }, async () => {
      vanillaSheets[component] ??= await scenes(component, 'vanilla', fn);
      const want = vanillaSheets[component];
      for (const s of want) assert.ok(s.rows > 1, `${s.view ?? component}: the vanilla sheet has a row below its head row`);
      const got = await scenes(component, fw, fn);
      for (const s of [...want, ...got]) assert.deepEqual(s.refused, ['TypeError', 'TypeError'], `${s.view ?? component}: a proxy and a copy of the instance are refused`);
      assert.deepEqual(got, want);
    });
  }
