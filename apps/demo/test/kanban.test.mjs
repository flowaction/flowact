// Kanban board on kanban.html (10,000 cards, 6 columns, 4 lanes) driven with real pointer and keyboard
// input: moves land in the store and the DOM, refused and cancelled drags leave both alone, announcements
// follow a keyboard drag, outside writes keep focus and selection, and the card editor opens, saves,
// refuses, and cancels. Also the 4x CPU in-cell scroll gate; the first-render budget and axe are
// `pnpm check:demo`'s. Builds the demo into a temp dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { resolvePreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { frameVerdict, stopFrames, watchFrames } from '../../../tools/scroll-frames.mjs';
import { timing, timingGate } from '../../../tools/timing-gate.mjs';

const skip = browserSkip();

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = demoDist();
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/kanban.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(query = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + query);
  await page.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  page.errors = errors;
  return page;
}

const cellSel = (column, lane) => `[role=list][aria-label^="${column}, Team ${lane},"]`;
/** Card ids mounted in a cell, in list order. */
const cellIds = (page, column, lane) =>
  page.$$eval(`${cellSel(column, lane)} .fs-kb-card`, (els) =>
    els.map((e) => [Number(e.getAttribute('aria-posinset')), Number(e.dataset.id)]).sort((a, b) => a[0] - b[0]).map(([, id]) => id));
const record = (page, id) => page.evaluate((id) => window.store.get(id), id);
const card = (page, id) => page.$(`.fs-kb-card[data-id="${id}"]`);
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/**
 * The live region's text with the zero-width space that `announce` of `@flowact/dom` puts on a message said
 * twice in a row (WCAG 4.1.3) taken off: that mark alternates, so only the test that holds the rule,
 * `apps/demo/test/live-region.test.mjs`, reads it.
 */
const live = async (page) => (await page.$eval('.fs-kb [role=status]', (e) => e.textContent)).replaceAll('\u200B', '');

/** Presses on card `id`, moves in steps to (`x`, `y`), and releases unless `release` is false. */
async function drag(page, id, x, y, release = true) {
  const box = await (await card(page, id)).boundingBox();
  await page.mouse.move(box.x + 30, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 30, { steps: 2 });
  await page.mouse.move(x, y, { steps: 8 });
  if (release) await page.mouse.up();
}
/** A point inside the top part of card `id`, which drops in front of it. */
async function frontOf(page, id) {
  const box = await (await card(page, id)).boundingBox();
  return [box.x + 40, box.y + 6];
}

test('at most 100 cards in the DOM', { skip }, async () => {
  const page = await open();
  const cards = await page.$$eval('.fs-kb-card', (e) => e.length);
  assert.ok(cards <= 100, `${cards} cards in the DOM`);
  const offscreen = await page.$$eval('[role=list][aria-label^="Done,"] .fs-kb-card, [role=list][aria-label*=", Team delta,"] .fs-kb-card', (e) => e.length);
  assert.equal(offscreen, 0, 'cells outside the board viewport mount no cards');
  assert.equal(await page.evaluate(() => window.kanban.board.cells.flat().reduce((n, c) => n + c.count, 0)), 10_000);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('pointer drag moves a card to another column and lane, in the store and in the DOM order', { skip }, async () => {
  const page = await open();
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 2), [4501, 4502]);
  await drag(page, 1, ...(await frontOf(page, 4502)));
  assert.equal(await page.$('.fs-kb-ghost').then((h) => h === null), true, 'ghost removed');
  const r = await record(page, 1);
  assert.deepEqual([r.status, r.team], ['ready', 'beta']);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 3), [4501, 1, 4502]);
  assert.ok(!(await cellIds(page, 'Backlog', 'alpha')).includes(1));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a card whose status and rank nest under fields moves through field accessors; the saved record changes only at those paths', { skip }, async () => {
  const page = await open('?shape=nested');
  const before = await record(page, 1);
  await drag(page, 1, ...(await frontOf(page, 4502)));
  const after = await record(page, 1);
  /** Dotted paths where `a` and `b` differ. */
  const diff = (a, b, path = '') =>
    Object.is(a, b) ? [] : a && b && typeof a === 'object' && typeof b === 'object'
      ? [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => diff(a[k], b[k], path ? `${path}.${k}` : k))
      : [path];
  assert.deepEqual(diff(before, after).sort(), ['fields.rank', 'fields.status.name', 'team']);
  assert.deepEqual([after.fields.status.name, after.fields.status.category, after.team], ['ready', 'open', 'beta']);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 3), [4501, 1, 4502]);
  assert.ok(!(await cellIds(page, 'Backlog', 'alpha')).includes(1));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Shift click selects a run in a cell, and dragging one of them moves all three in board order', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await (await card(page, 4)).click({ modifiers: ['Shift'] });
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), [2, 3, 4]);
  assert.deepEqual(await page.$$eval('.fs-kb-card.fs-selected', (els) => els.map((e) => Number(e.dataset.id)).sort((a, b) => a - b)), [2, 3, 4]);
  await drag(page, 3, ...(await frontOf(page, 4501)));
  for (const id of [2, 3, 4]) assert.deepEqual(await record(page, id).then((r) => [r.status, r.team]), ['ready', 'beta'], `card ${id}`);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 4), [2, 3, 4, 4501]);
  await page.close();
});

test('Ctrl click toggles cards across cells into one selection', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await (await card(page, 4001)).click({ modifiers: ['ControlOrMeta'] });
  await (await card(page, 2)).click({ modifiers: ['ControlOrMeta'] });
  await (await card(page, 1001)).click({ modifiers: ['ControlOrMeta'] });
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), [4001, 1001]);
  await page.close();
});

test('a drop into a blocked column snaps back with a visible reason and leaves the store unchanged', { skip }, async () => {
  const page = await open();
  const version = await page.evaluate(() => window.store.version);
  await drag(page, 2, ...(await frontOf(page, 7602)));
  assert.equal(await page.evaluate(() => window.store.version), version);
  assert.equal((await record(page, 2)).status, 'backlog');
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 2), [1, 2], 'card back in place');
  assert.deepEqual((await cellIds(page, 'Review', 'alpha')).slice(0, 2), [7601, 7602]);
  const notice = await page.$eval('.fs-kb-notice', (e) => (e.hidden ? null : e.textContent));
  assert.match(notice ?? '', /Review allows 1200 cards; the move would make 1201/);
  await page.close();
});

test('the words of a card label reach 4.5:1 in every preset, brightness and item color', { skip }, async () => {
  const page = await open();
  const themes = PRESETS.flatMap((p) => ['light', 'dark'].flatMap((mode) => ['standard', 'high'].map((contrast) => [`${p.name} ${mode} ${contrast}`, resolvePreset(p, { mode, contrast })])));
  assert.ok(themes.length > 100, `${themes.length} themes read`);
  // On a small board of its own: a token set on the page restyles all of its cards, 120 times over.
  const low = await page.evaluate((themes) => {
    const board = Object.assign(document.createElement('div'), { className: 'fs-kb' });
    const tag = Object.assign(document.createElement('span'), { className: 'fs-badge fs-kb-tag' });
    board.append(tag);
    document.querySelector('.fs-kb').parentElement.replaceChildren(board);
    const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const light = (color) => {
      pen.fillStyle = color;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const low = [];
    for (const [name, tokens] of themes) {
      board.style.cssText = Object.entries(tokens).map(([k, v]) => `${k}:${v}`).join(';');
      for (const item of Object.keys(tokens).filter((k) => /^--fs-item-[a-z]+$/.test(k) && tokens[k].startsWith('#'))) {
        tag.style.setProperty('--_c', `var(${item})`);
        const { color, backgroundColor } = getComputedStyle(tag);
        const [a, b] = [light(color), light(backgroundColor)].sort((x, y) => y - x);
        const ratio = (a + 0.05) / (b + 0.05);
        if (ratio < 4.5) low.push(`${name} ${item} ${ratio.toFixed(2)}`);
      }
    }
    return low;
  }, themes);
  assert.deepEqual(low, []);
  await page.close();
});

test('Escape cancels a pointer drag mid-way: no placeholder, card back, store unchanged', { skip }, async () => {
  const page = await open();
  const version = await page.evaluate(() => window.store.version);
  await drag(page, 2, ...(await frontOf(page, 4502)), false);
  assert.ok(await page.$('.fs-kb-slot'), 'placeholder shown while dragging');
  assert.ok(!(await cellIds(page, 'Backlog', 'alpha')).includes(2), 'card lifted while dragging');
  await page.keyboard.press('Escape');
  assert.equal(await page.$('.fs-kb-slot').then((h) => h === null), true);
  assert.equal(await page.$('.fs-kb-ghost').then((h) => h === null), true);
  await page.mouse.up();
  assert.equal(await page.evaluate(() => window.store.version), version);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 2), [1, 2]);
  assert.equal(await live(page), 'Move cancelled.');
  await page.close();
});

