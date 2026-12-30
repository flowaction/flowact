// The selection and open rules every view shares, as one check each view's test file runs on its own page. Keeping
// them here is what holds the views to one contract: a view that joins adds a `view` and runs this.
//
// The page must put the view on `window[view.engine]`, the ids of every `onSelectionChange` payload in
// `window.selections`, and every `onOpen` payload as `{ id, part, type, name }` in `window.opens`. It must read these
// query parameters: `selection=<id,id>` starts a controlled selection, `apply` makes the page apply every reported
// selection with the view's `setSelection`, `open` adds an open handler, `open=prevent` one that also calls
// `preventDefault()`, and `readonly` turns editing off. A page that runs the open rules alone (`selection: false`)
// needs `window.opens`, `open` and `readonly` only.
import assert from 'node:assert/strict';

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const sorted = (ids) => [...ids].map(String).sort();
const log = (tab) => tab.evaluate(() => ({ selections: (window.selections ?? []).map((s) => s.map(String)), opens: window.opens }));

/**
 * Registers the shared tests in the caller's file.
 *
 * `open(query, page)` opens the page with that query (`'?open'`) and returns a tab. `page` is the view's own
 * scenario for the check, which only `builtIn` passes; left out, the view opens the one the other checks use.
 * `view`:
 *   name      the view's name, for the test titles
 *   engine    the window key of the view, which has `setSelection(ids)` and `getSelection()`
 *   ids       `{ a, b, missing }`: two records every part draws, and an id no record has
 *   parts     one per place the user selects and opens from, in `at` order:
 *               part   the `part` its opens report
 *               at     `(id) => selector` of the element to press there
 *               pick   the key that selects at that element, such as `'Space'`
 *               shown  a page function: the ids that part draws as selected
 *               only   ids this part alone draws, such as a task with no dates (optional)
 *   builtIn   what the view itself does with an open gesture, so `preventDefault` has something to stop:
 *               why, page, at, gesture (`'dblclick'` or `'key'`), shows (a page function), without, prevented
 *
 * `selection: false` runs the open rules alone, for a view whose selection has a shape of its own (the Grid's
 * `GridSelection`). Its parts then need `part`, `at`, and `only` only.
 */
