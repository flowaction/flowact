// The `readOnly` and `canDrop` rules every view shares, as one check each view's test file runs on its own page.
// Keeping them here is what holds the views to one contract: a view that joins adds a `view` and runs this.
//
// The page must put the view on `window[view.engine]` and its store on `window.store`, and read these query
// parameters: `lock=<id,id>` passes a `readOnly` function that locks those records, `lock=all` passes
// `readOnly: true`, and `block=<value>` passes a `canDrop` that refuses some places and pushes every
// `{ record, to }` it was asked onto `window.drops`. What `block` means is the view's own; its test file names it.
// A `block=` page must also put `window.allowAll()` on the page, which makes that `canDrop` answer true from then
// on: the rule below drops on a refused place, calls it, and drops on the same place again.
import assert from 'node:assert/strict';

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Every record in the store, so a check can say that an edit wrote nothing anywhere. */
const all = (tab) => tab.evaluate(() => window.store.ids().map((id) => JSON.stringify(window.store.get(id))));
const said = (tab, selector) => tab.evaluate((s) => document.querySelector(s)?.textContent ?? '', selector);

/**
 * Registers the shared tests in the caller's file.
 *
 * `open(query)` opens the page with that query (`'?lock=B'`) and returns a tab.
 * `view`:
 *   name      the view's name, for the test titles
 *   engine    the window key of the view
 *   ids       `{ locked, free }`: the record `?lock=` names, and one it leaves alone
 *   at        `(id) => selector` of the box the user drags
 *   handles   a page function `(id) => number`: how many edit grips that record draws now
 *   reach     `(tab, id) => Promise`, what brings those grips out, such as a click; left out, nothing is needed
 *   drag      `{ dx, dy }`: a pointer move from the middle of the box that would change the record
 *   keys      `{ start, step, commit }`: the keys that start, step and save a keyboard edit of the focused box
 *   live      selector of the view's live region
 *   says      `{ locked, blocked }`: what the live region must read for a locked record and a refused place
 *   refused   a page function `(id) => boolean`: whether the view draws that record's drop as refused now
 *   block     `{ query, drag }`: the `block=` query, and a drag from the box's middle that lands on a refused place.
 *             `stale` optionally gives another such pair for the rule that drops twice on one place: that one needs
 *             a place that writes once the app allows it, which not every refused place does.
 *             Left out by a view with no `canDrop`, which then runs the `readOnly` rules alone
 */