test('a pointer drag selects no text, whose native scroll would move the cells, also after Escape with the button still down', { skip }, async () => {
  const page = await open();
  // The board's own scroll at an edge the card passed may move the cell a little. With the pointer at rest nothing may.
  const still = async (when) => {
    const { text, before, after } = await page.evaluate(async () => {
      const top = () => document.querySelector('.fs-kb-cell').scrollTop;
      const before = top();
      for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r));
      return { text: String(getSelection()), before, after: top() };
    });
    assert.equal(text, '', `no text selected ${when}`);
    assert.equal(after, before, `the cell stays still ${when}`);
  };
  await drag(page, 2, ...(await frontOf(page, 4502)), false);
  await still('while the card is carried');
  await page.keyboard.press('Escape');
  await still('after Escape, before the release');
  await page.mouse.up();
  await page.close();
});

test('a pointer drag that comes back to where it was pressed, low on the card, writes nothing', { skip }, async () => {
  const page = await open();
  const version = await page.evaluate(() => window.store.version);
  const box = await (await card(page, 2)).boundingBox();
  const at = { x: box.x + 30, y: box.y + box.height - 8 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 6, at.y);
  await page.mouse.move(at.x, at.y);
  await page.mouse.up();
  assert.equal(await page.evaluate(() => window.store.version), version, 'no write');
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3]);
  assert.match(await live(page), /did not move: still at Backlog, Team alpha, position 2 of/);
  await page.close();
});

test('keyboard: Space picks up, arrows move the slot, Space drops, with announcements; undo puts the card back', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Picked up Pick vent supplier, #2 · 1 pts. Backlog, Team alpha, position 2 of 1000. Arrow keys move, Space drops, Escape cancels.');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'fs-kb-slot');
  await page.keyboard.press('ArrowRight');
  assert.equal(await live(page), 'Ready, Team alpha, position 2 of 501.');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  assert.equal(await live(page), 'Ready, Team alpha, position 1 of 501.', 'up from the first slot of the top lane stays');
  await page.keyboard.press('End');
  assert.equal(await live(page), 'Ready, Team alpha, position 501 of 501.');
  await page.keyboard.press('ArrowDown');
  assert.equal(await live(page), 'Ready, Team beta, position 1 of 501.', 'down from the last slot goes to the lane below');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  assert.equal(await live(page), 'Dropped Pick vent supplier, #2 · 1 pts in Ready, Team beta, position 2 of 501.');
  const r = await record(page, 2);
  assert.deepEqual([r.status, r.team], ['ready', 'beta']);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 3), [4501, 2, 4502]);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2', 'focus stays on the moved card');

  await page.keyboard.press('ControlOrMeta+z');
  await frame(page);
  assert.deepEqual([(await record(page, 2)).status, (await record(page, 2)).team], ['backlog', 'alpha'], 'Ctrl/Cmd+Z undid the move');
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 3]);
  assert.ok(!(await cellIds(page, 'Ready', 'beta')).includes(2));
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2', 'focus follows the card back');
  assert.equal(await live(page), 'Undone');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await frame(page);
  assert.deepEqual([(await record(page, 2)).status, (await record(page, 2)).team], ['ready', 'beta'], 'Ctrl/Cmd+Shift+Z redid it');
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 3), [4501, 2, 4502]);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+y');
  await frame(page);
  assert.deepEqual((await cellIds(page, 'Ready', 'beta')).slice(0, 3), [4501, 2, 4502], 'Ctrl/Cmd+Y redid it');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2');
  assert.equal(await live(page), 'Redone');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('keyboard: Escape cancels a pickup and returns focus; a blocked slot is announced before the drop and the drop announces the reason', { skip }, async () => {
  const page = await open();
  const version = await page.evaluate(() => window.store.version);
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  assert.equal(await live(page), 'Move cancelled.');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  assert.match(await live(page), /^Ready, Team alpha, position \d+ of \d+\.$/, 'a warn-only limit at capacity is not announced as blocked');
  await page.keyboard.press('ArrowRight');
  assert.match(await live(page), /^In progress, Team alpha, position \d+ of \d+\. Drop blocked here\. In progress, Team alpha allows 400 cards; the move would make 401\.$/);
  await page.keyboard.press('ArrowRight');
  assert.match(await live(page), /^Review, Team alpha, position \d+ of \d+\. Drop blocked here\. Review allows 1200 cards; the move would make 1201\.$/);
  assert.equal(await page.evaluate(() => window.store.version), version, 'announcing a blocked slot writes nothing');
  await page.keyboard.press('Space');
  assert.match(await live(page), /^Cannot move Pick vent supplier, #2 · 1 pts\. Review allows 1200 cards/);
  assert.equal(await page.evaluate(() => window.store.version), version);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2');
  await page.close();
});

test('a keyboard pickup onto a slot a WIP limit blocks announces the block with the pickup', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await (await card(page, 7601)).click({ modifiers: ['ControlOrMeta'] });
  await page.keyboard.press('Space');
  assert.equal(
    await live(page),
    'Picked up 2 cards. Review, Team alpha, position 1 of 300. Drop blocked here. Review allows 1200 cards; the move would make 1201. Arrow keys move, Space drops, Escape cancels.',
  );
  await page.close();
});

test('a write from elsewhere during a keyboard drag makes the plan stale; the drop re-plans and keeps both writes', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="3"]');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Home');
  const ok = await page.evaluate(() => {
    const { kanban, store } = window;
    // Another writer takes the exact key this drop would get, in the same task as the drop.
    const key = kanban.board.planMove([3], { column: 'ready', lane: 'alpha', index: 0 }).patches[0].patch.order;
    store.transact((d) => d.update(5, { status: 'ready', team: 'alpha', order: key }));
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    return store.get(3).status === 'ready' && store.get(3).order < store.get(5).order;
  });
  assert.ok(ok, 'card 3 placed in front of the other writer\'s card with a distinct key');
  assert.match(await live(page), /^Dropped Order glazing panels/);
  assert.deepEqual((await cellIds(page, 'Ready', 'alpha')).slice(0, 3), [3, 5, 4001]);
  await page.close();
});

test('writes from elsewhere update the board and keep focus and selection on cards that still exist', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await (await card(page, 3)).click({ modifiers: ['ControlOrMeta'] });
  await page.evaluate(() => {
    const { store } = window;
    store.transact((d) => d.update(3, { title: 'Renamed' }));
    store.transact((d) => d.update(1, { status: 'done' }));
    store.transact((d) => d.remove(4));
  });
  await frame(page);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '3');
  assert.match(await page.$eval('.fs-kb-card[data-id="3"]', (e) => e.textContent), /^Renamed/);
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), [2, 3]);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [2, 3, 5]);
  assert.match(await page.$eval('.fs-kb-colhead', (e) => e.textContent), /Backlog3998/);

  await page.evaluate(() => {
    const { kanban, store } = window;
    const plan = kanban.board.planMove([3], { column: 'ready', lane: 'alpha', index: 0 });
    store.transact((d) => plan.patches.forEach((p) => d.update(p.id, p.patch)));
  });
  await frame(page);
  assert.deepEqual((await cellIds(page, 'Ready', 'alpha')).slice(0, 2), [3, 4001]);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '3', 'focus follows the card into its new cell');
  await page.close();
});

