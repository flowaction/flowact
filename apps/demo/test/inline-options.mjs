// The inline-option rule every wrapper shares, as one check each view's test file runs on its own page, for all
// four frameworks. Keeping it here is what holds the wrappers to one contract: a view that joins adds a `view` and
// runs this.
//
// An app that writes an option in its markup (`views={[...]}`, `hours={{...}}`, `zoomLevels={[...]}`) hands the
// wrapper a new array or object on every parent render. The content is the same every time, so the view must stay:
// its scroll, its focus, its selection and an open editor are the user's, and a view made again loses them.
//
// The page must read `?inline` and pass the options `view.keys` names as values built again on every render, put the
// view on `window[view.engine]`, and give `window.demo.bump()`, a parent render that changes nothing else.
import assert from 'node:assert/strict';

/** Parent renders the rule asks for. */
const BUMPS = 10;
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** From now on: the root, the view and the focused element as they are, and the roots added under the page since. */
const watch = (tab, view) =>
  tab.evaluate(
    ([root, engine]) => {
      const held = (window.inlineRule = { root: document.querySelector(root), engine: window[engine], active: document.activeElement, added: 0 });
      new MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) if (n instanceof Element && (n.matches(root) || n.querySelector(root))) held.added++;
      }).observe(document.body, { subtree: true, childList: true });
    },
    [view.root, view.engine],
  );

/** Whether the root, the view and the focus are the watched ones, roots added since, and where the pane is scrolled. */
const state = (tab, view) =>
  tab.evaluate(
    ([root, engine, scroller]) => {
      const held = window.inlineRule;
      return {
        sameRoot: document.querySelector(root) === held.root,
        sameEngine: window[engine] === held.engine,
        sameFocus: document.activeElement === held.active,
        added: held.added,
        scroll: document.querySelector(scroller)?.scrollTop ?? null,
      };
    },
    [view.root, view.engine, view.scroller],
  );

/**
 * Registers the shared test in the caller's file, once per framework.
 *
 * `open(fw)` opens that framework's page with `?inline` and returns a tab.
 * `view`:
 *   name      the view's name, for the test title
 *   keys      the inline options the page passes, for the test title
 *   engine    the window key of the view
 *   root      selector of the view's root element
 *   scroller  selector of the pane the view scrolls, inside the root
 *   reach     a page function that builds the state a user builds: it scrolls the view and focuses an element in it
 *   shows     a page function reading what the inline options put on screen
 *   expect    what `shows` must read, before the renders and after them
 */
export function inlineOptions({ test, skip, open, frameworks, view }) {
  for (const fw of frameworks) {
    test(`${fw} ${view.name}: ${BUMPS} parent renders that pass a new ${view.keys} of the same content keep the view, its scroll and its focus`, { skip }, async () => {
      const tab = await open(fw);
      assert.deepEqual(await tab.evaluate(view.shows), view.expect, 'the page passes the inline options');

      // The state the user built: the view scrolled away from its start, and an element inside it focused.
      await tab.evaluate(view.reach);
      await frames(tab);
      await watch(tab, view);

      const before = await state(tab, view);
      assert.ok(before.scroll > 0, 'the pane is scrolled before the renders');
      assert.deepEqual([before.sameRoot, before.sameEngine, before.sameFocus, before.added], [true, true, true, 0], 'the focus is inside the view before the renders');

      for (let i = 0; i < BUMPS; i++) await tab.evaluate(() => window.demo.bump());
      await frames(tab);

      assert.deepEqual(await state(tab, view), before, `${BUMPS} renders keep the view, its scroll and its focus`);
      assert.deepEqual(await tab.evaluate(view.shows), view.expect, 'and the inline options are still what the view draws from');
      assert.deepEqual(tab.errors, [], 'page errors');
      await tab.close();
    });
  }
}