export function editGuards({ test, skip, open, view }) {
  const { ids, at, keys, live } = view;
  const grips = (tab, id) => tab.evaluate(view.handles, id);
  const reach = async (tab, id) => void (await view.reach?.(tab, id));
  /** Presses in the middle of `id`'s box, moves by `by` in `steps` moves, and releases unless `hold`. */
  const drag = async (tab, id, by, { steps = 8, hold = false } = {}) => {
    const b = await tab.locator(at(id)).boundingBox();
    assert.ok(b, `${id} is on screen`);
    const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await tab.mouse.move(from.x, from.y);
    await tab.mouse.down();
    for (let k = 1; k <= steps; k++) await tab.mouse.move(from.x + (by.dx * k) / steps, from.y + (by.dy * k) / steps);
    // One more move, a pixel short of the point: a view that spends the first move on passing its drag threshold
    // still lands on the place, and a pixel never crosses into another one, so it asks about no new place.
    await tab.mouse.move(from.x + by.dx - Math.sign(by.dx), from.y + by.dy - Math.sign(by.dy));
    await frames(tab);
    if (!hold) await tab.mouse.up();
    await frames(tab);
  };

  test(`${view.name} read-only: a locked record draws no edit grip and a free one does`, { skip }, async () => {
    const tab = await open(`?lock=${ids.locked}`);
    await reach(tab, ids.free);
    assert.ok((await grips(tab, ids.free)) > 0, 'the free record has grips');
    await reach(tab, ids.locked);
    assert.equal(await grips(tab, ids.locked), 0, 'the locked record has none');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} read-only: no pointer drag of a locked record writes, and a free one still writes`, { skip }, async () => {
    const tab = await open(`?lock=${ids.locked}`);
    const before = await all(tab);
    await drag(tab, ids.locked, view.drag);
    assert.deepEqual(await all(tab), before, 'the locked record is unchanged, and so is every other record');
    await drag(tab, ids.free, view.drag);
    assert.notDeepEqual(await all(tab), before, 'the free record still moves');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} read-only: a keyboard edit of a locked record writes nothing and reads why`, { skip }, async () => {
    const tab = await open(`?lock=${ids.locked}`);
    const before = await all(tab);
    await tab.focus(at(ids.locked));
    await tab.keyboard.press(keys.start);
    await frames(tab);
    assert.match(await said(tab, live), view.says.locked, 'the key that starts an edit reads the reason instead');
    for (const key of [keys.step, keys.commit]) {
      await tab.keyboard.press(key);
      await frames(tab);
    }
    assert.deepEqual(await all(tab), before, 'and the rest of the gesture writes nothing');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} read-only: true locks every record, and leaves none with a grip`, { skip }, async () => {
    const tab = await open('?lock=all');
    const before = await all(tab);
    for (const id of [ids.locked, ids.free]) {
      await reach(tab, id);
      assert.equal(await grips(tab, id), 0, `${id} has no grip`);
      await drag(tab, id, view.drag);
    }
    assert.deepEqual(await all(tab), before, 'no drag wrote');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  // A view that places nothing a `DropPlace` names, as the graph places by a layout, has no `canDrop` to ask.
  if (!view.block) return;

  test(`${view.name} canDrop: a refused place is drawn refused while the drag runs and writes nothing`, { skip }, async () => {
    const tab = await open(`?${view.block.query}`);
    const before = await all(tab);
    await drag(tab, ids.free, view.block.drag, { hold: true });
    assert.equal(await tab.evaluate(view.refused, ids.free), true, 'the drag is drawn refused');
    await tab.mouse.up();
    await frames(tab);
    assert.deepEqual(await all(tab), before, 'the drop wrote nothing');
    assert.equal(await tab.evaluate(view.refused, ids.free), false, 'and the mark is gone');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} canDrop: an allowed place is not drawn refused and still writes`, { skip }, async () => {
    const tab = await open(`?${view.block.query}`);
    const before = await all(tab);
    await drag(tab, ids.free, view.drag, { hold: true });
    assert.equal(await tab.evaluate(view.refused, ids.free), false, 'an allowed place is not refused');
    await tab.mouse.up();
    await frames(tab);
    assert.notDeepEqual(await all(tab), before, 'the drop wrote');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} canDrop: a keyboard step onto a refused place reads it and saves nothing`, { skip }, async () => {
    const tab = await open(`?${view.block.query}`);
    const before = await all(tab);
    await tab.focus(at(ids.free));
    await tab.keyboard.press(keys.start);
    await frames(tab);
    let steps = 0;
    while (steps < 20 && !(await tab.evaluate(view.refused, ids.free))) {
      await tab.keyboard.press(keys.step);
      await frames(tab);
      steps++;
    }
    assert.ok(steps < 20, 'a keyboard step reaches the refused place');
    assert.match(await said(tab, live), view.says.blocked, 'the step reads why');
    await tab.keyboard.press(keys.commit);
    await frames(tab);
    assert.deepEqual(await all(tab), before, 'and saves nothing');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} canDrop: one drag asks once per place, not once per pointer move`, { skip }, async () => {
    const tab = await open(`?${view.block.query}`);
    await drag(tab, ids.free, view.drag, { steps: 12 });
    const asked = await tab.evaluate(() => window.drops.map((d) => JSON.stringify(d.to)));
    assert.ok(asked.length > 0, 'the drag asked');
    assert.equal(new Set(asked).size, asked.length, 'every place it asked about is a different one');
    assert.ok(asked.length < 12, `it asked ${asked.length} times for 12 pointer moves`);
    assert.ok(
      await tab.evaluate((id) => window.drops.every((d) => String(d.record) === String(id)), ids.free),
      'and only about the dragged record',
    );
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} canDrop: an answer does not outlive the gesture it was asked in`, { skip }, async () => {
    // One move straight onto the place, so it is the only one the drag asks about and so the next drag asks about
    // the same one first. A view that keeps the answer past the gesture reads its own stale "no" and never asks.
    const { query, drag: by } = view.block.stale ?? view.block;
    const tab = await open(`?${query}`);
    const before = await all(tab);
    await drag(tab, ids.free, by, { steps: 1 });
    assert.deepEqual(await all(tab), before, 'the refused drop wrote nothing');
    await tab.evaluate(() => window.allowAll());
    const asked = await tab.evaluate(() => window.drops.length);
    await drag(tab, ids.free, by, { steps: 1 });
    assert.ok((await tab.evaluate(() => window.drops.length)) > asked, 'the next gesture asks again');
    assert.notDeepEqual(await all(tab), before, 'and writes, the app having changed its answer');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}