test('columns and lanes collapse and expand; headers expose counts and WIP state', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="2"]');
  const headings = await page.$$eval('.fs-kb-colhead [role=heading]', (els) => els.map((e) => e.getAttribute('aria-label')));
  assert.deepEqual(headings.slice(0, 4), ['Backlog, 4000 cards', 'Ready, 2000 of 2000 cards, at limit', 'In progress, 1600 cards, blocked in a lane', 'Review, 1200 of 1200 cards, blocked']);
  await page.click('button[aria-label="Collapse column Ready"]');
  assert.equal(await page.$$eval('[role=list][aria-label^="Ready,"] .fs-kb-card', (e) => e.length), 0);
  assert.equal(await page.getAttribute('button[aria-label="Expand column Ready"]', 'aria-expanded'), 'false');
  // WebKit on macOS does not focus a clicked button; a keyboard user's focus is there.
  await page.focus('button[aria-label="Expand column Ready"]');
  await page.evaluate(() => window.store.transact((d) => d.update(3, { title: 'Renamed' })));
  await frame(page);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Expand column Ready', 'a store change leaves focus on the header button');
  await page.click('button[aria-label="Collapse lane Team alpha"]');
  assert.equal(await page.$(cellSel('Backlog', 'alpha')).then((e) => e.isVisible()), false);
  assert.ok((await cellIds(page, 'Backlog', 'beta')).length > 0);
  await page.click('button[aria-label="Expand lane Team alpha"]');
  await page.click('button[aria-label="Expand column Ready"]');
  assert.deepEqual((await cellIds(page, 'Ready', 'alpha')).slice(0, 2), [4001, 4002]);
  await page.close();
});

test('destroy releases every card view exactly once and removes the board', { skip }, async () => {
  const page = await open();
  await page.$eval(cellSel('Backlog', 'alpha'), (e) => (e.scrollTop = 20_000));
  await frame(page);
  await drag(page, 4001, ...(await frontOf(page, 4502)));
  await page.evaluate(() => {
    window.kanban.destroy();
    window.kanban.destroy();
  });
  const { created, destroyed } = await page.evaluate(() => window.log);
  assert.ok(created > 0);
  assert.equal(destroyed, created);
  assert.equal(await page.$('.fs-kb').then((h) => h === null), true);
  await page.close();
});

test('4x CPU wheel scroll inside a cell: no long task, no slow page frame, the cell viewport always covered', { skip }, async (t) => {
  await timingGate(t, 'kanban cell 4x CPU scroll', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      await context.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      const page = await context.newPage();
      await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.goto(base);
      await page.waitForFunction(() => document.querySelector('.fs-kb-card'));
      const box = await page.$eval(cellSel('Backlog', 'alpha'), (e) => {
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      await watchFrames(page, box.x, box.y);
      await page.evaluate((sel) => {
        window.__blank = 0;
        window.__rec = true;
        const cell = document.querySelector(sel);
        const tick = () => {
          // Every pixel row of the cell's scrollport must fall on a mounted card or the gap right after one.
          const slot = 64;
          const mounted = new Set([...cell.querySelectorAll('.fs-kb-card')].map((e) => Number(e.getAttribute('aria-posinset')) - 1));
          const first = Math.floor(cell.scrollTop / slot);
          const last = Math.floor((cell.scrollTop + cell.clientHeight - 1) / slot);
          for (let i = Math.max(0, first); i <= last && i < 1000; i++) if (!mounted.has(i)) { window.__blank++; break; }
          if (window.__rec) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, cellSel('Backlog', 'alpha'));
      for (let i = 0; i < 60; i++) {
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(500);
      const v = frameVerdict(await stopFrames(page));
      const { blank, top, board } = await page.evaluate((sel) => {
        window.__rec = false;
        return { blank: window.__blank, top: document.querySelector(sel).scrollTop, board: document.querySelector('.fs-kb').scrollTop };
      }, cellSel('Backlog', 'alpha'));
      t.diagnostic(`kanban cell 4x CPU: ${v.frames} frames, p95 ${v.p95.toFixed(1)} ms, max ${v.max.toFixed(1)} ms, long tasks ${v.longTasks}, host stalls ${JSON.stringify(v.stalls)}, blank ${blank}, scrolled ${top}px`);
      assert.ok(top >= 15_000, `scrolled ${top}`);
      assert.equal(board, 0, 'the wheel scrolls the cell, not the board');
      timing.equal(v.longTasks, 0, 'long tasks');
      timing.deepEqual(v.ours, [], 'frames over 50 ms with page work over 50 ms');
      timing.ok(v.stalls.length <= 1, `host stalls ${JSON.stringify(v.stalls)}`);
      assert.equal(blank, 0, 'blank frames');
    } finally {
      await context.close();
    }
  });
});

const takeEvents = (page) => page.evaluate(() => window.events.splice(0));
/** Marks the board root, the first column header, and the first column's Team alpha cell, to check later that they were kept. */
const markKept = (page) =>
  page.evaluate(() => {
    window.__kept = [document.querySelector('.fs-kb'), document.querySelector('.fs-kb-colhead'), document.querySelector('[role=list][aria-label*=", Team alpha,"]')];
  });
const keptCount = (page) =>
  page.evaluate(() => ({ roots: document.querySelectorAll('.fs-kb').length, kept: window.__kept.filter((e) => e.isConnected).length }));
const withoutFocus = (events) => events.filter(([name]) => name !== 'focusChange');

test('setColumns renames, reorders, and changes WIP in place: root and cells kept, scroll, focus, and selection kept, no events', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await (await card(page, 3)).click({ modifiers: ['ControlOrMeta'] });
  await page.$eval(cellSel('Backlog', 'beta'), (e) => (e.scrollTop = 640));
  await frame(page);
  await markKept(page);
  const left = await page.$eval(cellSel('Backlog', 'alpha'), (e) => e.getBoundingClientRect().left);
  await takeEvents(page);
  await page.evaluate(() => {
    const [backlog, ...rest] = window.columns.filter((c) => c.id !== 'testing');
    const review = { id: 'review', label: 'Review', limit: { max: 5000 } };
    window.kanban.setColumns([{ id: 'triage', label: 'Triage' }, { ...backlog, label: 'Inbox' }, ...rest.map((c) => (c.id === 'review' ? review : c))]);
  });
  assert.deepEqual(await keptCount(page), { roots: 1, kept: 3 }, 'root, header, and cell elements kept');
  assert.deepEqual(await page.$$eval('.fs-kb-colhead .fs-kb-label', (els) => els.map((e) => e.textContent)), ['Triage', 'Inbox', 'Ready', 'In progress', 'Review', 'Done', 'testing']);
  assert.equal(await page.$eval(cellSel('Inbox', 'alpha'), (e) => e.getBoundingClientRect().left), left, 'the first cell in view stays where it was');
  assert.equal(await page.$eval(cellSel('Inbox', 'beta'), (e) => e.scrollTop), 640);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '3');
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), [2, 3]);
  assert.deepEqual(await takeEvents(page), [], 'a setter reports nothing it was asked to do');
  assert.equal(await page.$eval('.fs-kb-colhead [role=heading][aria-label^="Review,"]', (e) => e.getAttribute('aria-label')), 'Review, 1200 of 5000 cards');

  await drag(page, 4, ...(await frontOf(page, 7602)));
  assert.equal((await record(page, 4)).status, 'review', 'the new limit no longer blocks the drop');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('setLanes relabels and reorders lanes in place and keeps focus and selection', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await page.$eval(cellSel('Ready', 'beta'), (e) => (e.scrollTop = 640));
  await frame(page);
  await markKept(page);
  await takeEvents(page);
  await page.evaluate(() => window.kanban.setLanes(['beta', 'alpha', 'gamma', 'delta'].map((t) => ({ id: t, label: `Team ${t}${t === 'alpha' ? ' one' : ''}` }))));
  assert.deepEqual(await keptCount(page), { roots: 1, kept: 3 });
  assert.deepEqual(await page.$$eval('.fs-kb-lanehead .fs-kb-label', (els) => els.map((e) => e.textContent)), ['Team beta', 'Team alpha one', 'Team gamma', 'Team delta']);
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha one')).slice(0, 3), [1, 2, 3]);
  assert.equal(await page.$eval(cellSel('Ready', 'beta'), (e) => e.scrollTop), 640, 'a cell moved in the DOM keeps its scroll');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2', 'focus survives its cell moving in the DOM');
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), [2]);
  assert.deepEqual(await takeEvents(page), []);
  await page.focus('button[aria-label="Collapse lane Team gamma"]');
  await page.evaluate(() => window.kanban.setLanes(['gamma', 'beta', 'alpha', 'delta'].map((t) => ({ id: t, label: `Team ${t}` }))));
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Collapse lane Team gamma', 'a moved header button keeps focus');
  await page.close();
});

