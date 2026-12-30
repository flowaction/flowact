// Grid and Kanban scenarios on the vanilla pages grid.html and kanban.html: rows, cells, cards, and ARIA through
// scroll and prop changes, the Grid selection prop, Grid and Kanban events, card dates under a locale, and the
// keyboard move. On every page, the vanilla one and the React, Vue, Angular, and Svelte ones: the page's Grid editor
// and card editors (accessible name, invalid state, focus, one transaction, release), and on the wrapper pages the
// Region cell mount count through store writes and prop changes and unmount with an editor open. What each wrapper
// owns beyond that is `wrapper-contract.test.mjs`'s. The first-render budget and axe of
// all ten pages are `pnpm check:demo`'s.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { makeItem } from '../src/grid-scenario.ts';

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

const FRAMEWORKS = ['vanilla', 'react', 'vue', 'angular', 'svelte'];
const VANILLA = ['vanilla'];
const pageOf = (component, fw) => (fw === 'vanilla' ? `${component}.html` : `${component}-${fw}.html`);

async function open(component, fw, search = '', options = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${pageOf(component, fw)}${search}`);
  await tab.waitForFunction(() => window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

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

/** The grid's ARIA and every shown row with its cells' index and text, in row order. */
const gridSnapshot = (tab) =>
  tab.evaluate(() => {
    const g = document.querySelector('.fs-grid');
    const attrs = (el, names) => Object.fromEntries(names.map((n) => [n, el.getAttribute(n)]));
    const rows = [...g.querySelectorAll('[role=row]')]
      .filter((r) => r.closest('[hidden]') === null)
      .map((r) => ({
        ...attrs(r, ['aria-rowindex', 'aria-level', 'aria-expanded', 'aria-selected']),
        cells: [...r.querySelectorAll('[role=gridcell],[role=columnheader]')]
          .map((c) => ({ ...attrs(c, ['role', 'aria-colindex', 'aria-colspan', 'aria-sort', 'tabindex']), width: c.style.width, text: c.textContent }))
          .sort((a, b) => a['aria-colindex'] - b['aria-colindex']),
      }))
      .sort((a, b) => a['aria-rowindex'] - b['aria-rowindex']);
    return { ...attrs(g, ['role', 'aria-label', 'aria-rowcount', 'aria-colcount', 'aria-multiselectable']), rows };
  });

const scrollGrid = async (tab, top, left) => {
  await tab.evaluate(([top, left]) => {
    const g = document.querySelector('.fs-grid');
    g.scrollTop = top;
    g.scrollLeft = left;
  }, [top, left]);
  await frames(tab);
};

/** Display index of the first shown record row: a tree root under a group. */
const firstRecordRow = (tab) => tab.evaluate(() => Number(document.querySelector('.fs-grid [role=row]:not([hidden])[aria-level="2"]').getAttribute('aria-rowindex')) - 3);

/** The page's grid events, each cut to what the pages can share: payloads hold records and functions. */
const gridEvents = (tab) =>
  tab.evaluate(() =>
    window.gridEvents.map(([name, v]) => {
      if (name === 'focus') return [name, v.row, v.col];
      if (name === 'columnState') return [name, v.sort.map((s) => `${s.col} ${s.dir}`)];
      if (name === 'selection') return [name, v.rows, v.ranges.length];
      if (name === 'paste') return [name, v];
      if (name === 'rows') return [name, v.rows.length];
      return [name, [...(v.collapsed ?? [])], [...(v.collapsedGroups ?? [])]];
    }),
  );

/** Region cell content alive (mounted and not unmounted), Region cells shown in visible rows, and unmounts of content already unmounted. */
const liveCells = (tab) =>
  tab.evaluate(() => ({
    alive: window.log.mounted - window.log.unmounted,
    shown: document.querySelectorAll('.fs-grid [role=row]:not([hidden]) [role=gridcell] span[data-parent]').length,
    twice: window.log.twice,
  }));

describe('grid', { skip }, () => {
  const runs = {};

  test('the vanilla page renders rows, cells, and ARIA through scroll and prop changes, without a new grid', async () => {
    for (const fw of VANILLA) {
      const tab = await open('grid', fw);
      await watchRoots(tab, '.fs-grid');
      const shots = { initial: await gridSnapshot(tab) };
      await scrollGrid(tab, 5000 * 32, 900);
      shots.scrolled = await gridSnapshot(tab);
      await scrollGrid(tab, 0, 0);
      await tab.evaluate(() => window.demo.filter('Handover notes'));
      await frames(tab);
      shots.query = await gridSnapshot(tab);
      await tab.evaluate(() => window.demo.columns(6));
      await frames(tab);
      shots.columns = await gridSnapshot(tab);
      await tab.evaluate(() => {
        const s = window.grid.getColumnState();
        window.demo.columnState({ ...s, columns: s.columns.map((c) => (c.id === 'id' ? { ...c, hidden: true } : c.id === 'name' ? { ...c, width: 260 } : c)), sort: [{ col: 'm1', dir: 'desc' }] });
      });
      await frames(tab);
      shots.columnState = await gridSnapshot(tab);
      runs[fw] = shots;
      assert.deepEqual(await sameRoot(tab, '.fs-grid'), { same: true, added: 0 }, `${fw}: prop changes kept the grid`);
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const v = runs.vanilla;
    assert.equal(v.initial.role, 'treegrid');
    assert.equal(v.initial['aria-colcount'], '30');
    assert.ok(v.scrolled.rows.some((r) => Number(r['aria-rowindex']) > 5000), 'scrolled rows shown');
    // Ancestors of a match stay as context, so check the count and that matches show.
    assert.ok(Number(v.query['aria-rowcount']) < 1000, `query filter applied: ${v.query['aria-rowcount']} rows`);
    assert.ok(v.query.rows.some((r) => r.cells[0]?.text === 'Handover notes'), 'a match shows');
    assert.equal(v.columns['aria-colcount'], '6');
    assert.equal(v.columnState['aria-colcount'], '5');
    assert.equal(v.columnState.rows[0].cells[0].width, '260px');
    assert.equal(v.columnState.rows[0].cells.find((c) => c.role === 'columnheader' && c['aria-sort'])?.['aria-sort'], 'descending');
  });

  test('the vanilla page reports events for focus moves, a Space row selection, a header sort, a group collapse, and a paste', async () => {
    const logs = {};
    for (const fw of VANILLA) {
      const tab = await open('grid', fw, '?select=all&rows=200', { permissions: ['clipboard-read', 'clipboard-write'] });
      const row = await firstRecordRow(tab);
      await tab.evaluate((row) => window.grid.focusCell(row, 2), row);
      await tab.keyboard.press('ArrowDown');
      await tab.keyboard.press('Space');
      await tab.evaluate(() => window.grid.focusCell(-2, 4));
      await tab.keyboard.press('Enter');
      await frames(tab);
      await tab.evaluate(() => window.grid.focusCell(0, 1));
      const beforeCollapse = await tab.evaluate(() => window.gridEvents.length);
      await tab.keyboard.press('Enter');
      await frames(tab);
      const collapse = (await gridEvents(tab)).slice(beforeCollapse).map(([name]) => name);
      await tab.evaluate((row) => window.grid.focusCell(row, 4), await firstRecordRow(tab));
      await tab.evaluate(() => navigator.clipboard.writeText('7\t8'));
      await tab.keyboard.press('ControlOrMeta+v');
      await frames(tab);
      logs[fw] = await gridEvents(tab);
      assert.deepEqual(collapse.slice(-2), ['rows', 'query'], `${fw}: the collapse reports the rows, then the query`);
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const v = logs.vanilla;
    assert.deepEqual([...new Set(v.map(([name]) => name))].sort(), ['columnState', 'focus', 'paste', 'query', 'rows', 'selection'], 'every output fired');
    assert.equal(v.filter(([name]) => name === 'selection').at(-1)[1].length, 1, 'Space selected one row');
    assert.deepEqual(v.find(([name]) => name === 'columnState')[1], ['m1 asc'], 'Enter on the header sorted');
    assert.deepEqual(v.find(([name]) => name === 'paste')[1], { written: 2, errors: [] }, 'the paste wrote two cells');
  });

  test('the vanilla page shows the selected rows of a selection prop, also an empty one, without a new grid', async () => {
    const runs = {};
    for (const fw of VANILLA) {
      const tab = await open('grid', fw, '?select=all&rows=200');
      await watchRoots(tab, '.fs-grid');
      const ids = await tab.evaluate(() => window.grid.getRows().rows.filter((r) => r.kind === 'record').slice(1, 4).map((r) => r.id));
      await tab.evaluate((ids) => window.demo.selection({ rows: ids, anchor: null, ranges: [] }), ids);
      await frames(tab);
      const picked = await gridSnapshot(tab);
      await tab.evaluate(() => window.demo.selection({ rows: [], anchor: null, ranges: [] }));
      await frames(tab);
      const cleared = await gridSnapshot(tab);
      runs[fw] = { ids, picked, cleared, selection: await tab.evaluate(() => window.grid.getSelection()) };
      assert.deepEqual(await sameRoot(tab, '.fs-grid'), { same: true, added: 0 }, `${fw}: the selection prop kept the grid`);
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const v = runs.vanilla;
    const selected = (shot) => shot.rows.filter((r) => r['aria-selected'] === 'true').length;
    assert.equal(selected(v.picked), 3, 'three rows selected');
    assert.equal(selected(v.cleared), 0, 'the empty selection clears them');
    assert.deepEqual(v.selection.rows, []);
  });

  for (const fw of FRAMEWORKS) {
    test(`${fw}: every Region cell mount is unmounted exactly once when its cell leaves`, async () => {
      const tab = await open('grid', fw);
      const check = async (label) => {
        const { alive, shown, twice } = await liveCells(tab);
        assert.deepEqual({ alive, twice }, { alive: shown, twice: 0 }, label);
        return shown;
      };
      assert.ok((await check('initial')) > 10);
      await scrollGrid(tab, 4000 * 32, 0);
      assert.ok((await check('rows recycled by a vertical scroll')) > 10);
      await scrollGrid(tab, 4000 * 32, 2500);
      assert.equal(await check('the Region column scrolled out of the column window'), 0);
      await scrollGrid(tab, 0, 0);
      await tab.evaluate(() => window.store.transact((d) => d.update(10, (r) => ({ ...r, region: 'Moved' }))));
      await frames(tab);
      await check('a store write');
      await tab.evaluate(() => window.demo.filter('no such item'));
      await frames(tab);
      assert.equal(await check('no rows'), 0);
      await tab.evaluate(() => window.demo.filter(null));
      await frames(tab);
      assert.ok((await check('rows back')) > 10);
      await tab.evaluate(() => window.demo.columns(2));
      await frames(tab);
      assert.equal(await check('region column removed'), 0);
      await tab.evaluate(() => window.demo.columns(30));
      await frames(tab);
      assert.ok((await check('region column back')) > 10);
      await tab.evaluate(() => {
        const s = window.grid.getColumnState();
        window.demo.columnState({ ...s, columns: s.columns.map((c) => (c.id === 'name' ? { ...c, width: 260 } : c)), sort: [{ col: 'id', dir: 'desc' }] });
      });
      await frames(tab);
      assert.ok((await check('a columnState that re-lays out and re-sorts')) > 10);
      await tab.evaluate(() => window.demo.unmount());
      await tab.evaluate(() => new Promise((r) => setTimeout(r, 50)));
      const log = await tab.evaluate(() => window.log);
      assert.deepEqual({ unmounted: log.unmounted, twice: log.twice }, { unmounted: log.mounted, twice: 0 }, 'unmount destroyed every Region cell');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    test(`${fw}: unmount destroys the grid and releases every cell and editor component`, async () => {
      const tab = await open('grid', fw);
      await scrollGrid(tab, 2000 * 32, 0);
      const row = await firstRecordRow(tab);
      await tab.evaluate((row) => window.grid.focusCell(row, 0), row);
      await tab.keyboard.press('F2');
      await frames(tab);
      assert.equal(await tab.evaluate(() => window.log.editors), 1, 'editor open');
      await tab.evaluate(() => window.demo.unmount());
      await tab.evaluate(() => new Promise((r) => setTimeout(r, 50)));
      const log = await tab.evaluate(() => window.log);
      assert.ok(log.mounted > 0);
      assert.equal(log.unmounted, log.mounted);
      assert.equal(log.twice, 0);
      assert.equal(log.editors, 0);
      assert.equal(await tab.$('.fs-grid').then((h) => h === null), true);
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  test('svelte: an editor opened and closed in one task runs its onDestroy once', async () => {
    const tab = await open('grid', 'svelte');
    const row = await firstRecordRow(tab);
    const opened = await tab.evaluate((row) => {
      window.grid.focusCell(row, 0);
      const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      press('F2');
      const editors = window.log.editors;
      press('Escape');
      return editors;
    }, row);
    await frames(tab);
    assert.deepEqual({ opened, after: await tab.evaluate(() => window.log.editors) }, { opened: 1, after: 0 }, 'one mount, one onDestroy');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  for (const fw of FRAMEWORKS) {
    test(`${fw}: editing Name through the page's editor commits one transaction`, async () => {
      const tab = await open('grid', fw);
      const row = await firstRecordRow(tab);
      const id = await tab.evaluate((row) => {
        window.grid.focusCell(row, 0);
        return Number(document.activeElement.closest('[role=row]').querySelector('[aria-colindex="2"]').textContent);
      }, row);
      const version = await tab.evaluate(() => window.store.version);
      await tab.keyboard.press('F2');
      await frames(tab);
      const editor = await tab.evaluate(() => {
        const e = document.activeElement;
        return { tag: e.tagName, label: e.getAttribute('aria-label'), framework: e.dataset.editor ?? null, parent: e.dataset.parent ?? null };
      });
      assert.deepEqual(editor, { tag: fw === 'vanilla' ? 'INPUT' : 'TEXTAREA', label: 'Name', framework: fw === 'vanilla' ? null : fw, parent: fw === 'vanilla' ? null : 'parent' });
      await tab.keyboard.type(' edited');
      // The framework editors are multiline and keep Shift+Enter through ownsKey.
      if (fw !== 'vanilla') {
        await tab.keyboard.press('Shift+Enter');
        await tab.keyboard.type('second line');
      }
      await tab.keyboard.press('Enter');
      await frames(tab);
      assert.equal(await tab.evaluate((id) => window.store.get(id).name, id), fw === 'vanilla' ? `${makeItem(id).name} edited` : `${makeItem(id).name} edited\nsecond line`);
      assert.equal(await tab.evaluate(() => window.store.version), version + 1, 'one transaction');
      assert.equal(await tab.evaluate(() => window.log.editors), 0, 'editor released after commit');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

/** The open editor as a screen reader reads it, and the elements in it that carry ARIA. */
const editorAria = (tab) =>
  tab.evaluate(() => {
    const wrap = document.querySelector('.fs-grid-editor');
    const carriers = [...wrap.querySelectorAll('[aria-label],[aria-invalid],[aria-busy],[aria-describedby],[role]')];
    return {
      carriers: carriers.map((e) => ({ tag: e.tagName, role: e.getAttribute('role'), label: e.getAttribute('aria-label'), invalid: e.getAttribute('aria-invalid'), focused: e === document.activeElement })),
      description: document.getElementById(wrap.querySelector('[aria-describedby]')?.getAttribute('aria-describedby'))?.textContent ?? null,
    };
  });

describe('grid editor accessibility', { skip }, () => {
  const trees = {};
  // `?editor=late`: the Angular and Svelte editors draw their control after they open, so the ARIA and focus the grid gives on open must reach it then.
  for (const [fw, search] of [...FRAMEWORKS.map((fw) => [fw, '']), ['angular', '?editor=late'], ['svelte', '?editor=late']]) {
    test(`${fw}${search}: the editor has one accessible name, and the invalid state is on the focused control`, async () => {
      const tab = await open('grid', fw, search);
      const row = await firstRecordRow(tab);
      await tab.evaluate((row) => window.grid.focusCell(row, 0), row);
      await tab.keyboard.press('F2');
      await frames(tab);
      const tag = fw === 'vanilla' ? 'INPUT' : 'TEXTAREA';
      const opened = await editorAria(tab);
      assert.deepEqual(opened, { carriers: [{ tag, role: null, label: 'Name', invalid: null, focused: true }], description: null });
      const tree = await tab.locator('.fs-grid-editor').ariaSnapshot();
      await tab.keyboard.press('ControlOrMeta+a');
      await tab.keyboard.press('Backspace');
      await tab.keyboard.press('Enter');
      await frames(tab);
      const invalid = await editorAria(tab);
      assert.deepEqual(invalid, { carriers: [{ tag, role: null, label: 'Name', invalid: 'true', focused: true }], description: 'Name is required' });
      const invalidTree = await tab.locator('.fs-grid-editor').ariaSnapshot();
      console.log(`${fw} editor:\n${tree}\n${invalidTree}`);
      assert.equal((tree.match(/"Name"/g) ?? []).length, 1, 'one name');
      trees[fw] = [tree, invalidTree];
      if (fw !== 'vanilla') assert.deepEqual(trees[fw], trees.vanilla, 'the same tree as the built-in editor');
      assert.doesNotMatch(tree + invalidTree, /group/);
      await tab.keyboard.press('Escape');
      await frames(tab);
      assert.equal(await tab.evaluate(() => window.log.editors), 0, 'Escape released the editor');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  // `?editor=prepend`: the Angular and Svelte editors draw a button in front of their focused control after they open.
  // Focus stays on the control, so the ARIA does too, also when a rejected commit pushes the invalid state and after focus leaves the editor.
  for (const fw of ['angular', 'svelte']) {
    test(`${fw}?editor=prepend: the name stays on the focused control when a control is drawn in front, on one element`, async () => {
      const tab = await open('grid', fw, '?editor=prepend');
      const row = await firstRecordRow(tab);
      await tab.evaluate((row) => window.grid.focusCell(row, 0), row);
      await tab.keyboard.press('F2');
      await frames(tab);
      assert.equal(await tab.locator('.fs-grid-editor button').count(), 1, 'the button is drawn in front');
      assert.deepEqual(await editorAria(tab), { carriers: [{ tag: 'TEXTAREA', role: null, label: 'Name', invalid: null, focused: true }], description: null });
      await tab.keyboard.press('ControlOrMeta+a');
      await tab.keyboard.press('Backspace');
      await tab.keyboard.press('Enter');
      await frames(tab);
      assert.deepEqual(await editorAria(tab), { carriers: [{ tag: 'TEXTAREA', role: null, label: 'Name', invalid: 'true', focused: true }], description: 'Name is required' });
      await tab.evaluate(() => document.activeElement.blur());
      await frames(tab);
      assert.deepEqual(await editorAria(tab), { carriers: [{ tag: 'TEXTAREA', role: null, label: 'Name', invalid: 'true', focused: false }], description: 'Name is required' }, 'with focus outside the editor, the commit focus leaving it made keeps the ARIA on the last focused control');
      await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
      const axe = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
      assert.deepEqual(axe, [], 'axe serious and critical with focus outside the editor');
      await tab.evaluate((row) => window.grid.focusCell(row, 0), row);
      await frames(tab);
      assert.deepEqual(await editorAria(tab), { carriers: [{ tag: 'TEXTAREA', role: null, label: 'Name', invalid: 'true', focused: true }], description: 'Name is required' }, 'focus given back goes where the ARIA is');
      await tab.keyboard.press('Escape');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

const cellSel = (column, lane) => `[role=list][aria-label^="${column}, Team ${lane},"]`;

/** Presses on card `id`, moves in steps to (`x`, `y`), and releases unless `release` is false. */
async function drag(tab, id, x, y, release = true) {
  const box = await (await tab.$(`.fs-kb-card[data-id="${id}"]`)).boundingBox();
  await tab.mouse.move(box.x + 30, box.y + 20);
  await tab.mouse.down();
  await tab.mouse.move(box.x + 40, box.y + 30, { steps: 2 });
  await tab.mouse.move(x, y, { steps: 8 });
  if (release) await tab.mouse.up();
}
/** A point inside the top part of card `id`, which drops in front of it. */
async function frontOf(tab, id) {
  const box = await (await tab.$(`.fs-kb-card[data-id="${id}"]`)).boundingBox();
  return [box.x + 40, box.y + 6];
}

/** Shown cards with their position, set size, list, and text, by card id. */
const kanbanSnapshot = (tab) =>
  tab.evaluate(() => {
    const cards = [...document.querySelectorAll('.fs-kb-card[data-id]')]
      .filter((c) => c.isConnected)
      .map((c) => ({
        id: Number(c.dataset.id),
        list: c.closest('[role=list]').getAttribute('aria-label'),
        pos: c.getAttribute('aria-posinset'),
        size: c.getAttribute('aria-setsize'),
        tab: c.tabIndex,
        text: c.innerText.trim().replace(/\s*\n\s*/g, ' | '),
      }))
      .sort((a, b) => a.id - b.id);
    const lists = [...document.querySelectorAll('.fs-kb [role=list]')].map((l) => l.getAttribute('aria-label'));
    const headings = [...document.querySelectorAll('.fs-kb [role=heading], .fs-kb [aria-label]')].map((h) => h.getAttribute('aria-label'));
    return { lists, headings, cards };
  });

describe('kanban', { skip }, () => {
  test('the vanilla page renders cards and ARIA, also after scrolling a cell and changing the filter', async () => {
    const runs = {};
    for (const fw of VANILLA) {
      const tab = await open('kanban', fw);
      const shots = { initial: await kanbanSnapshot(tab) };
      await tab.$eval('[role=list][aria-label^="Backlog, Team alpha,"]', (e) => (e.scrollTop = 20_000));
      await frames(tab);
      shots.scrolled = await kanbanSnapshot(tab);
      await tab.evaluate(() => window.demo.filter('Sign-off and freeze'));
      await frames(tab);
      shots.filtered = await kanbanSnapshot(tab);
      runs[fw] = shots;
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const v = runs.vanilla;
    assert.ok(v.initial.cards.length > 20);
    assert.ok(v.scrolled.cards.some((c) => c.list.startsWith('Backlog, Team alpha') && Number(c.pos) > 300), 'scrolled cards shown');
    assert.ok(v.filtered.cards.every((c) => c.text.startsWith('Sign-off and freeze')), 'filter applied');
  });

  test('the vanilla page shows each card date as Intl writes it in de-DE, h23, and the persian calendar', async () => {
    const runs = {};
    for (const fw of VANILLA) {
      const tab = await open('kanban', fw, '?dates=1&locale=de-DE&hourCycle=h23&calendarSystem=persian');
      runs[fw] = await tab.evaluate(() => {
        const f = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', calendar: 'persian', timeZone: 'UTC' });
        return [...document.querySelectorAll('.fs-kb-card[data-id]')]
          .map((c) => ({ id: Number(c.dataset.id), shown: c.querySelector(':scope > .fs-kb-date')?.textContent, want: f.format(Date.parse(`${window.store.get(Number(c.dataset.id)).start}Z`)) }))
          .sort((a, b) => a.id - b.id);
      });
      assert.ok(runs[fw].length > 20, fw);
      for (const c of runs[fw]) assert.equal(c.shown, c.want, `${fw} card ${c.id}`);
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
  });

  for (const fw of FRAMEWORKS) {
    test(`${fw}: Enter on a card opens the default editor on the fields prop; Save writes one transaction`, async () => {
      const tab = await open('kanban', fw);
      await tab.focus('.fs-kb-card[data-id="2"]');
      await tab.keyboard.press('Enter');
      await frames(tab);
      assert.deepEqual(await tab.$$eval('dialog[open] label > span', (ls) => ls.map((l) => l.textContent)), ['Title', 'Points', 'Status', 'Team']);
      assert.equal(await tab.evaluate(() => document.activeElement.getAttribute('name')), 'title', 'focus on the first field');
      const version = await tab.evaluate(() => window.store.version);
      await tab.fill('dialog[open] [name=title]', 'Renamed');
      await tab.keyboard.press('Enter');
      assert.equal(await tab.$('dialog[open]').then((h) => h === null), true, 'Enter in a field saves and closes');
      assert.equal(await tab.evaluate(() => window.store.get(2).title), 'Renamed');
      assert.equal(await tab.evaluate(() => window.store.version), version + 1, 'one transaction');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    const dom = fw === 'vanilla';
    test(`${fw}: ?editor=custom renders the page's ${dom ? 'DOM' : fw} editor in the dialog; Save writes its draft; each close releases it`, async () => {
      const tab = await open('kanban', fw, '?editor=custom');
      await tab.focus('.fs-kb-card[data-id="2"]');
      await tab.keyboard.press('Enter');
      await frames(tab);
      const editor = await tab.evaluate(() => {
        const e = document.activeElement;
        return { tag: e.localName, name: e.getAttribute('name'), framework: e.dataset.editor ?? null, parent: e.dataset.parent ?? null, controls: [...document.querySelectorAll('dialog[open] [name]')].length };
      });
      assert.deepEqual(editor, { tag: 'textarea', name: 'title', framework: dom ? null : fw, parent: dom ? null : 'parent', controls: 1 });
      await tab.keyboard.press('ControlOrMeta+A');
      await tab.keyboard.type('  Custom title  ');
      await tab.click('dialog[open] button:text-is("Save")');
      await frames(tab);
      assert.equal(await tab.$('dialog[open]').then((h) => h === null), true);
      assert.equal(await tab.evaluate(() => window.store.get(2).title), 'Custom title', "the editor's draft is written");
      assert.equal(await tab.evaluate(() => window.editorLog.destroyed), 1);
      await tab.keyboard.press('Enter');
      await frames(tab);
      assert.ok(await tab.$('dialog[open]'), 'Enter opens the editor again');
      await tab.keyboard.press('Escape');
      await frames(tab);
      assert.equal(await tab.evaluate(() => window.editorLog.destroyed), 2);
      assert.equal(await tab.evaluate(() => window.store.get(2).title), 'Custom title', 'Escape writes nothing');
      await tab.keyboard.press('Enter');
      await frames(tab);
      await tab.evaluate(() => window.demo.unmount());
      await frames(tab);
      assert.equal(await tab.evaluate(() => window.editorLog.destroyed), 3, 'unmount with the editor open releases it');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  for (const fw of ['angular', 'svelte']) {
    test(`${fw}: an editor whose control draws after the dialog opens takes focus then; Save writes its draft`, async () => {
      const tab = await open('kanban', fw, '?editor=late');
      await tab.focus('.fs-kb-card[data-id="2"]');
      await tab.keyboard.press('Enter');
      await frames(tab);
      assert.deepEqual(await tab.evaluate(() => [document.activeElement.localName, document.activeElement.dataset.editor]), ['textarea', fw]);
      await tab.keyboard.press('ControlOrMeta+A');
      await tab.keyboard.type('Late title');
      await tab.click('dialog[open] button:text-is("Save")');
      await frames(tab);
      assert.equal(await tab.evaluate(() => window.store.get(2).title), 'Late title');
      assert.equal(await tab.evaluate(() => window.editorLog.destroyed), 1);
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  test('svelte: a card editor opened and closed in one task runs its onDestroy once', async () => {
    const tab = await open('kanban', 'svelte', '?editor=custom');
    const drawn = await tab.evaluate(() => {
      document.querySelector('.fs-kb-card[data-id="2"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const dialog = document.querySelector('dialog[open]');
      const editors = dialog.querySelectorAll('textarea[data-editor="svelte"]').length;
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return editors;
    });
    await frames(tab);
    assert.deepEqual({ drawn, destroyed: await tab.evaluate(() => window.editorLog.destroyed) }, { drawn: 1, destroyed: 1 }, 'one mount, one onDestroy');
    assert.ok((await tab.$('dialog[open]')) === null);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test('the vanilla page reports events for a click, a move, a refused drop, a cancelled drag, and a collapse', async () => {
    const runs = {};
    for (const fw of VANILLA) {
      const tab = await open('kanban', fw);
      await tab.evaluate(() => window.events.splice(0));
      await (await tab.$('.fs-kb-card[data-id="2"]')).click();
      await drag(tab, 1, ...(await frontOf(tab, 4502)));
      await drag(tab, 4, ...(await frontOf(tab, 7602)));
      await drag(tab, 3, ...(await frontOf(tab, 4502)), false);
      await tab.keyboard.press('Escape');
      await tab.click('button[aria-label="Collapse column Testing"]');
      await frames(tab);
      runs[fw] = await tab.evaluate(() => window.events.splice(0));
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const moves = runs.vanilla.filter(([name]) => name === 'move');
    assert.deepEqual(moves, [['move', { ids: [1], via: 'pointer', from: [{ column: 'backlog', lane: 'alpha', index: 0 }], to: { column: 'ready', lane: 'beta', index: 1 } }]]);
    assert.deepEqual(new Set(runs.vanilla.map(([name]) => name)), new Set(['selectionChange', 'focusChange', 'dragStart', 'move', 'moveRefused', 'dragCancel', 'collapseChange']), 'every event fired');
  });

  test('the vanilla page keeps the board, its scroll, focus, and selection through cardHeight and lanes changes; cards of a removed lane fall into an undefined lane', async () => {
    const runs = {};
    for (const fw of VANILLA) {
      const tab = await open('kanban', fw);
      await (await tab.$('.fs-kb-card[data-id="2"]')).click();
      await tab.$eval(cellSel('Backlog', 'beta'), (e) => (e.scrollTop = 640));
      await tab.evaluate(() => (window.kanban.element.scrollLeft = 200));
      await frames(tab);
      await watchRoots(tab, '.fs-kb');
      await tab.evaluate(() => window.events.splice(0));
      const state = () =>
        tab.evaluate(
          (sel) => ({
            cell: document.querySelector(sel).scrollTop,
            board: window.kanban.element.scrollLeft,
            selection: window.kanban.getSelection(),
            focus: document.activeElement.dataset.id,
            heights: [...new Set([...document.querySelectorAll('.fs-kb-card[data-id]')].map((c) => c.offsetHeight))],
          }),
          cellSel('Backlog', 'beta'),
        );
      assert.deepEqual(await state(), { cell: 640, board: 200, selection: [2], focus: '2', heights: [56] }, `${fw}: before`);
      await tab.evaluate(() => window.demo.cardHeight(80));
      await frames(tab);
      // 640 px is 10 slots of 56 + 8 px; the cell keeps the same card at its top in slots of 80 + 8 px.
      assert.deepEqual(await state(), { cell: 880, board: 200, selection: [2], focus: '2', heights: [80] }, `${fw}: cardHeight`);
      const shots = { cardHeight: await kanbanSnapshot(tab) };
      await tab.evaluate(() => window.demo.lanes(window.lanes.filter((l) => l.id !== 'delta')));
      await frames(tab);
      assert.deepEqual(await state(), { cell: 880, board: 200, selection: [2], focus: '2', heights: [80] }, `${fw}: lanes`);
      assert.deepEqual(await tab.$$eval('.fs-kb-lanehead .fs-kb-label', (els) => els.map((e) => e.textContent)), ['Team alpha', 'Team beta', 'Team gamma', 'delta'], `${fw}: delta cards in an undefined lane`);
      shots.lanes = await kanbanSnapshot(tab);
      runs[fw] = shots;
      assert.deepEqual(await sameRoot(tab, '.fs-kb'), { same: true, added: 0 }, `${fw}: no new board`);
      assert.deepEqual(await tab.evaluate(() => window.events.splice(0)), [], `${fw}: a prop change reports nothing`);
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    assert.ok(runs.vanilla.lanes.lists.some((l) => l.startsWith('Backlog, delta,')), 'a cell of the undefined lane');
  });

  test('the vanilla page moves a card with Space, ArrowRight, Space, and Escape cancels the move', async () => {
    const runs = {};
    for (const fw of VANILLA) {
      const tab = await open('kanban', fw);
      await tab.focus('.fs-kb-card[data-id="1"]');
      await tab.evaluate(() => window.events.splice(0));
      const result = () =>
        tab.evaluate(() => ({
          events: window.events.splice(0),
          version: window.store.version,
          record: window.store.get(1),
          focus: document.activeElement.dataset.id,
          live: document.querySelector('.fs-kb [role=status]').textContent,
        }));
      const start = await tab.evaluate(() => window.store.version);
      await tab.keyboard.press('Space');
      await tab.keyboard.press('ArrowRight');
      await tab.keyboard.press('Escape');
      await frames(tab);
      const cancelled = await result();
      await tab.keyboard.press('Space');
      await tab.keyboard.press('ArrowRight');
      await tab.keyboard.press('Space');
      await frames(tab);
      const moved = await result();
      runs[fw] = { cancelled: { ...cancelled, version: cancelled.version - start }, moved: { ...moved, version: moved.version - start } };
      assert.deepEqual(tab.errors, [], fw);
      await tab.close();
    }
    const v = runs.vanilla;
    assert.deepEqual(v.cancelled.events.map(([name, e]) => [name, e.via]), [['dragStart', 'keyboard'], ['dragCancel', 'keyboard']]);
    assert.deepEqual({ version: v.cancelled.version, status: v.cancelled.record.status, focus: v.cancelled.focus }, { version: 0, status: 'backlog', focus: '1' }, 'Escape writes nothing');
    assert.deepEqual(v.moved.events.find(([name]) => name === 'move'), ['move', { ids: [1], via: 'keyboard', from: [{ column: 'backlog', lane: 'alpha', index: 0 }], to: { column: 'ready', lane: 'alpha', index: 0 } }]);
    assert.deepEqual({ version: v.moved.version, status: v.moved.record.status, team: v.moved.record.team, focus: v.moved.focus }, { version: 1, status: 'ready', team: 'alpha', focus: '1' }, 'one transaction, focus on the moved card');
  });
});

// An Angular component draws its engine straight into its `fs-*` host. Content the page puts inside the host,
// other than the component's templates, is not drawn there, so it cannot mix with the engine's DOM.
const projection = (tab, host, root) =>
  tab.evaluate(([host, root]) => ({ root: !!document.querySelector(host).querySelector(root), projected: document.querySelectorAll('.projected').length }), [host, root]);

test('angular: content inside fs-kanban besides the card template is not drawn, and the board draws in the host', { skip }, async () => {
  const tab = await open('kanban', 'angular');
  assert.deepEqual(await projection(tab, 'fs-kanban', '.fs-kb'), { root: true, projected: 0 });
  assert.ok(await tab.locator('fs-kanban .fs-kb-card').count() > 0, 'cards drawn');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