export function selectionAndOpen({ test, skip, open, view, selection = true }) {
  const { engine, ids, parts } = view;
  const set = (tab, list) => tab.evaluate(([name, l]) => window[name].setSelection(l), [engine, list]);
  const held = (tab) => tab.evaluate((name) => window[name].getSelection().map(String), engine);
  /** What every part draws as selected now. */
  const drawn = async (tab) => {
    const out = {};
    for (const p of parts) out[p.part] = sorted(await tab.evaluate(p.shown));
    return out;
  };
  /** Every part draws `want`: the rule that one pick shows on both sides. */
  const shows = async (tab, want, why) => assert.deepEqual(await drawn(tab), Object.fromEntries(parts.map((p) => [p.part, sorted(want)])), why);
  /** Registers a selection rule, or nothing for a view that runs the open rules alone. */
  const selects = selection ? test : () => {};

  selects(`${view.name} selection: a pointer and a keyboard pick in every part reports it once and draws it in all of them`, { skip }, async () => {
    const tab = await open('');
    for (const p of parts) {
      await set(tab, []);
      await frames(tab);
      await tab.click(p.at(ids.a));
      await frames(tab);
      assert.deepEqual((await log(tab)).selections.at(-1), [String(ids.a)], `a press on a ${p.part} reports it`);
      await shows(tab, [ids.a], `a press on a ${p.part} draws it everywhere`);
      const before = (await log(tab)).selections.length;
      await tab.focus(p.at(ids.b));
      await tab.keyboard.press(p.pick);
      await frames(tab);
      const after = (await log(tab)).selections;
      assert.equal(after.length, before + 1, `${p.pick} on a ${p.part} reports once`);
      assert.deepEqual(sorted(after.at(-1)), sorted([ids.a, ids.b]), `${p.pick} on a ${p.part} adds it`);
      await shows(tab, [ids.a, ids.b], `${p.pick} on a ${p.part} draws it everywhere`);
    }
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  selects(`${view.name} selection: the view's own setter draws without reporting, drops ids it does not hold, and the same ids again do nothing`, { skip }, async () => {
    const tab = await open('');
    await tab.click(parts[0].at(ids.a));
    await frames(tab);
    const reported = (await log(tab)).selections.length;
    await set(tab, [ids.a, ids.b]);
    await frames(tab);
    await shows(tab, [ids.a, ids.b], 'the setter draws what it was given');
    assert.equal((await log(tab)).selections.length, reported, 'the setter reports nothing');
    await set(tab, [ids.b, ids.missing]);
    await frames(tab);
    await shows(tab, [ids.b], 'an id the view does not hold is not drawn');
    assert.deepEqual(await held(tab), [String(ids.b)], 'nor held');
    assert.equal((await log(tab)).selections.length, reported, 'nor reported as a change');
    await set(tab, [ids.b]);
    await frames(tab);
    await shows(tab, [ids.b], 'the same ids again change nothing');
    assert.equal((await log(tab)).selections.length, reported, 'and report nothing');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  selects(`${view.name} selection: controlled, a pick is reported and not applied until the app applies it`, { skip }, async () => {
    const tab = await open(`?selection=${ids.a}`);
    await frames(tab);
    assert.deepEqual((await log(tab)).selections, [], 'the option itself reports nothing');
    await shows(tab, [ids.a], 'the option is drawn');
    await tab.click(parts[0].at(ids.b));
    await frames(tab);
    assert.deepEqual((await log(tab)).selections, [[String(ids.b)]], 'the pick is reported');
    await shows(tab, [ids.a], 'and not applied');
    await tab.close();

    const live = await open(`?selection=${ids.a}&apply`);
    await live.click(parts[0].at(ids.b));
    await frames(live);
    assert.deepEqual((await log(live)).selections, [[String(ids.b)]], 'the app applying it reports nothing more');
    await shows(live, [ids.b], 'and the view follows');
    assert.deepEqual(live.errors, []);
    await live.close();
  });

  selects(`${view.name} selection: a record another write removes leaves the selection, which is reported once`, { skip }, async () => {
    const tab = await open('');
    await set(tab, [ids.a, ids.b]);
    await frames(tab);
    const reported = (await log(tab)).selections.length;
    await tab.evaluate((id) => window.store.transact((d) => d.remove(id)), ids.b);
    await frames(tab);
    assert.deepEqual(await held(tab), [String(ids.a)], 'the removed record is not held');
    await shows(tab, [ids.a], 'the other one stays drawn');
    assert.deepEqual((await log(tab)).selections.slice(reported), [[String(ids.a)]], 'reported once');
    assert.deepEqual(tab.errors, []);
    await tab.close();

    const live = await open(`?selection=${ids.a},${ids.b}&apply`);
    await live.evaluate((id) => window.store.transact((d) => d.remove(id)), ids.b);
    await frames(live);
    await shows(live, [ids.a], 'controlled, the app applies the report');
    assert.deepEqual((await log(live)).selections, [[String(ids.a)]], 'reported once to the app that holds the selection');
    assert.deepEqual(live.errors, []);
    await live.close();
  });

  test(`${view.name} open: a double click and Ctrl/Cmd+Enter in every part each report the record once`, { skip }, async () => {
    const tab = await open('?open');
    let n = 0;
    for (const p of parts) {
      for (const id of [ids.a, ...(p.only ?? [])]) {
        await tab.dblclick(p.at(id));
        await frames(tab);
        const { opens } = await log(tab);
        assert.equal(opens.length, ++n, `one open per double click on a ${p.part}`);
        assert.deepEqual({ id: opens.at(-1).id, part: opens.at(-1).part, type: opens.at(-1).type }, { id: id, part: p.part, type: 'dblclick' }, `a double click on a ${p.part}`);
        await tab.focus(p.at(id));
        await tab.keyboard.press('ControlOrMeta+Enter');
        await frames(tab);
        const after = (await log(tab)).opens;
        assert.equal(after.length, ++n, `one open per Ctrl/Cmd+Enter on a ${p.part}`);
        assert.deepEqual({ id: after.at(-1).id, part: after.at(-1).part, type: after.at(-1).type }, { id: id, part: p.part, type: 'keydown' }, `Ctrl/Cmd+Enter on a ${p.part}`);
      }
    }
    assert.ok((await log(tab)).opens.every((o) => o.name), 'every open brings the record');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

  test(`${view.name} open: without a handler the view acts as before, and preventDefault in one stops the same action`, { skip }, async () => {
    for (const { why, page, at, gesture, shows: showsIt, without, prevented } of view.builtIn) {
      const act = async (query) => {
        const tab = await open(query, page);
        if (gesture === 'dblclick') await tab.dblclick(at);
        else {
          await tab.focus(at);
          await tab.keyboard.press('ControlOrMeta+Enter');
        }
        await frames(tab);
        const got = await tab.evaluate(showsIt);
        assert.deepEqual(tab.errors, []);
        await tab.close();
        return got;
      };
      assert.deepEqual(await act(''), without, `${why}: without a handler`);
      assert.deepEqual(await act('?open'), without, `${why}: a handler that lets it through`);
      assert.deepEqual(await act('?open=prevent'), prevented, `${why}: preventDefault stops it`);
    }
  });

  test(`${view.name} read-only: it still ${selection ? 'selects and opens' : 'opens'}`, { skip }, async () => {
    const tab = await open('?open&readonly');
    if (selection) {
      await tab.click(parts[0].at(ids.a));
      await frames(tab);
      assert.deepEqual((await log(tab)).selections.at(-1), [String(ids.a)], 'read-only selects');
      await shows(tab, [ids.a], 'and draws it');
    }
    await tab.dblclick(parts[0].at(ids.a));
    await frames(tab);
    assert.equal((await log(tab)).opens.length, 1, 'read-only opens');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });
}