test('setFilter hides cards in place, drops them from the selection, and moves focus off them, reporting each change once', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await (await card(page, 4)).click({ modifiers: ['Shift'] });
  await page.focus('.fs-kb-card[data-id="3"]');
  await markKept(page);
  await takeEvents(page);
  await page.evaluate(() => window.kanban.setFilter((t) => t.id !== 3 && t.id !== 4));
  assert.deepEqual(await keptCount(page), { roots: 1, kept: 3 });
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 3), [1, 2, 5]);
  assert.match(await page.$eval('.fs-kb-colhead [role=heading]', (e) => e.getAttribute('aria-label')), /^Backlog, 4000 cards/, 'hidden cards still count');
  assert.deepEqual(await page.evaluate(() => window.kanban.getSelection()), [2]);
  assert.deepEqual(await takeEvents(page), [['selectionChange', { ids: [2] }], ['focusChange', { id: 5 }]]);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '5', 'focus moves to the next card still shown');
  await page.evaluate(() => window.kanban.setFilter(undefined));
  assert.deepEqual((await cellIds(page, 'Backlog', 'alpha')).slice(0, 4), [1, 2, 3, 4]);
  assert.deepEqual(await takeEvents(page), [], 'clearing the filter does not grow the selection back');
  await page.close();
});

test('setCardHeight resizes cards and cells in place and keeps the top card of each cell', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await page.$eval(cellSel('Ready', 'alpha'), (e) => (e.scrollTop = 6400));
  await frame(page);
  await markKept(page);
  const topCard = () =>
    page.$eval(cellSel('Ready', 'alpha'), (cell) => {
      const r = cell.getBoundingClientRect();
      return Number(document.elementFromPoint(r.left + 40, r.top + 20)?.closest('.fs-kb-card')?.dataset.id);
    });
  assert.equal(await topCard(), 4101);
  await page.evaluate(() => window.kanban.setCardHeight(40));
  await frame(page);
  assert.deepEqual(await keptCount(page), { roots: 1, kept: 3 });
  assert.equal(await topCard(), 4101);
  assert.equal(await page.$eval(cellSel('Ready', 'alpha'), (e) => e.offsetHeight), 4 * 48 + 8);
  assert.deepEqual([...new Set(await page.$$eval('.fs-kb-card', (els) => els.map((e) => e.offsetHeight)))], [40]);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2');
  await page.close();
});

test('collapse state: setCollapsed and isCollapsed are silent, each header click reports one collapseChange', { skip }, async () => {
  const page = await open();
  await takeEvents(page);
  await page.evaluate(() => window.kanban.setCollapsed('column', 'ready', true));
  assert.equal(await page.evaluate(() => window.kanban.isCollapsed('column', 'ready')), true);
  assert.equal(await page.getAttribute('button[aria-label="Expand column Ready"]', 'aria-expanded'), 'false');
  assert.equal(await page.$$eval('[role=list][aria-label^="Ready,"] .fs-kb-card', (e) => e.length), 0);
  assert.deepEqual(await takeEvents(page), []);
  await page.click('button[aria-label="Expand column Ready"]');
  await page.click('button[aria-label="Collapse lane Team beta"]');
  assert.deepEqual(await takeEvents(page), [
    ['collapseChange', { kind: 'column', id: 'ready', collapsed: false }],
    ['collapseChange', { kind: 'lane', id: 'beta', collapsed: true }],
  ]);
  assert.deepEqual(await page.evaluate(() => [window.kanban.isCollapsed('column', 'ready'), window.kanban.isCollapsed('lane', 'beta')]), [false, true]);
  await page.close();
});

test('selection and focus events fire once per gesture with the new value, and not when nothing changed', { skip }, async () => {
  const page = await open();
  await takeEvents(page);
  await (await card(page, 2)).click();
  assert.deepEqual(await takeEvents(page), [['focusChange', { id: 2 }], ['selectionChange', { ids: [2] }]]);
  await (await card(page, 2)).click();
  assert.deepEqual(await takeEvents(page), [], 'clicking the only selected card again changes nothing');
  await (await card(page, 3)).click({ modifiers: ['ControlOrMeta'] });
  assert.deepEqual(await takeEvents(page), [['focusChange', { id: 3 }], ['selectionChange', { ids: [2, 3] }]]);
  await page.keyboard.press('ControlOrMeta+Space');
  assert.deepEqual(await takeEvents(page), [['selectionChange', { ids: [2] }]]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await takeEvents(page), [['focusChange', { id: 4 }], ['focusChange', { id: 4004 }]]);
  await page.evaluate(() => window.store.transact((d) => d.remove(2)));
  await frame(page);
  assert.deepEqual(await takeEvents(page), [['selectionChange', { ids: [] }]], 'a store write that removes a selected card reports it');
  await page.close();
});

test('pointer drags report dragStart, then exactly one of move, moveRefused, or dragCancel with ids, origins, and target', { skip }, async () => {
  const page = await open();
  await (await card(page, 2)).click();
  await (await card(page, 4)).click({ modifiers: ['Shift'] });
  await takeEvents(page);
  await drag(page, 3, ...(await frontOf(page, 4502)));
  assert.deepEqual(withoutFocus(await takeEvents(page)), [
    ['dragStart', { ids: [2, 3, 4], via: 'pointer' }],
    ['move', { ids: [2, 3, 4], via: 'pointer', from: [1, 2, 3].map((index) => ({ column: 'backlog', lane: 'alpha', index })), to: { column: 'ready', lane: 'beta', index: 1 } }],
  ]);

  await drag(page, 1, ...(await frontOf(page, 7602)));
  assert.deepEqual(withoutFocus(await takeEvents(page)), [
    ['dragStart', { ids: [1], via: 'pointer' }],
    ['moveRefused', {
      ids: [1], via: 'pointer', to: { column: 'review', lane: 'alpha', index: 1 },
      refusal: { reason: 'wip', scope: 'column', column: 'review', lane: 'alpha', limit: 1200, count: 1201 },
    }],
  ]);

  await drag(page, 1, ...(await frontOf(page, 4503)), false);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.deepEqual(withoutFocus(await takeEvents(page)), [['dragStart', { ids: [1], via: 'pointer' }], ['dragCancel', { ids: [1], via: 'pointer' }]]);

  const box = await (await card(page, 1)).boundingBox();
  await page.mouse.move(box.x + 30, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 32, box.y + 21);
  await page.mouse.up();
  assert.deepEqual(withoutFocus(await takeEvents(page)), [['selectionChange', { ids: [1] }]], 'a press under the drag threshold is a click, not a drag');
  await page.close();
});

test('keyboard drags report dragStart, then move or dragCancel; a structure change mid-drag cancels it', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="2"]');
  await takeEvents(page);
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  assert.deepEqual(await takeEvents(page), [
    ['dragStart', { ids: [2], via: 'keyboard' }],
    ['dragCancel', { ids: [2], via: 'keyboard' }],
    ['dragStart', { ids: [2], via: 'keyboard' }],
    ['move', { ids: [2], via: 'keyboard', from: [{ column: 'backlog', lane: 'alpha', index: 1 }], to: { column: 'ready', lane: 'alpha', index: 1 } }],
  ]);
  await page.keyboard.press('Space');
  await page.evaluate(() => window.kanban.setColumns(window.columns.slice(1)));
  assert.deepEqual(await takeEvents(page), [['dragStart', { ids: [2], via: 'keyboard' }], ['dragCancel', { ids: [2], via: 'keyboard' }]]);
  assert.equal(await page.$('.fs-kb-slot').then((h) => h === null), true);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2', 'focus returns to the card');
  await page.close();
});

test('on() subscribers run after the option callback and stop after unsubscribe', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => {
    window.seen = [];
    window.off = [
      window.kanban.on('selectionChange', (e) => window.seen.push(['a', e.ids, window.events.length])),
      window.kanban.on('selectionChange', (e) => window.seen.push(['b', e.ids])),
      window.kanban.on('move', (e) => window.seen.push(['move', e.ids])),
    ];
  });
  await takeEvents(page);
  await (await card(page, 2)).click();
  await page.evaluate(() => window.off[0]());
  await (await card(page, 3)).click();
  await drag(page, 3, ...(await frontOf(page, 4502)));
  await page.evaluate(() => window.off.forEach((f) => f()));
  await (await card(page, 5)).click();
  assert.deepEqual(await page.evaluate(() => window.seen), [['a', [2], 2], ['b', [2]], ['b', [3]], ['move', [3]]]);
  assert.equal((await takeEvents(page)).filter(([name]) => name === 'selectionChange').length, 3, 'the option callback keeps firing');
  await page.close();
});

