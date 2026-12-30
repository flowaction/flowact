// Helpers for the 10,000-task gantt.html pages, shared by gantt.test.mjs and gantt-variant-scroll.test.mjs.
import assert from 'node:assert/strict';

const TASKS = 10_000;

/** On `?branch`: expands every summary, round after round, until the in-page server has sent all 10,000 records. */
export async function expandAll(tab) {
  for (let round = 0; round < 4; round++) {
    const n = await tab.evaluate(() => {
      for (const id of window.store.ids()) if (window.store.get(id).kind === 'summary') window.gantt.setCollapsed(id, false);
      return window.store.ids().length;
    });
    if (n === TASKS) return;
    await tab.waitForFunction((n) => window.store.ids().length > n, n);
    // Answers arrive one branch at a time; the round ends when the store stops growing.
    await tab.evaluate(async () => {
      for (let last = -1; last !== window.store.ids().length; ) {
        last = window.store.ids().length;
        await new Promise((r) => setTimeout(r, 100));
      }
    });
  }
  assert.equal(await tab.evaluate(() => window.store.ids().length), TASKS, 'every branch loaded');
}

/** Every bar on screen sits in the band of the grid row that names its task; returns how many matched. */
export const assertAligned = async (tab, why) => {
  const { pairs, missing } = await tab.evaluate(() => {
    const view = document.querySelector('.fs-gantt-right').getBoundingClientRect();
    const head = document.querySelector('.fs-gantt-scale').getBoundingClientRect().bottom;
    const rows = [...document.querySelectorAll('.fs-grid-body [role=row]:not([hidden])')].map((r) => {
      const box = r.getBoundingClientRect();
      const name = r.querySelector('.fs-grid-toggle')?.nextSibling?.textContent;
      return { top: box.top, bottom: box.bottom, name };
    });
    const pairs = [];
    let missing = 0;
    for (const b of document.querySelectorAll('.fs-gantt-bar')) {
      const box = b.getBoundingClientRect();
      const y = (box.top + box.bottom) / 2;
      if (y < head || y > view.bottom - 20 || box.right < view.left || box.left > view.right) continue;
      const row = rows.find((r) => r.top <= y && y < r.bottom);
      if (!row) missing++;
      else pairs.push([b.getAttribute('aria-label').split(',')[0], row.name, row.top, row.bottom, y]);
    }
    return { pairs, missing };
  });
  assert.equal(missing, 0, `${why}: bars without a grid row`);
  for (const [bar, row] of pairs) assert.equal(bar, row, `${why}: bar beside the wrong row`);
  return pairs.length;
};
