// The focus rules every view shares inside a shadow root, as one check each view runs on its own scene of
// test/shadow-focus-fixture. Keeping them here is what holds the views to one contract: inside a shadow root
// `document.activeElement` answers the host, so a view that compares it against one of its own elements decides that
// focus left. The same checks run in the page, where they pass before the fix, so a failure names the boundary and
// not the gesture. Closed shadow roots are out of scope: a view in one must not throw, and nothing more is promised.
//
// The page must put the view on `window.view`, its store on `window.store`, every `onOpen` payload on
// `window.opens`, and the shadow root, when it made one, on `window.shadow`. It reads `view=<name>` and `shadow`.
import assert from 'node:assert/strict';

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/**
 * Registers the shared checks in the caller's file, once per tree the view is drawn in.
 *
 * `open()` opens the page for this view in this tree and returns a tab; `where` names the tree, for the titles.
 * `view`:
 *   name    the view's name
 *   box     `{ selector, attribute }`: what one of its boxes is, and what names the record it draws; without an
 *           attribute the box's own text names it
 *   at      `(id) => selector` of the box of that record
 *   first   the box the checks start on, `third` the one two presses away
 *   steps   the two arrow presses that walk from `first` to `third`; a view whose arrows move a cursor inside one
 *           element walks its boxes with Tab instead
 *   focus   a page function of `box`: the box the innermost focused element sits in, or `'nothing'`
 *   noPressFocus  a reason to leave the mouse check out, for a view whose boxes a browser gives no focus to on a
 *           press
 *   edit    the keys that change the record the walk landed on, pressed in order
 *   wrote   a page function: the value `edit` changes
 *   before  what `wrote` answers until the edit is saved, `after` what it answers once it is
 *   opens   `{ id, part }` a double click on `first` must report, left out by a view with no `onOpen`
 *   drag    a view a pointer drags a box in:
 *             from, to  selectors of the box dragged and of what it is dropped on the middle of
 *             wrote     a page function, and `after` what it answers once the drop is saved
 *   tap     a view that opens its own editor on a second press of the box that already has focus:
 *             shown  a page function: whether that editor is open now
 */
export function shadowFocus({ test, skip, open, where, view }) {
  const { at, first, third } = view;
  const focused = (tab) => tab.evaluate(view.focus, view.box);
  const wrote = (tab) => tab.evaluate(view.wrote);
  const press = async (tab, keys) => {
    for (const key of keys) {
      await tab.keyboard.press(key);
      await frames(tab);
    }
  };

  test(`${view.name} in ${where}: two presses walk two boxes and the edit there writes`, { skip }, async () => {
    const tab = await open();
    await tab.focus(at(first));
    assert.equal(await focused(tab), first, 'the box the check starts on has focus');
    await press(tab, view.steps);
    assert.equal(await focused(tab), third, 'two presses walked two boxes');
    assert.deepEqual(await wrote(tab), view.before, 'the walk alone wrote nothing');
    await press(tab, view.edit);
    assert.deepEqual(await wrote(tab), view.after, 'the edit wrote');
    assert.equal(await focused(tab), third, 'focus stayed on the box the edit changed');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${view.name} in ${where}: a mouse press puts focus on the box it hit and the arrows go on from there`, { skip: skip || view.noPressFocus }, async () => {
    const tab = await open();
    await tab.click(at(first));
    await frames(tab);
    assert.equal(await focused(tab), first, 'the press focused the box it hit');
    await press(tab, view.steps);
    assert.equal(await focused(tab), third, 'the presses went on from the pressed box');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${view.name} in ${where}: a double click on a box reports it as the record to open`, { skip: skip || !view.opens }, async () => {
    const tab = await open();
    await tab.dblclick(at(first));
    await frames(tab);
    assert.deepEqual(await tab.evaluate(() => window.opens), [{ ...view.opens, type: 'dblclick' }], 'one open, for the record the box draws');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${view.name} in ${where}: a pointer drag writes where it dropped`, { skip: skip || !view.drag }, async () => {
    const tab = await open();
    const middle = async (selector) => {
      const b = await tab.locator(selector).boundingBox();
      assert.ok(b, `${selector} is on screen`);
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const from = await middle(view.drag.from);
    const to = await middle(view.drag.to);
    await tab.mouse.move(from.x, from.y);
    await tab.mouse.down();
    for (let k = 1; k <= 8; k++) await tab.mouse.move(from.x + ((to.x - from.x) * k) / 8, from.y + ((to.y - from.y) * k) / 8);
    // As in edit-guards.mjs: one more move, a pixel short of the point, so a view that spends its last move on
    // passing the drag threshold still lands on the place; a pixel never crosses into another one.
    await tab.mouse.move(to.x - Math.sign(to.x - from.x), to.y - Math.sign(to.y - from.y));
    await frames(tab);
    await tab.mouse.up();
    await frames(tab);
    assert.deepEqual(await tab.evaluate(view.drag.wrote), view.drag.after, 'the drop wrote where it landed');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });

  test(`${view.name} in ${where}: a second finger press on the focused box opens the view's own editor`, { skip: skip || !view.tap }, async () => {
    const tab = await open({ touch: true });
    await tab.tap(at(first));
    await frames(tab);
    assert.equal(await focused(tab), first, 'the first press focused the box');
    assert.equal(await tab.evaluate(view.tap.shown), false, 'and opened no editor');
    await tab.tap(at(first));
    await frames(tab);
    assert.equal(await tab.evaluate(view.tap.shown), true, 'the second press opened the editor');
    assert.deepEqual(tab.errors, []);
    await tab.done();
  });
}