test('scrollToCard and focusCard bring a card into view in its cell and the board; focusCard reports no event', { skip }, async () => {
  const page = await open();
  const inView = (id) =>
    page.evaluate((id) => {
      const e = document.querySelector(`.fs-kb-card[data-id="${id}"]`);
      if (!e) return false;
      const r = e.getBoundingClientRect();
      const c = e.closest('.fs-kb-cell').getBoundingClientRect();
      const b = document.querySelector('.fs-kb').getBoundingClientRect();
      const head = document.querySelector('.fs-kb-colhead').getBoundingClientRect().bottom;
      return r.top >= c.top && r.bottom <= c.bottom && r.top >= head && r.bottom <= b.bottom && r.left >= b.left && r.right <= b.right;
    }, id);
  assert.equal(await page.evaluate(() => window.kanban.scrollToCard(990)), true);
  assert.ok(await inView(990), 'deep in a cell');
  const far = await page.evaluate(() => window.kanban.board.cell('done', 'delta').ids[5]);
  await takeEvents(page);
  assert.equal(await page.evaluate((id) => window.kanban.focusCard(id), far), true);
  assert.ok(await inView(far), 'in a cell outside the board viewport');
  assert.equal(await page.evaluate(() => Number(document.activeElement.dataset.id)), far);
  assert.deepEqual(await takeEvents(page), []);
  await page.keyboard.press('ArrowDown');
  assert.deepEqual(await takeEvents(page), [['focusChange', { id: far + 1 }]], 'keyboard moves on from the focused card');
  await page.evaluate(() => window.kanban.setCollapsed('column', 'ready', true));
  assert.deepEqual(await page.evaluate(() => [window.kanban.scrollToCard(4001), window.kanban.focusCard(4001), window.kanban.scrollToCard(-1)]), [false, false, false]);
  await page.close();
});

test('a throwing listener is reported and stops neither the other listeners nor the drag events', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => {
    window.seen = [];
    window.reported = [];
    window.addEventListener('error', (e) => window.reported.push(e.error?.message));
    for (const name of ['selectionChange', 'dragStart', 'dragCancel']) {
      window.kanban.on(name, () => {
        throw new Error(`${name} listener`);
      });
      window.kanban.on(name, () => window.seen.push(name));
    }
  });
  await (await card(page, 2)).click();
  await page.keyboard.press('Space');
  await takeEvents(page);
  await page.evaluate(() => window.store.transact((d) => d.remove(2)));
  await frame(page);
  assert.deepEqual(withoutFocus(await takeEvents(page)), [['selectionChange', { ids: [] }], ['dragCancel', { ids: [2], via: 'keyboard' }]], 'the drag that lost its card ends');
  assert.deepEqual(await page.evaluate(() => window.seen), ['selectionChange', 'dragStart', 'selectionChange', 'dragCancel']);
  assert.deepEqual(await page.evaluate(() => window.reported), ['selectionChange listener', 'dragStart listener', 'selectionChange listener', 'dragCancel listener']);
  await page.close();
});

