// Replaceable message tables. Each vanilla component page opens with `?messages=custom`: a partial table (src/messages.ts) replaces a few texts. The replaced texts
// show in the UI and the live region (on the Timeline view pages after a toolbar Next in period mode); a text the partial
// table leaves out keeps its default. The time editor options (`timeEditorMessages`, the Grid's `timeMessages`, and the
// Grid and Kanban `calendar`, the Kanban `zone`) reach the time editor each component opens. On the React, Vue,
// Angular, and Svelte pages, a new value of one of them reaches the next editor, with one component. A new `messages` prop there
// shows its texts in one component, and a key the new table leaves out goes back to its default. The graph view pages,
// all five, take the table and `?locale=` from their shared setup (src/graph-setup.ts); `?pert` there also takes the PERT table.
// Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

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

// Scenario on the vanilla page only; wrapper-contract.test.mjs checks what each wrapper owns.
const FRAMEWORKS = ['vanilla'];
const WRAPPERS = ['react', 'vue', 'angular', 'svelte'];
const pageOf = (component, fw) => (fw === 'vanilla' ? `${component}.html` : `${component}-${fw}.html`);
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(component, fw, search) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${pageOf(component, fw)}?messages=custom&${search}`);
  await tab.waitForFunction(() => performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

describe('grid', { skip }, () => {
  for (const fw of FRAMEWORKS) {
    test(`${fw}: custom filter placeholder and column menu name, on vanilla also the selection announcement; the rest stays default`, async () => {
      const tab = await open('grid', fw, 'rows=50&select=rows');
      assert.equal(await tab.getByLabel('Name filter', { exact: true }).getAttribute('placeholder'), 'Filtern');
      assert.equal(await tab.locator('.fs-grid-menu').first().getAttribute('aria-label'), 'Menü Name');
      if (fw === 'vanilla') {
        await tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
        assert.match(await tab.locator('.fs-grid-live').textContent(), /^\d+ Zeilen gewählt$/);
        await tab.getByRole('columnheader').filter({ has: tab.getByLabel('Select all rows') }).click();
        await tab.getByRole('gridcell').filter({ has: tab.getByLabel('Select row') }).first().click();
        assert.equal(await tab.locator('.fs-grid-live').textContent(), '1 Zeile gewählt', 'the table picks the German singular with Intl.PluralRules');
      }
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  for (const fw of WRAPPERS) {
    test(`${fw}: a new messages prop shows its texts in one grid, and a key it leaves out goes back to the default`, async () => {
      const tab = await open('grid', fw, 'rows=50');
      const menu = () => tab.locator('.fs-grid-menu').first().getAttribute('aria-label');
      const old = await tab.evaluateHandle(() => document.querySelector('.fs-grid'));
      await tab.evaluate(() => window.demo.messages({ filterPlaceholder: 'Suchen' }));
      await frames(tab);
      assert.equal(await tab.getByLabel('Name filter', { exact: true }).getAttribute('placeholder'), 'Suchen');
      assert.equal(await menu(), 'Name column menu', 'the column menu name the new table leaves out is the default');
      assert.equal(await tab.locator('.fs-grid').count(), 1, 'one grid');
      assert.equal(await old.evaluate((g) => g.isConnected), false, 'the grid was recreated');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

describe('gantt', { skip }, () => {
  for (const fw of FRAMEWORKS) {
    test(`${fw}: custom timeline name and undo announcement, custom task grid texts; the rest stays default`, async () => {
      const tab = await open('gantt', fw, '');
      const live = () => tab.locator('.fs-gantt-live').textContent();
      assert.equal(await tab.locator('.fs-gantt-right').getAttribute('aria-label'), 'Tasks zeitleiste');
      assert.equal(await tab.locator('.fs-grid-menu').first().getAttribute('aria-label'), 'Menü Task');
      assert.equal(await tab.locator('.fs-gantt-split').getAttribute('aria-label'), 'Resize grid and timeline', 'default kept');
      await tab.evaluate(() => window.gantt.focusBar('t4'));
      await tab.keyboard.press('Enter');
      assert.match(await live(), /^Moving /, 'default kept');
      await tab.keyboard.press('ArrowRight');
      await tab.keyboard.press('Enter');
      assert.match(await live(), /^Saved /);
      await tab.keyboard.press('ControlOrMeta+z');
      assert.equal(await live(), 'Rückgängig gemacht');
      await tab.keyboard.press('ControlOrMeta+Shift+z');
      assert.equal(await live(), 'Wiederhergestellt');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  for (const fw of WRAPPERS) {
    test(`${fw}: a new messages prop with only the undo and redo texts shows them and the default timeline name, with one gantt`, async () => {
      const tab = await open('gantt', fw, '');
      const live = () => tab.locator('.fs-gantt-live').textContent();
      const timeline = () => tab.locator('.fs-gantt-right').getAttribute('aria-label');
      assert.equal(await timeline(), 'Tasks zeitleiste');
      await tab.evaluate(() => window.demo.messages({ history: (kind) => (kind === 'undo' ? 'Undo done' : 'Redo done') }));
      await frames(tab);
      assert.equal(await timeline(), 'Tasks timeline', 'a text the new table leaves out is default');
      assert.equal(await tab.locator('.fs-grid-menu').first().getAttribute('aria-label'), 'Menü Task', 'gridMessages kept');
      await tab.evaluate(() => window.gantt.focusBar('t4'));
      for (const k of ['Enter', 'ArrowRight', 'Enter']) await tab.keyboard.press(k);
      assert.match(await live(), /^Saved /);
      await tab.keyboard.press('ControlOrMeta+z');
      assert.equal(await live(), 'Undo done');
      await tab.keyboard.press('ControlOrMeta+Shift+z');
      assert.equal(await live(), 'Redo done');
      assert.equal(await tab.$$eval('.fs-gantt', (g) => g.length), 1, 'one gantt');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

describe('scheduler', { skip }, () => {
  for (const fw of FRAMEWORKS) {
    test(`${fw}: custom Today button and navigation announcement; the rest stays default`, async () => {
      const tab = await open('scheduler', fw, '');
      await tab.getByRole('button', { name: 'Heute', exact: true }).waitFor();
      await tab.click('button[aria-label="Next week"]');
      assert.match(await tab.locator('.fs-sched [role=status]').textContent(), /^Ansicht week, /);
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  for (const fw of WRAPPERS) {
    test(`${fw}: a new messages prop with only the navigation announcement shows it and the default Today button, with one scheduler`, async () => {
      const tab = await open('scheduler', fw, '');
      await tab.getByRole('button', { name: 'Heute', exact: true }).waitFor();
      await tab.evaluate(() => window.demo.messages({ viewShown: (view, title) => `Shown ${view}, ${title}` }));
      await frames(tab);
      assert.equal(await tab.getByRole('button', { name: 'Today', exact: true }).count(), 1, 'a text the new table leaves out is default');
      await tab.click('button[aria-label="Next week"]');
      assert.match(await tab.locator('.fs-sched [role=status]').textContent(), /^Shown week, /);
      assert.equal(await tab.$$eval('.fs-sched', (s) => s.length), 1, 'one scheduler');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

describe('kanban', { skip }, () => {
  for (const fw of FRAMEWORKS) {
    test(`${fw}: custom column toggle name and cancel announcement; the rest stays default`, async () => {
      const tab = await open('kanban', fw, '');
      assert.equal(await tab.locator('.fs-kb [aria-expanded]').first().getAttribute('aria-label'), 'Backlog zuklappen');
      assert.match(await tab.locator('.fs-kb [aria-expanded]').nth(1).getAttribute('aria-label'), / zuklappen$/);
      await tab.locator('.fs-kb [role=listitem][tabindex="0"]').first().focus();
      await tab.keyboard.press('Space');
      assert.match(await tab.locator('.fs-kb [role=status]').textContent(), /^Picked up /, 'default kept');
      await tab.keyboard.press('Escape');
      assert.equal(await tab.locator('.fs-kb [role=status]').textContent(), 'Verschieben abgebrochen.');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  // The engine has no messages setter, so each wrapper recreates the board on a new table; the vanilla page has no prop to change.
  for (const fw of WRAPPERS) {
    test(`${fw}: a new messages prop shows its texts on one new board; a partial table keeps the other defaults`, async () => {
      const tab = await open('kanban', fw, '');
      await tab.evaluate(() => {
        window.boards = [document.querySelector('.fs-kb')];
        new MutationObserver((records) => {
          for (const r of records) for (const n of r.addedNodes) if (n instanceof Element) window.boards.push(...(n.matches('.fs-kb') ? [n] : n.querySelectorAll('.fs-kb')));
        }).observe(document.body, { subtree: true, childList: true });
      });
      const texts = async () => {
        const toggle = await tab.locator('.fs-kb [aria-expanded]').first().getAttribute('aria-label');
        await tab.locator('.fs-kb [role=listitem][tabindex="0"]').first().focus();
        await tab.keyboard.press('Space');
        await tab.keyboard.press('Escape');
        return [toggle, await tab.locator('.fs-kb [role=status]').textContent()];
      };
      const boards = () => tab.evaluate(() => ({ shown: document.querySelectorAll('.fs-kb').length, made: window.boards.length, live: window.boards.map((b) => b.isConnected) }));
      assert.deepEqual(await texts(), ['Backlog zuklappen', 'Verschieben abgebrochen.']);
      await tab.evaluate(() => window.demo.messages({ moveCancelled: 'Move off.' }));
      await frames(tab);
      assert.deepEqual(await texts(), ['Collapse column Backlog', 'Move off.'], 'only moveCancelled replaced');
      assert.deepEqual(await boards(), { shown: 1, made: 2, live: [false, true] }, 'one board, recreated once');
      await tab.evaluate(() => window.demo.messages({}));
      await frames(tab);
      assert.deepEqual(await texts(), ['Collapse column Backlog', 'Move cancelled.'], 'an empty table, every default');
      assert.deepEqual(await boards(), { shown: 1, made: 3, live: [false, false, true] });
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

/** The zone and note texts of the time editors inside `scope`, in document order, empty ones left out. */
const timeTexts = (tab, scope) =>
  tab.$eval(scope, (el) => [...el.querySelectorAll('.fs-time-editor-zone, .fs-time-editor-note')].map((s) => s.textContent).filter(Boolean));

describe('time editor options', { skip }, () => {
  for (const fw of FRAMEWORKS) {
    test(`${fw}: grid calendar and timeMessages reach the time cell editors`, async () => {
      const tab = await open('grid-time', fw, '');
      await tab.evaluate(() => window.grid.focusCell(0, 4));
      await tab.keyboard.press('Enter');
      assert.deepEqual(await timeTexts(tab, '.fs-grid-editor'), ['Zone America/Los_Angeles'], 'Created');
      await tab.keyboard.press('Escape');
      await tab.evaluate(() => window.grid.focusCell(0, 3));
      await tab.keyboard.press('Enter');
      await tab.fill('.fs-grid-editor input', '2026-12-19');
      assert.deepEqual(await timeTexts(tab, '.fs-grid-editor'), ['Ruhetag'], 'Due on a Saturday');
      await tab.keyboard.press('Escape');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    test(`${fw}: kanban zone, calendar, and timeEditorMessages reach the card editor's time field`, async () => {
      const tab = await open('kanban', fw, '');
      await tab.locator('.fs-kb [role=listitem][tabindex="0"]').first().focus();
      await tab.keyboard.press('Enter');
      assert.deepEqual(await timeTexts(tab, 'dialog[open]'), ['Zone Pacific/Auckland']);
      await tab.fill('dialog[open] input[aria-label="Due"]', '2026-12-19T09:00');
      assert.deepEqual(await timeTexts(tab, 'dialog[open]'), ['Zone Pacific/Auckland', 'Ruhetag']);
      await tab.keyboard.press('Escape');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    test(`${fw}: scheduler timeEditorMessages reach the event editor`, async () => {
      const tab = await open('scheduler', fw, '');
      await tab.locator('.fs-sched-ev[data-surface=time]').first().focus();
      await tab.keyboard.press('F2');
      await tab.waitForSelector('.fs-sched-editor[open]');
      assert.deepEqual(await timeTexts(tab, '.fs-sched-editor[open]'), ['Überall gleich', 'Überall gleich'], 'floating start and end');
      await tab.keyboard.press('Escape');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    test(`${fw}: gantt timeEditorMessages reach the task grid's time cell editor`, async () => {
      const tab = await open('gantt', fw, '');
      await tab.locator('.fs-grid-body [role=row][aria-rowindex="3"] [aria-colindex="2"]').click();
      await tab.keyboard.press('F2');
      assert.deepEqual(await timeTexts(tab, '.fs-grid-editor'), ['Überall gleich']);
      await tab.keyboard.press('Escape');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  // One option changes per step, so each step fails when only that option is missing from the wrapper's recreate list.
  for (const fw of WRAPPERS) {
    test(`${fw}: new kanban zone, calendar, and timeEditorMessages props reach the next card editor, with one board`, async () => {
      const tab = await open('kanban', fw, '');
      const shown = async () => {
        await tab.locator('.fs-kb [role=listitem][tabindex="0"]').first().focus();
        await tab.keyboard.press('Enter');
        await tab.fill('dialog[open] input[aria-label="Due"]', '2026-12-19T09:00');
        const texts = await timeTexts(tab, 'dialog[open]');
        await tab.keyboard.press('Escape');
        return texts;
      };
      const change = async (step) => {
        await tab.evaluate(step);
        await frames(tab);
      };
      assert.deepEqual(await shown(), ['Zone Pacific/Auckland', 'Ruhetag']);
      await change(() => window.demo.time({ zone: 'Asia/Tokyo' }));
      assert.deepEqual(await shown(), ['Zone Asia/Tokyo', 'Ruhetag'], 'zone');
      await change(() => window.demo.time({ timeEditorMessages: { zone: (name) => `In ${name}`, nonWorking: 'Day off' } }));
      assert.deepEqual(await shown(), ['In Asia/Tokyo', 'Day off'], 'timeEditorMessages');
      await change(() => window.demo.time({ calendar: undefined }));
      assert.deepEqual(await shown(), ['In Asia/Tokyo'], 'no calendar, so a Saturday is no day off');
      assert.equal(await tab.$$eval('.fs-kb', (b) => b.length), 1, 'one board');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    test(`${fw}: a new scheduler timeEditorMessages prop reaches the next event editor, with one scheduler`, async () => {
      const tab = await open('scheduler', fw, '');
      const shown = async () => {
        await tab.locator('.fs-sched-ev[data-surface=time]').first().focus();
        await tab.keyboard.press('F2');
        await tab.waitForSelector('.fs-sched-editor[open]');
        const texts = await timeTexts(tab, '.fs-sched-editor[open]');
        await tab.keyboard.press('Escape');
        return texts;
      };
      assert.deepEqual(await shown(), ['Überall gleich', 'Überall gleich']);
      await tab.evaluate(() => window.demo.timeEditorMessages({ floating: 'Floating' }));
      await frames(tab);
      assert.deepEqual(await shown(), ['Floating', 'Floating']);
      assert.equal(await tab.$$eval('.fs-sched', (s) => s.length), 1, 'one scheduler');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });

    test(`${fw}: a new gantt timeEditorMessages prop reaches the next time cell editor, with one gantt`, async () => {
      const tab = await open('gantt', fw, '');
      const shown = async () => {
        await tab.locator('.fs-grid-body [role=row][aria-rowindex="3"] [aria-colindex="2"]').click();
        await tab.keyboard.press('F2');
        const texts = await timeTexts(tab, '.fs-grid-editor');
        await tab.keyboard.press('Escape');
        return texts;
      };
      assert.deepEqual(await shown(), ['Überall gleich']);
      await tab.evaluate(() => window.demo.timeEditorMessages({ floating: 'Floating' }));
      await frames(tab);
      assert.deepEqual(await shown(), ['Floating']);
      assert.equal(await tab.$$eval('.fs-gantt', (g) => g.length), 1, 'one gantt');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

describe('timeline view', { skip }, () => {
  for (const fw of FRAMEWORKS) {
    test(`${fw}: custom Next button name and load error announcement; the rest stays default`, async () => {
      const tab = await open('timeline-view', fw, 'period=1');
      const live = () => tab.locator('.fs-tl [role=status]').textContent();
      await tab.waitForFunction(() => window.server?.settled());
      assert.equal(await live(), '');
      assert.equal(await tab.getByRole('button', { name: 'Previous month', exact: true }).count(), 1, 'default kept');
      await tab.evaluate(() => (window.server.failNext = 2));
      await tab.getByRole('button', { name: 'Weiter month', exact: true }).click();
      await tab.waitForFunction(() => window.server.settled());
      await tab.getByRole('button', { name: 'Weiter month', exact: true }).click();
      await tab.waitForFunction(() => document.querySelector('.fs-tl [role=status]').textContent !== '');
      assert.equal(await live(), 'Nicht geladen: Server unavailable', 'the second Next shows May, which did not load');
      assert.equal(await tab.locator('.fs-tl-load').textContent(), 'Nicht geladen: Server unavailable Retry', 'default Retry kept');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }
});

describe('graph view', { skip }, () => {
  /** The focused element's name, or a node's id, and the live region text. */
  const at = (tab) => tab.evaluate(() => {
    const a = document.activeElement;
    return { focus: a.getAttribute('aria-label') ?? a.dataset.id, said: document.querySelector('.fs-graph [role=status]').textContent };
  });
  for (const fw of [...FRAMEWORKS, ...WRAPPERS]) {
    test(`${fw}: custom zoom announcement, edge names and save announcement; the keyboard help stays default`, async () => {
      const tab = await open('graph', fw, '');
      const help = await tab.$eval('.fs-graph', (e) => document.getElementById(e.getAttribute('aria-describedby')).textContent);
      assert.match(help, /^Arrow keys move to the nearest node in that direction/, 'default kept');
      await tab.focus('.fs-graph');
      const steps = [
        ['-', { focus: 'Task network', said: 'Zoom auf 80%' }, 'the graph root keeps focus'],
        ['ArrowDown', { focus: '0', said: 'Zoom auf 80%' }],
        [']', { focus: 'Node 0 nach Node 1', said: 'Zoom auf 80%' }],
        ['Escape', { focus: '0', said: 'Zoom auf 80%' }],
        ['ArrowDown', { focus: '100', said: 'Zoom auf 80%' }],
        ['[', { focus: 'Node 0 nach Node 100 (up)', said: 'Zoom auf 80%' }],
        ['Escape', { focus: '100', said: 'Zoom auf 80%' }],
        ['End', { focus: '9999', said: 'Zoom auf 80%' }],
        ['[', { focus: 'Node 9998 nach Node 9999', said: 'Zoom auf 80%' }],
        ['[', { focus: 'Node 9899 nach Node 9999 (up)', said: 'Zoom auf 80%' }],
        ['[', { focus: 'Node 0 nach Node 9999', said: 'Zoom auf 80%' }, 'an end mounted by the focus move is named, after a wrapper fills its template'],
        ['k', { focus: 'Node 0 nach Node 9999 (up)', said: 'Gespeichert: Node 0 nach Node 9999 (up)' }, 'an edit announcement from the table'],
      ];
      await tab.evaluate(() => window.store.transact((d) => d.update(9999, (n) => ({ ...n, after: [...n.after, { source: 0 }] }))));
      for (const [key, want, why] of steps) {
        await tab.keyboard.press(key);
        await frames(tab);
        assert.deepEqual(await at(tab), want, `${key}: ${why ?? ''}`);
      }
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  test('vanilla ?pert: custom PERT node values and work lengths', async () => {
    const tab = await open('graph', 'vanilla', 'pert');
    await tab.evaluate(() => window.graph.fit());
    await frames(tab);
    const nodes = await tab.$$eval('.fs-graph-node', (els) => els.map((el) => {
      // The badge and dates shorten the values text and are hidden from the node's name.
      const c = el.cloneNode(true);
      for (const h of c.querySelectorAll('[aria-hidden]')) h.remove();
      return { id: el.dataset.id, text: c.textContent, pert: window.pert.text(el.dataset.id) };
    }));
    assert.equal(nodes.length, 200);
    for (const { id, text, pert } of nodes) {
      assert.equal(text, pert.name + (pert.scheduled ? `Puffer ${pert.totalSlack}, frei ${pert.freeSlack}` : 'nicht geplant'), id);
      if (pert.scheduled) assert.match(`${pert.totalSlack} ${pert.freeSlack}`, /^-?\d+ Min\. -?\d+ Min\.$/, id);
    }
    assert.ok(nodes.some((n) => n.pert.scheduled), 'scheduled nodes shown');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test('vanilla ?pert de-DE: the table alternative, the focused node description and the edge editor buttons take the GRAPH table texts', async () => {
    const tab = await open('graph', 'vanilla', 'pert&locale=de-DE');
    assert.equal(await tab.textContent('.fs-graph-table summary'), 'Datentabelle');
    await tab.click('.fs-graph-table summary');
    await tab.waitForFunction(() => document.querySelector('.fs-graph-table tbody'));
    const table = await tab.evaluate(() => {
      const t = document.querySelector('.fs-graph-table table');
      return { head: [...t.tHead.rows[0].cells].map((c) => c.textContent), ends: [...t.tBodies[0].rows].flatMap((r) => [...r.cells].slice(2).map((c) => c.textContent)).join('\n') };
    });
    assert.deepEqual(table.head, ['Knoten', 'Werte', 'Eingehende Verbindungen', 'Ausgehende Verbindungen']);
    assert.match(table.ends, /, kritisch\)/, 'edge ends name the critical mark in the table word');
    assert.doesNotMatch(table.ends, /critical/);
    await tab.evaluate(() => window.graph.fit());
    await frames(tab);
    const source = await tab.evaluate(() => window.pert.options.fields.edges.read().find((e) => window.store.get(e.target))?.source);
    await tab.$eval(`.fs-graph-node[data-id="${source}"]`, (el) => el.focus());
    await frames(tab);
    const about = await tab.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent);
    assert.match(about, /Verbindungen zu .+\.$/, about);
    await tab.keyboard.press(']');
    await tab.keyboard.press('F2');
    await frames(tab);
    assert.deepEqual(await tab.$$eval('.fs-graph-editor form button', (bs) => bs.map((b) => b.textContent)), ['Speichern', 'Löschen', 'Abbrechen']);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  for (const fw of [...FRAMEWORKS, ...WRAPPERS]) {
    test(`${fw} ?pert: the GRAPH table and ?locale reach the view; edge names put critical in the table's words`, async () => {
      const tab = await open('graph', fw, 'pert&locale=ar-EG');
      await tab.focus('.fs-graph');
      await tab.keyboard.press('-');
      await frames(tab);
      const percent = await tab.evaluate(() => new Intl.NumberFormat('ar-EG', { style: 'percent', maximumFractionDigits: 0 }).format(0.8));
      assert.equal((await at(tab)).said, `Zoom auf ${percent}`);
      await tab.evaluate(() => window.graph.fit());
      await frames(tab);
      const out = await tab.evaluate(() => {
        const edges = window.pert.options.fields.edges.read();
        const critical = (e) => window.pert.options.marks.edge(e.id).includes('critical');
        const source = edges.map((e) => e.source).find((s) => new Set(edges.filter((e) => e.source === s).map(critical)).size === 2);
        return { source, edges: edges.filter((e) => e.source === source && window.store.get(e.target)).map((e) => [e.id, critical(e)]) };
      });
      assert.ok(out.source, 'a node with critical and other outgoing edges');
      await tab.$eval(`.fs-graph-node[data-id="${out.source}"]`, (el) => el.focus());
      for (const [id, critical] of out.edges) {
        await tab.keyboard.press(']');
        await frames(tab);
        const name = await tab.locator('.fs-graph-edge').getAttribute('aria-label');
        assert.match(name, / nach /, id);
        assert.equal(name.endsWith(', kritisch'), critical, `${id}: ${name}`);
      }
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  for (const fw of [...FRAMEWORKS, ...WRAPPERS]) {
    test(`${fw}: a keyboard node move announces from the table with de-DE numbers and saves the position field alone`, async () => {
      const tab = await open('graph', fw, 'locale=de-DE');
      const before = await tab.evaluate(() => JSON.stringify(window.store.get(9999)));
      await tab.focus('.fs-graph');
      const steps = [
        ['Home', '0', ''],
        ['End', '9999', ''],
        ['Enter', '9999', 'Node 9999 wird verschoben, 23.760; 11.880'],
        ['ArrowLeft', '9999', 'Node 9999 wird verschoben, 23.750; 11.880'],
        ['Enter', '9999', 'Node 9999 verschoben nach 23.750; 11.880'],
        ['Enter', '9999', 'Node 9999 wird verschoben, 23.750; 11.880'],
        ['Escape', '9999', 'Verschieben abgebrochen'],
      ];
      for (const [key, focus, said] of steps) {
        await tab.keyboard.press(key);
        await frames(tab);
        assert.deepEqual(await at(tab), { focus, said }, key);
      }
      const after = await tab.evaluate(() => window.store.get(9999));
      assert.deepEqual({ ...JSON.parse(before), x: 23_750 }, after, 'only x changed');
      assert.deepEqual(tab.errors, []);
      await tab.close();
    });
  }

  test('vanilla: locale changes the announced number, and the same keys and edge edits store the same diffs in either locale', async () => {
    const runs = [];
    for (const locale of ['en-US', 'ar-EG']) {
      const tab = await open('graph', 'vanilla', `locale=${locale}`);
      await tab.evaluate(() => {
        window.writes = 0;
        window.diffs = [];
        window.store.subscribe(() => {
          window.writes++;
          window.diffs.push(JSON.stringify(window.store.get(101)));
        });
        window.before = JSON.stringify(window.store.ids().map((id) => window.store.get(id)));
      });
      await tab.focus('.fs-graph');
      const said = [];
      // After Home on node 0: connect 0 -> 101 with the second kind, move it to the next kind, delete it.
      for (const key of ['-', 'ArrowDown', ']', 'Enter', '[', 'Escape', '+', 'End', 'Home', 'l', 'ArrowRight', 'ArrowDown', 'k', 'Enter', ']', ']', ']', 'k', 'Delete']) {
        await tab.keyboard.press(key);
        await frames(tab);
        said.push((await at(tab)).said);
      }
      await tab.evaluate(() => window.graph.fit());
      const after = await tab.evaluate(() => ({ writes: window.writes, diffs: window.diffs, same: JSON.stringify(window.store.ids().map((id) => window.store.get(id))) === window.before, before: window.before }));
      const want = await tab.evaluate((l) => new Intl.NumberFormat(l, { style: 'percent', maximumFractionDigits: 0 }).format(0.8), locale);
      assert.equal(said[0], `Zoom auf ${want}`, `${locale}: the zoom is a ${locale} percent`);
      runs.push({ ...after, said: said[0] });
      assert.deepEqual(tab.errors, []);
      await tab.close();
    }
    assert.notEqual(runs[0].said, runs[1].said, 'ar-EG digits differ from en-US');
    assert.deepEqual(runs.map((r) => [r.writes, r.same]), [[3, true], [3, true]], 'connect, kind and delete write once each and end where they started');
    assert.equal(runs[0].diffs.length, 3);
    assert.deepEqual(runs[1].diffs, runs[0].diffs, 'the same diff in either locale');
    assert.equal(runs[0].before, runs[1].before, 'both locales start from the same records');
  });
});
