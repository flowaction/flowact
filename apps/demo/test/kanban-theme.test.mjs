// Kanban board under the shared theme tokens: without tokens the board keeps
// its own colors and lane height; tokens set on an ancestor, announced with `fs-themechange`, re-color and re-shape it,
// and `--fs-density` scales the default lane height while the explicit card height stays. Builds the demo into a temp
// dir. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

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

/** What the test reads off the board: computed colors, corners, font, and the first cell's and card's heights. */
const look = (page) =>
  page.evaluate(() => {
    const root = document.querySelector('.fs-kb');
    const card = document.querySelector('.fs-kb-card');
    const cell = document.querySelector('.fs-kb-cell');
    const cs = getComputedStyle(card);
    return {
      board: getComputedStyle(root).backgroundColor,
      text: getComputedStyle(root).color,
      card: cs.backgroundColor,
      accent: getComputedStyle(root).getPropertyValue('--fs-kb-accent').trim(),
      selected: getComputedStyle(document.querySelector('.fs-kb-card.fs-selected')).boxShadow,
      radius: cs.borderTopLeftRadius,
      cellRadius: getComputedStyle(cell).borderTopLeftRadius,
      font: getComputedStyle(root).fontFamily,
      lane: cell.getBoundingClientRect().height,
      cardHeight: card.getBoundingClientRect().height,
    };
  });

test('theme tokens on an ancestor re-color the board and density scales the default lane height', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/kanban.html`);
  await page.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  await page.click('.fs-kb-card');

  const before = await look(page);
  assert.equal(before.board, 'rgb(244, 245, 247)');
  // The ui-css default token block sets the text, card, accent, and card corner on a page without a theme.
  assert.equal(before.text, 'rgb(38, 38, 38)');
  assert.equal(before.card, 'rgb(253, 253, 253)');
  assert.equal(before.accent, '#276ee1');
  assert.match(before.selected, /rgb\(39, 110, 225\) 0px 0px 0px 2px/);
  assert.equal(before.radius, '12px');
  assert.equal(before.cellRadius, '6px');
  assert.match(before.font, /^system-ui/);
  // Default lane height: four card slots (card height + 8 px gap) and one gap.
  assert.equal(before.lane, 4 * (before.cardHeight + 8) + 8);

  await page.evaluate(() => {
    const s = document.body.style;
    s.setProperty('--fs-bg', '#101010');
    s.setProperty('--fs-primary', '#ff0000');
    s.setProperty('--fs-radius', '10px');
    s.setProperty('--fs-radius-card', '10px');
    s.setProperty('--fs-font', 'monospace');
    s.setProperty('--fs-density', '0.8');
    document.body.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
  });
  const after = await look(page);
  assert.equal(after.card, 'rgb(16, 16, 16)');
  assert.equal(after.accent, '#ff0000');
  assert.match(after.selected, /rgb\(255, 0, 0\) 0px 0px 0px 2px/);
  assert.equal(after.radius, '10px');
  assert.equal(after.cellRadius, '10px');
  assert.match(after.font, /^monospace/);
  // Tokens the page did not set keep the board's own values.
  assert.equal(after.board, before.board);
  // The explicit cardHeight option wins over density; the lane height, left unset, follows it in whole cards:
  // round(4 x 0.8) = 3 slots, so no card is cut at the lane's end.
  assert.equal(after.cardHeight, before.cardHeight);
  assert.equal(after.lane, 3 * (before.cardHeight + 8) + 8);
  assert.deepEqual(errors, []);
  await page.close();
});

test('lanes hold whole cards at every density and the column label keeps its room before the WIP note', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await page.goto(`${base}/kanban.html`);
  await page.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  for (const density of ['0.8', '1.15', '1.3', '0.9']) {
    const { lane, card } = await page.evaluate((d) => {
      document.body.style.setProperty('--fs-density', d);
      document.body.dispatchEvent(new CustomEvent('fs-themechange', { bubbles: true }));
      return { lane: document.querySelector('.fs-kb-cell').getBoundingClientRect().height, card: document.querySelector('.fs-kb-card').getBoundingClientRect().height };
    }, density);
    const slots = (lane - 8) / (card + 8);
    assert.equal(slots, Math.round(4 * Number(density)), `density ${density}: lane ${lane} holds ${slots} card slots`);
  }

  // Large text leaves the header short of room: the WIP note gives way, the column label stays whole.
  const heads = await page.evaluate(() => {
    document.body.style.setProperty('--fs-text-scale', '1.4');
    return [...document.querySelectorAll('.fs-kb-colhead')].map((h) => {
      const label = h.querySelector('.fs-kb-label');
      const state = h.querySelector('.fs-kb-state');
      return { label: label.textContent, cut: label.scrollWidth > label.clientWidth, state: state.textContent, stateCut: state.scrollWidth > state.clientWidth, title: state.title };
    });
  });
  for (const h of heads) assert.equal(h.cut, false, `label "${h.label}" is whole`);
  assert.ok(heads.some((h) => h.stateCut), `a WIP note gives way: ${JSON.stringify(heads)}`);
  for (const h of heads) assert.equal(h.title, h.state, 'the WIP note keeps its full text in its title');
  await page.close();
});