test('a hidden or removed focused card passes focus to the nearest card in its column, else to its cell or header, and one card stays tabbable', { skip }, async () => {
  const page = await open();
  const active = () => page.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.getAttribute('aria-label'));
  const tabStops = () => page.$$eval('.fs-kb [tabindex="0"]', (els) => els.map((e) => e.dataset.id));
  const write = async (fn) => {
    await page.evaluate(fn);
    await frame(page);
  };
  await page.focus('.fs-kb-card[data-id="5"]');
  await takeEvents(page);
  await write(() => window.store.transact((d) => d.remove(5)));
  assert.equal(await active(), '6', 'the next card of the cell');
  assert.deepEqual(await takeEvents(page), [['focusChange', { id: 6 }]]);
  await page.evaluate(() => window.kanban.focusCard(1000));
  await write(() => window.store.transact((d) => d.remove(1000)));
  assert.equal(await active(), '999', 'the previous card when it was the last');
  await page.evaluate(() => window.kanban.setFilter((t) => !(t.status === 'backlog' && t.team === 'alpha')));
  assert.equal(await active(), '1001', 'the first card of the lane below when its cell is empty');
  assert.deepEqual(await tabStops(), ['1001']);
  await takeEvents(page);
  await page.evaluate(() => window.kanban.setFilter((t) => t.status !== 'backlog'));
  assert.match(await active(), /^Backlog, Team beta,/, 'its cell when the column shows no card');
  assert.deepEqual(await takeEvents(page), [['focusChange', { id: null }]]);
  assert.deepEqual(await tabStops(), ['4001'], 'the first shown card holds the tab stop');

  await page.evaluate(() => window.kanban.focusCard(6401));
  await page.evaluate(() => window.kanban.setCollapsed('lane', 'beta', true));
  assert.equal(await active(), '6801', 'a collapsed lane passes focus to the lane below');
  await page.evaluate(() => window.kanban.setCollapsed('column', 'doing', true));
  assert.equal(await active(), 'Expand column In progress', 'a collapsed column passes focus to its header button');
  assert.equal((await tabStops()).length, 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

const activeName = (page) => page.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.getAttribute('aria-label'));

test('a board that shows no card keeps its first open cell in the tab order, and Tab reaches it; axe stays clean', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => window.kanban.setFilter(() => false));
  const tabStops = await page.$$eval('.fs-kb [role=list][tabindex="0"], .fs-kb .fs-kb-card[tabindex="0"]', (els) => els.map((e) => e.getAttribute('aria-label')));
  assert.equal(tabStops.length, 1, 'one tab stop in the card area');
  assert.match(tabStops[0], /^Backlog, Team alpha,/);
  await page.focus('button[aria-label="Collapse lane Team alpha"]');
  await page.keyboard.press('Tab');
  assert.match(await activeName(page), /^Backlog, Team alpha,/, 'Tab moves from the lane header into its first cell');
  await page.evaluate(() => window.kanban.setCollapsed('column', 'backlog', true));
  assert.match(await page.$eval('.fs-kb [role=list][tabindex="0"]', (e) => e.getAttribute('aria-label')), /^Ready, Team alpha,/, 'a collapsed column passes the tab stop on');
  await page.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const violations = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(violations, []);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('arrow keys in an empty cell move focus to the nearest card or open cell in that direction', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="5"]');
  await page.evaluate(() => window.kanban.setFilter((t) => t.status !== 'backlog'));
  assert.match(await activeName(page), /^Backlog, Team alpha,/);
  await page.keyboard.press('ArrowUp');
  assert.match(await activeName(page), /^Backlog, Team alpha,/, 'nothing above: focus stays');
  await page.keyboard.press('ArrowDown');
  assert.match(await activeName(page), /^Backlog, Team beta,/, 'the empty cell of the lane below');
  await takeEvents(page);
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeName(page), '4501', 'the first card of the column to the right');
  assert.deepEqual(await takeEvents(page), [['focusChange', { id: 4501 }]]);
  await page.evaluate(() => window.kanban.setFilter(() => false));
  await page.focus('.fs-kb [role=list][tabindex="0"]');
  await page.keyboard.press('ArrowRight');
  assert.match(await activeName(page), /^Ready, Team alpha,/, 'on an empty board, the cell to the right');
  await page.keyboard.press('ArrowDown');
  assert.match(await activeName(page), /^Ready, Team beta,/, 'on an empty board, the cell below');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('arrow keys from a card stop on an empty open cell in that direction; up and down inside a cell still move between cards', { skip }, async () => {
  const page = await open();
  const tabStops = () => page.$$eval('.fs-kb [tabindex="0"]', (els) => els.map((e) => e.dataset.id ?? e.getAttribute('aria-label')));
  await page.evaluate(() => window.kanban.setFilter((t) => !(t.status === 'ready' && t.team === 'alpha') && !(t.status === 'backlog' && t.team === 'beta')));
  await page.focus('.fs-kb-card[data-id="5"]');
  await page.keyboard.press('ArrowDown');
  assert.equal(await activeName(page), '6');
  await page.keyboard.press('ArrowUp');
  assert.equal(await activeName(page), '5');
  await page.keyboard.press('ArrowRight');
  assert.match(await activeName(page), /^Ready, Team alpha,/, 'the empty cell to the right');
  assert.deepEqual(await tabStops(), ['5'], 'one tab stop, kept by the card focus left');
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeName(page), '6001', 'on from the empty cell to the first card to the right');
  await page.keyboard.press('ArrowLeft');
  assert.match(await activeName(page), /^Ready, Team alpha,/, 'the empty cell to the left');
  await page.evaluate(() => window.kanban.focusCard(1000));
  await page.keyboard.press('ArrowDown');
  assert.match(await activeName(page), /^Backlog, Team beta,/, 'the empty cell of the lane below');
  assert.deepEqual(await tabStops(), ['1000']);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('cell names count the cards the cell shows, with the total when the filter hides some', { skip }, async () => {
  const page = await open();
  const name = (column, lane) => page.getAttribute(cellSel(column, lane), 'aria-label');
  assert.equal(await name('Backlog', 'alpha'), 'Backlog, Team alpha, 1000 cards');
  assert.equal(await name('In progress', 'alpha'), 'In progress, Team alpha, 400 of 400 cards, at limit');
  await page.evaluate(() => window.kanban.setFilter((t) => t.id !== 3));
  assert.equal(await name('Backlog', 'alpha'), 'Backlog, Team alpha, 999 of 1000 cards shown');
  await page.evaluate(() => window.kanban.setFilter(() => false));
  assert.equal(await name('Backlog', 'alpha'), 'Backlog, Team alpha, 0 of 1000 cards shown');
  assert.equal(await name('In progress', 'alpha'), 'In progress, Team alpha, 0 of 400 cards shown, limit 400, at limit');
  await page.evaluate(() => window.kanban.setFilter(undefined));
  assert.equal(await name('Backlog', 'alpha'), 'Backlog, Team alpha, 1000 cards');
  await page.close();
});

const axeViolations = async (page) => {
  await page.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
};
// A boolean, not the ElementHandle: a failed assert on a handle formats Playwright's object graph and ran node out of memory.
const dialog = (page) => page.$('dialog[open]').then((h) => h !== null);
const focused = (page) => page.evaluate(() => document.activeElement.dataset.id ?? document.activeElement.getAttribute('name'));

test('Enter opens the card editor as a modal dialog; Save writes one undoable transaction and returns focus to the card', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Enter');
  assert.ok(await dialog(page), 'Enter opens a dialog');
  assert.equal(await page.$eval('dialog[open]', (d) => d.matches(':modal')), true);
  assert.equal(await page.$eval('dialog[open]', (d) => document.getElementById(d.getAttribute('aria-labelledby')).textContent), 'Edit Pick vent supplier, #2 · 1 pts');
  assert.deepEqual(await page.$$eval('dialog[open] label > span', (ls) => ls.map((l) => l.textContent)), ['Title', 'Points', 'Status', 'Team']);
  assert.equal(await focused(page), 'title', 'focus moves to the first field');
  assert.equal(await page.inputValue('dialog[open] [name=title]'), 'Pick vent supplier');
  assert.deepEqual(await axeViolations(page), [], 'axe with the editor open');

  const version = await page.evaluate(() => window.store.version);
  await page.fill('dialog[open] [name=title]', 'Renamed');
  await page.fill('dialog[open] [name=points]', '9');
  await page.keyboard.press('Enter');
  assert.equal(await dialog(page), false, 'Enter in a field saves and closes');
  const r = await record(page, 2);
  assert.deepEqual([r.title, r.points, r.team], ['Renamed', 9, 'alpha']);
  assert.equal(await page.evaluate(() => window.store.version), version + 1, 'one transaction');
  assert.equal(await focused(page), '2', 'focus returns to the card');
  assert.equal(await page.$eval('.fs-kb-card[data-id="2"]', (e) => e.textContent), 'Renamed#2 · 9 pts');

  await page.keyboard.press('Enter');
  await page.fill('dialog[open] [name=title]', 'Draft');
  await page.keyboard.press('ControlOrMeta+z');
  assert.equal((await record(page, 2)).title, 'Renamed', 'Ctrl/Cmd+Z in the open editor leaves the store alone');
  assert.equal(await page.evaluate(() => window.store.version), version + 1);
  await page.keyboard.press('Escape');
  assert.equal(await focused(page), '2');

  await page.keyboard.press('ControlOrMeta+z');
  await frame(page);
  const back = await record(page, 2);
  assert.deepEqual([back.title, back.points], ['Pick vent supplier', 1], 'one undo restores every field');
  assert.equal(await page.$eval('.fs-kb-card[data-id="2"]', (e) => e.textContent), 'Pick vent supplier#2 · 1 pts');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Escape and Cancel close the editor without a write and return focus; double click opens it; a removed card discards it', { skip }, async () => {
  const page = await open();
  const version = await page.evaluate(() => window.store.version);
  await page.focus('.fs-kb-card[data-id="3"]');
  await page.keyboard.press('Enter');
  await page.fill('dialog[open] [name=title]', 'Not saved');
  await page.keyboard.press('Escape');
  assert.equal(await dialog(page), false, 'Escape closes the editor');
  assert.equal(await focused(page), '3', 'Escape returns focus to the card');
  assert.equal(await page.evaluate(() => window.store.version), version);

  await (await card(page, 4)).dblclick();
  assert.ok(await dialog(page), 'double click opens the editor');
  assert.equal(await page.inputValue('dialog[open] [name=title]'), 'Site safety walk');
  await page.click('dialog[open] button:text-is("Cancel")');
  assert.equal(await dialog(page), false);
  assert.equal(await focused(page), '4', 'Cancel returns focus to the card');
  assert.equal(await page.evaluate(() => window.store.version), version);
  assert.equal((await record(page, 3)).title, 'Order glazing panels');

  await page.keyboard.press('Enter');
  assert.ok(await dialog(page), 'Enter opens the editor again');
  await page.evaluate(() => window.store.transact((d) => d.remove(4)));
  await frame(page);
  assert.equal(await dialog(page), false, 'the editor of a removed card closes');
  assert.equal(await focused(page), '5', 'focus passes to the next card in the column');
  assert.equal(await live(page), 'Edit discarded: the card was removed.');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a refused draft keeps the editor open with the reason on the field: a blocking lane limit, a native number check, and a field validate', { skip }, async () => {
  const page = await open();
  await page.evaluate(() => window.kanban.focusCard(6001));
  await page.keyboard.press('Enter');
  const version = await page.evaluate(() => window.store.version);
  await page.selectOption('dialog[open] [name=team]', { label: 'Team beta' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok(await dialog(page), 'a refused draft keeps the editor open');
  assert.equal(await page.$eval('dialog[open] [role=alert]', (e) => e.textContent), 'Team: In progress, Team beta allows 400 cards; the move would make 401.');
  assert.equal(await page.$eval('dialog[open] [name=team]', (e) => e.getAttribute('aria-invalid')), 'true');
  assert.equal(await focused(page), 'team', 'focus moves to the refused field');
  assert.equal(await page.evaluate(() => window.store.version), version, 'nothing written');

  await page.selectOption('dialog[open] [name=team]', { label: 'Team alpha' });
  await page.focus('dialog[open] [name=points]');
  await page.keyboard.press('ControlOrMeta+A');
  // 1e, not 1-: every browser keeps 1e as bad input, where WebKit drops the trailing minus and reads 1.
  await page.keyboard.type('1e');
  await page.keyboard.press('Enter');
  assert.ok(await dialog(page));
  assert.notEqual(await page.$eval('dialog[open] [role=alert]', (e) => e.textContent), '');
  assert.equal(await page.$eval('dialog[open] [name=team]', (e) => e.hasAttribute('aria-invalid')), false, 'the earlier mark is cleared');
  assert.equal(await page.$eval('dialog[open] [name=points]', (e) => e.getAttribute('aria-invalid')), 'true');
  assert.equal(await focused(page), 'points');
  assert.equal(await page.evaluate(() => window.store.version), version);

  await page.fill('dialog[open] [name=points]', '5');
  await page.fill('dialog[open] [name=title]', ' ');
  await page.keyboard.press('Enter');
  assert.equal(await page.$eval('dialog[open] [role=alert]', (e) => e.textContent), 'Title: enter a title.');
  assert.equal(await focused(page), 'title');
  assert.equal(await page.evaluate(() => window.store.version), version);

  await page.fill('dialog[open] [name=title]', 'Backlog grooming 143');
  await page.keyboard.press('Enter');
  assert.equal(await dialog(page), false);
  assert.equal((await record(page, 6001)).points, 5);
  assert.equal(await focused(page), '6001');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a custom editor factory replaces the default editor and is destroyed once per open', { skip }, async () => {
  const page = await open('?editor=custom');
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.$$eval('dialog[open] [name]', (els) => els.map((e) => `${e.localName} ${e.name}`)), ['textarea title'], 'only the custom control');
  assert.equal(await focused(page), 'title');
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('  Custom title  ');
  await page.click('dialog[open] button:text-is("Save")');
  assert.equal(await dialog(page), false);
  assert.equal((await record(page, 2)).title, 'Custom title', 'the custom read() is written');
  assert.equal(await page.evaluate(() => window.editorLog.destroyed), 1);
  await page.keyboard.press('Enter');
  assert.ok(await dialog(page), 'Enter opens the editor again');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.editorLog.destroyed), 2);
  assert.equal(await focused(page), '2');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a save writes only the fields the editor changed, so an outside write to another field survives', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Enter');
  assert.equal(await page.inputValue('dialog[open] [name=points]'), '7');
  await page.evaluate(() => window.store.transact((d) => d.update(1, { points: 99 })));
  await frame(page);
  await page.fill('dialog[open] [name=title]', 'Edited');
  await page.keyboard.press('Enter');
  assert.equal(await dialog(page), false);
  const r = await record(page, 1);
  assert.deepEqual([r.title, r.points], ['Edited', 99], 'the outside points write survives the save');

  await page.keyboard.press('Enter');
  await page.evaluate(() => window.store.transact((d) => d.update(1, { title: 'Outside' })));
  await page.fill('dialog[open] [name=title]', 'Mine');
  await page.keyboard.press('Enter');
  assert.equal((await record(page, 1)).title, 'Mine', 'the same field: the save, written last, wins');

  const version = await page.evaluate(() => window.store.version);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  assert.equal(await dialog(page), false);
  assert.equal(await page.evaluate(() => window.store.version), version, 'a save with no change writes nothing');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a save that changes the column field is refused like a drop when a blocking WIP limit would be passed', { skip }, async () => {
  const page = await open();
  await page.focus('.fs-kb-card[data-id="2"]');
  await page.keyboard.press('Enter');
  const version = await page.evaluate(() => window.store.version);
  await page.selectOption('dialog[open] [name=status]', { label: 'Review' });
  await page.click('dialog[open] button:text-is("Save")');
  assert.ok(await dialog(page), 'a refused save keeps the editor open');
  assert.equal(await page.$eval('dialog[open] [role=alert]', (e) => e.textContent), 'Status: Review allows 1200 cards; the move would make 1201.');
  assert.equal(await page.$eval('dialog[open] [name=status]', (e) => e.getAttribute('aria-invalid')), 'true');
  assert.equal(await focused(page), 'status');
  assert.equal(await page.evaluate(() => window.store.version), version, 'nothing written');

  await page.selectOption('dialog[open] [name=status]', { label: 'Ready' });
  // Enter on a <select> submits nothing (no implicit submission), so save with the button.
  await page.click('dialog[open] button:text-is("Save")');
  assert.equal(await dialog(page), false, 'a warn limit lets the save through');
  assert.equal((await record(page, 2)).status, 'ready');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('when the edited card is hidden while the editor is open, Save and Escape put focus on the board tab stop', { skip }, async () => {
  const page = await open();
  const onTabStop = () => page.evaluate(() => document.activeElement === document.querySelector('.fs-kb [role=list][tabindex="0"], .fs-kb .fs-kb-card[tabindex="0"]'));
  for (const close of ['Enter', 'Escape']) {
    await page.evaluate(() => window.kanban.setFilter(undefined));
    await page.focus('.fs-kb-card[data-id="2"]');
    await page.keyboard.press('Enter');
    await page.fill('dialog[open] [name=title]', `Closed by ${close}`);
    await page.evaluate(() => window.kanban.setFilter(() => false));
    await frame(page);
    await page.keyboard.press(close);
    assert.equal(await dialog(page), false);
    assert.equal(await onTabStop(), true, `${close}: focus is on the board tab stop`);
    assert.match(await activeName(page), /^Backlog, Team alpha,/);
  }
  assert.deepEqual(page.errors, []);
  await page.close();
});

/** Relation marker of each card as [role, name], null for a card without one. */
const markers = (page, ids) =>
  page.evaluate(
    (ids) =>
      ids.map((id) => {
        const m = document.querySelector(`.fs-kb-card[data-id="${id}"] > .fs-kb-rel`);
        return m && [m.getAttribute('role'), m.getAttribute('aria-label')];
      }),
    ids,
  );
const highlighted = (page) => page.$$eval('.fs-kb-card.fs-kb-related', (els) => els.map((e) => Number(e.dataset.id)).sort((a, b) => a - b));
/**
 * The text an element's ::before shows. Engines serialize a computed `content` with attr() differently: Chrome resolves
 * it into one string, WebKit into one string per part, and Firefox keeps the attr() call.
 */
const beforeText = (el) =>
  getComputedStyle(el, '::before')
    .content.replace(/attr\(([\w-]+)\)/g, (_, name) => JSON.stringify(el.getAttribute(name) ?? ''))
    .match(/"(?:[^"\\]|\\.)*"/g)
    .map((part) => JSON.parse(part))
    .join('');
const helpText = (page) => page.$eval('.fs-kb [id$="-help"]', (e) => e.textContent);

test('relations: a marker names how many cards a card relates to in either direction; relations to itself or to a missing record do not count', { skip }, async () => {
  const page = await open('?relations=1');
  assert.deepEqual(await markers(page, [1, 2, 3, 4001, 5]), [['img', '4 related cards'], ['img', '1 related card'], ['img', '1 related card'], ['img', '1 related card'], null]);
  assert.equal(await page.getByRole('listitem', { name: /^Sign-off and freeze .*4 related cards$/ }).count(), 1, 'the count is part of the card name');
  assert.equal(await page.$eval('.fs-kb-card[data-id="1"] > .fs-kb-rel', beforeText), '⇄\u00a04', 'the count shows next to an arrow');
  assert.match(await helpText(page), /R moves to the next related card, Shift R to the previous\.$/);
  assert.equal(await page.evaluate(() => window.kanban.board.cells.flat().reduce((n, c) => n + c.count, 0)), 10_000, 'a relation to a missing record makes no card');
  assert.deepEqual(page.errors, []);
  await page.close();

  const plain = await open();
  assert.equal(await plain.$$eval('.fs-kb-rel', (e) => e.length), 0, 'no marker without the relations option');
  assert.doesNotMatch(await helpText(plain), /related/);
  await plain.close();
});

test('relations: the focused card marks its related cards with a dashed outline, not color alone', { skip }, async () => {
  const page = await open('?relations=1');
  assert.deepEqual(await highlighted(page), []);
  await (await card(page, 1)).click();
  assert.deepEqual(await highlighted(page), [2, 3, 4001], 'mounted related cards of card 1');
  assert.deepEqual(await page.$eval('.fs-kb-card[data-id="3"]', (e) => [getComputedStyle(e).outlineStyle, getComputedStyle(e).outlineWidth]), ['dashed', '2px']);
  assert.equal(await page.$eval('.fs-kb-card[data-id="4"]', (e) => getComputedStyle(e).outlineStyle), 'none');
  await (await card(page, 2)).click();
  assert.deepEqual(await highlighted(page), [1]);
  await (await card(page, 4)).click();
  assert.deepEqual(await highlighted(page), []);
  assert.deepEqual(await axeViolations(page), []);
  await (await card(page, 1)).click();
  assert.deepEqual(await axeViolations(page), [], 'axe with related cards marked');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('relations: R and Shift R move focus through the related cards of the card R started from, in board order', { skip }, async () => {
  const page = await open('?relations=1');
  await page.focus('.fs-kb-card[data-id="1"]');
  const steps = [];
  for (const key of ['r', 'r', 'r', 'r', 'r', 'Shift+R']) {
    await page.keyboard.press(key);
    steps.push([key, await focused(page), await live(page), await highlighted(page)]);
  }
  assert.deepEqual(steps, [
    ['r', '2', 'Related card 1 of 4.', [2, 3, 4001]],
    ['r', '3', 'Related card 2 of 4.', [2, 3, 4001]],
    ['r', '4001', 'Related card 3 of 4.', [2, 3, 4001]],
    ['r', '10000', 'Related card 4 of 4.', [10000]],
    ['r', '2', 'Related card 1 of 4.', [2, 3, 4001]],
    ['Shift+R', '10000', 'Related card 4 of 4.', [10000]],
  ]);
  const box = await page.$eval('.fs-kb-card[data-id="10000"]', (e) => {
    const r = e.getBoundingClientRect();
    const b = document.querySelector('.fs-kb').getBoundingClientRect();
    return r.top >= b.top && r.bottom <= b.bottom && r.left >= b.left && r.right <= b.right;
  });
  assert.equal(box, true, 'the related card in a far cell is scrolled into view');
  await page.keyboard.press('ArrowUp');
  assert.equal(await focused(page), '9999');
  await page.keyboard.press('r');
  assert.equal(await focused(page), '9999');
  assert.equal(await live(page), 'No related cards shown.');
  await page.evaluate(() => window.kanban.focusCard(4001));
  await page.keyboard.press('r');
  assert.equal(await focused(page), '1', 'a new R tour starts from the focused card');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('relations: a move and an editor save keep every relation, the one to a missing record included', { skip }, async () => {
  const page = await open('?relations=1');
  const before = await record(page, 1);
  await drag(page, 1, ...(await frontOf(page, 4502)));
  const moved = await record(page, 1);
  const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
  assert.deepEqual(changed(before, moved), ['order', 'status', 'team']);
  assert.deepEqual(moved.links, before.links);
  assert.deepEqual(await markers(page, [1]), [['img', '4 related cards']], 'the marker follows the card');

  await page.focus('.fs-kb-card[data-id="1"]');
  await page.keyboard.press('Enter');
  await page.fill('dialog[open] [name=points]', '12');
  await page.keyboard.press('Enter');
  const saved = await record(page, 1);
  assert.deepEqual(changed(moved, saved), ['points']);
  assert.deepEqual(saved.links, [{ source: 2 }, { source: 4001, kind: 'blocks' }, { source: 1 }, { source: 10_000 }, { source: 99_999 }]);
  assert.deepEqual(page.errors, []);
  await page.close();
});

/** Each mounted card's date text, the range Intl writes for its record, and its overdue mark against `now`. */
const dueCards = (page, now) =>
  page.$$eval(
    '.fs-kb-card[data-id]',
    (els, now) => {
      const f = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h12', calendar: 'gregory', timeZone: 'UTC' });
      return els.map((e) => {
        const t = window.store.get(Number(e.dataset.id));
        const from = Date.parse(`${t.start}Z`);
        const to = t.end === undefined ? undefined : Date.parse(`${t.end}Z`);
        return {
          id: t.id,
          shown: e.querySelector(':scope > .fs-kb-date')?.textContent,
          want: to === undefined ? f.format(from) : f.formatRange(from, to),
          range: to !== undefined,
          marked: e.hasAttribute('data-overdue'),
          due: t.status !== 'done' && (to ?? from) < Date.parse(`${now}Z`),
          said: e.querySelector(':scope > .fs-kb-date [role=img]')?.getAttribute('aria-label') ?? null,
        };
      });
    },
    now,
  );

test('cardEnd shows one range text; a card past due gets data-overdue and says so; now is injected', { skip }, async () => {
  const page = await open('?dates=range&now=2026-06-15T12:00');
  const cards = await dueCards(page, '2026-06-15T12:00');
  assert.ok(cards.length > 20, `${cards.length} cards`);
  for (const c of cards) {
    assert.equal(c.shown, c.want, `card ${c.id}: one text over the range`);
    assert.equal(c.marked, c.due, `card ${c.id}: overdue when its last date is before now`);
    assert.equal(c.said, c.due ? 'Overdue' : null, `card ${c.id}: the mark has a spoken name`);
  }
  assert.ok(cards.some((c) => c.range && c.shown.includes('–')) && cards.some((c) => !c.range), 'cards with and without an end');
  assert.ok(cards.some((c) => c.due) && cards.some((c) => !c.due), 'cards on both sides of now');
  assert.equal(await page.getByRole('listitem', { name: /Overdue/ }).count(), cards.filter((c) => c.due).length, 'the mark is part of the card name');
  assert.deepEqual(page.errors, []);
  await page.close();

  const late = await open('?dates=range&now=2027-01-01T00:00');
  assert.ok((await dueCards(late, '2027-01-01T00:00')).every((c) => c.marked && c.said === 'Overdue'), 'every card not done is past a later now');
  assert.ok(await late.evaluate(() => window.kanban.focusCard(10_000)));
  await frame(late);
  const done = await late.$eval('.fs-kb-card[data-id="10000"]', (e) => [window.store.get(10_000).status, e.hasAttribute('data-overdue'), e.querySelector('.fs-kb-date').textContent]);
  assert.deepEqual(done.slice(0, 2), ['done', false], 'the overdue function leaves a done card out');
  assert.ok(done[2], 'a done card still shows its dates');
  assert.deepEqual(late.errors, []);
  await late.close();

  const early = await open('?dates=range&now=2026-01-01T00:00');
  assert.equal(await early.$$eval('.fs-kb-card[data-overdue]', (e) => e.length), 0, 'no card is past an earlier now');
  await early.close();
});

test('sorted board: a drag to another column writes the column only', { skip }, async () => {
  const page = await open('?dates=range&sort=end');
  /** A cell's ids from the store: by end, empty last, then by rank. */
  const expected = (status, team) =>
    page.evaluate(([status, team]) => {
      const key = (t) => t.end ?? '\uffff';
      const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
      const ts = window.store.ids().map((id) => window.store.get(id)).filter((t) => t.status === status && t.team === team);
      return ts.sort((a, b) => cmp(key(a), key(b)) || cmp(a.order, b.order)).map((t) => t.id);
    }, [status, team]);
  const cell = (status, team) => page.evaluate(([s, t]) => window.kanban.board.cell(s, t).ids, [status, team]);
  assert.deepEqual(await cell('backlog', 'alpha'), await expected('backlog', 'alpha'));
  const shown = await cellIds(page, 'Ready', 'alpha');
  assert.deepEqual(shown, (await expected('ready', 'alpha')).slice(0, shown.length), 'the mounted cards follow the sort');

  // A card the sort puts below the first Ready card, dropped in front of that card.
  const ready = await expected('ready', 'alpha');
  const end = (id) => page.evaluate((id) => window.store.get(id).end ?? '\uffff', id);
  let moved;
  for (const id of await cellIds(page, 'Backlog', 'alpha')) if ((await end(id)) > (await end(ready[0]))) { moved = id; break; }
  assert.ok(moved !== undefined);
  const before = await record(page, moved);
  await drag(page, moved, ...(await frontOf(page, ready[0])), false);
  assert.equal(await live(page), 'The board is sorted: cards keep the sort order inside a cell.');
  await page.mouse.up();
  const after = await record(page, moved);
  assert.deepEqual(Object.keys(after).filter((k) => after[k] !== before[k]), ['status'], 'only the column field is written');
  const landed = await cell('ready', 'alpha');
  assert.deepEqual(landed, await expected('ready', 'alpha'));
  assert.ok(landed.indexOf(moved) > 0);
  assert.match(await live(page), new RegExp(`in Ready, Team alpha, position ${landed.indexOf(moved) + 1} of ${landed.length}\\.$`));

  // Keyboard: Home stays in the cell and says why; Right goes to where the sort puts the card in the next column.
  const second = (await cellIds(page, 'Backlog', 'alpha'))[1];
  const was = await record(page, second);
  await page.focus(`.fs-kb-card[data-id="${second}"]`);
  await page.keyboard.press('Space');
  assert.match(await live(page), /^Picked up .*\. Backlog, Team alpha, position 2 of \d+\. The board is sorted: cards keep the sort order inside a cell\. Arrow keys/);
  await page.keyboard.press('Home');
  assert.match(await live(page), /^Backlog, Team alpha, position 2 of \d+\. The board is sorted/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  const now = await record(page, second);
  assert.deepEqual(Object.keys(now).filter((k) => now[k] !== was[k]), ['status']);
  const readyNow = await cell('ready', 'alpha');
  assert.deepEqual(readyNow, await expected('ready', 'alpha'));
  assert.match(await live(page), new RegExp(`in Ready, Team alpha, position ${readyNow.indexOf(second) + 1} of ${readyNow.length}\\.$`));

  await page.evaluate(() => window.kanban.setSort(null));
  const byRank = await page.evaluate(() => window.store.ids().map((id) => window.store.get(id)).filter((t) => t.status === 'ready' && t.team === 'alpha').sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0)).map((t) => t.id));
  assert.deepEqual(await cell('ready', 'alpha'), byRank, 'setSort(null) restores rank order, equal ranks in store order');
  assert.deepEqual(page.errors, []);
  await page.close();
});
