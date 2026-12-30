// Status pattern and accessibility toggles on screen. Pages take the
// `default` preset with the toggles named in `?a11y=` (theme-query.ts), where a leading `-` turns one off. By default
// the Kanban over-limit cell and blocked drop, the Timeline view over-allocated cell, and the Gantt over-allocated load
// bucket draw the stripe pattern over their color, and draw none with the toggle off; a late Gantt bar keeps its bottom
// line either way; the Scheduler draws no color for an overlap refusal and says it in text. The link underline, letter spacing, and
// weak button fill toggles reach the links, the text of every component and both charts, control text, and the
// ghost buttons. Builds the demo first.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const STRIPES = /repeating-linear-gradient/;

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

/** Opens `page` (with its own query) under the `default` preset with the toggles `a11y` on, once `ready` is drawn. */
async function open(page, a11y, ready) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(`${base}/${page}${page.includes('?') ? '&' : '?'}theme=default${a11y ? `&a11y=${a11y}` : ''}`);
  await tab.waitForFunction((s) => document.documentElement.dataset.fsPreset === 'default' && document.querySelector(s), ready, { timeout: 60_000 });
  await frames(tab);
  return tab;
}
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};
const image = (tab, selector) => tab.$eval(selector, (e) => getComputedStyle(e).backgroundImage);

for (const on of [true, false]) {
  const toggle = on ? '' : '-patterns';
  const want = (got, what) => (on ? assert.match(got, STRIPES, `${what} has the stripes`) : assert.doesNotMatch(got, STRIPES, `${what} has no pattern with the toggle off`));

  test(`Kanban: an over-limit cell and a blocked drop ${on ? 'carry the status pattern by default' : 'lack the status pattern with the toggle off'}`, { skip }, async () => {
    const tab = await open('kanban.html?rows=200', toggle, '.fs-kb-card');
    // In progress allows 8 cards per lane and blocks past that: a ninth card from the store puts the alpha cell over.
    await tab.evaluate(() => window.store.transact((d) => d.add({ id: 99_999, title: 'Over', status: 'doing', team: 'alpha', order: 'zzzz', points: 1 })));
    await tab.waitForSelector('.fs-kb-cell[data-wip=over]');
    want(await image(tab, '.fs-kb-cell[data-wip=over]'), 'the over-limit cell');
    assert.equal(await image(tab, '.fs-kb-cell[data-wip=at]'), 'none', 'a cell at its limit has no pattern');
    // The column head says the state in words beside its color.
    assert.match(await tab.$eval('.fs-kb-colhead[data-wip=blocked] .fs-kb-state', (e) => e.textContent), /\w/, 'the head names the state');
    // A keyboard drag from Ready into the full In progress cell of the same lane.
    await tab.focus('.fs-kb-cell[aria-label^="Ready, Team beta,"] .fs-kb-card');
    await tab.keyboard.press('Space');
    await tab.keyboard.press('ArrowRight');
    await tab.waitForSelector('.fs-kb-cell[data-drop=blocked]');
    want(await image(tab, '.fs-kb-cell[data-drop=blocked]'), 'the blocked drop cell');
    await tab.keyboard.press('Escape');
    await close(tab);
  });

  test(`Timeline view: an over-allocated load cell ${on ? 'carries the status pattern by default' : 'lacks the status pattern with the toggle off'}`, { skip }, async () => {
    const tab = await open('timeline-view-output.html?load=1', toggle, '.fs-tl-cell[data-over]');
    want(await image(tab, '.fs-tl-cell[data-over]'), 'the over-allocated cell');
    assert.doesNotMatch(await image(tab, '.fs-tl-cell:not([data-over])'), STRIPES, 'a cell within capacity has no pattern');
    await close(tab);
  });

  test(`Gantt: an over-allocated load bucket ${on ? 'carries the status pattern by default' : 'lacks the status pattern with the toggle off'}; a late bar keeps its bottom line`, { skip }, async () => {
    const tab = await open('gantt.html?resources=50&preview=sync', toggle, '.fs-gantt-bucket[data-over]');
    want(await image(tab, '.fs-gantt-bucket[data-over]'), 'the over-allocated bucket');
    assert.doesNotMatch(await image(tab, '.fs-gantt-bucket:not([data-over])'), STRIPES, 'a bucket within capacity has no pattern');
    // The late mark is a line form: an inset line at the bar's bottom that an on-time bar does not have.
    const line = (s) => tab.$eval(s, (e) => /inset/.test(getComputedStyle(e).boxShadow) && /0px -3px 0px/.test(getComputedStyle(e).boxShadow));
    assert.ok(await line('.fs-gantt-bar[data-late]:not([data-selected])'), 'a late bar has the bottom line');
    assert.ok(!(await line('.fs-gantt-bar:not([data-late]):not([data-selected])')), 'an on-time bar has none');
    await close(tab);
  });
}

test('Scheduler: with the status pattern toggle on, an overlap refusal is said in text and paints nothing', { skip }, async () => {
  const tab = await open('scheduler.html?view=resource-day&events=0&resources=4&overlap=1', 'patterns', '.fs-sched-lane');
  const HOUR = 3_600_000;
  const ev = (id, row) => ({ id, title: `Ev ${id}`, start: ANCHOR + 9 * HOUR, end: ANCHOR + 10 * HOUR, assignees: [{ resource: row }] });
  await tab.evaluate((rs) => window.store.transact((d) => rs.forEach((r) => d.add(r))), [ev('a', 'p0'), ev('b', 'p1')]);
  const b = `.fs-sched-lane[data-row="2"] [data-key="b@${ANCHOR + 9 * HOUR}"]`;
  await tab.waitForSelector(b);
  // Patterned boxes in the view; the hour and column lines are repeating gradients too, so they are left out.
  const look = () => tab.evaluate(() => [...document.querySelectorAll('.fs-sched-main *')].filter((e) => !e.matches('.fs-sched-lane, .fs-sched-times > *') && /repeating-linear-gradient/.test(getComputedStyle(e).backgroundImage)).length);
  const before = await look();
  await tab.focus(b);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowUp');
  await tab.keyboard.press('Enter');
  assert.match(await tab.$eval('.fs-sched [role=status]', (e) => e.textContent), /^Not moved: Ev b would overlap on Hana Seo, /, 'the refusal is text');
  assert.ok(await tab.$(b), 'the event stays in its row');
  assert.equal(await look(), before, 'no pattern drawn for the refusal');
  await close(tab);
});

test('the link underline toggle underlines links and link buttons; off, they have no underline', { skip }, async () => {
  for (const [page, links] of [['theme-gallery.html', '.theme-page a'], ['ui-kit.html', '.fs-btn[data-variant=link]:not(.is-hover)']]) {
    for (const on of [true, false]) {
      const tab = await open(page, on ? 'underline' : '', links);
      const lines = await tab.$$eval(links, (es) => [...new Set(es.map((e) => getComputedStyle(e).textDecorationLine))]);
      assert.deepEqual(lines, [on ? 'underline' : 'none'], `${page} ${on ? 'on' : 'off'}`);
      await close(tab);
    }
  }
});

/** Component base pages, the roots of their components, and what shows they are drawn. */
const COMPONENTS = [
  ['grid.html', '.fs-grid', '.fs-grid-text'],
  ['gantt.html', '.fs-gantt', '.fs-gantt-bar'],
  ['scheduler.html', '.fs-sched', '.fs-sched-ev'],
  ['kanban.html?rows=200', '.fs-kb', '.fs-kb-card'],
  ['timeline-view.html', '.fs-tl', '.fs-tl-item'],
  ['time-editor.html', '.fs-time-editor, .fs-time-range, .fs-recurrence', '.fs-time-editor'],
  ['graph.html', '.fs-graph', '.fs-graph-node'],
  ['chart.html', '.fs-chart, .fs-chart-table', '.fs-chart text'],
  ['chart-plot.html', '.fs-plot, .fs-chart-table', '.fs-plot text'],
];

test('the letter spacing toggle spaces the text of every component by about 0.02em; off, the text has normal spacing', { skip, timeout: 240_000 }, async () => {
  for (const [page, roots, ready] of COMPONENTS) {
    for (const on of [true, false]) {
      const tab = await open(page, on ? 'spacing' : '', ready);
      // Text outside controls, which the next test checks; the avatar's initials have their own spacing.
      const texts = await tab.evaluate((roots) => {
        const out = [];
        for (const root of document.querySelectorAll(roots))
          for (const e of [root, ...root.querySelectorAll('*')]) {
            if (e.closest('button, select, input, textarea, .fs-btn, .fs-avatar') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
            const s = getComputedStyle(e);
            out.push({ name: `${e.parentElement?.tagName}.${e.parentElement?.getAttribute('class')} > ${e.tagName}.${e.getAttribute('class')}`, spacing: s.letterSpacing, size: parseFloat(s.fontSize) });
          }
        return out;
      }, roots);
      assert.ok(texts.length > 0, `${page}: text found`);
      // `normal` is 0. An em spacing is a length from the element that sets it, so text in a smaller or larger font
      // inside the root takes the root's 0.02em: between 0.01em and 0.03em of its own size.
      // A box that hides its text with a 0 font size (a milestone diamond) shows no letters.
      const wrong = texts.filter((t) => {
        if (t.size === 0) return false;
        const em = (parseFloat(t.spacing) || 0) / t.size;
        return on ? em < 0.01 || em > 0.03 : em !== 0;
      });
      assert.deepEqual([...new Set(wrong.map((t) => `${t.name} ${t.spacing} at ${t.size}px`))], [], `${page} ${on ? 'on' : 'off'}`);
      await close(tab);
    }
  }
});

/** Control text: native controls, buttons, segments, tabs, menu items, and chips. */
const CONTROLS = 'button, select, textarea, input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=hidden]), .fs-btn, .fs-seg-item, .fs-tab, .fs-item, .fs-badge';

test('the letter spacing toggle spaces control text by about 0.02em; off, controls keep the interface style tracking', { skip, timeout: 240_000 }, async () => {
  const failed = [];
  const found = new Set();
  for (const [page, roots, ready] of [...COMPONENTS, ['ui-kit.html', '.uk-main', '.fs-btn']]) {
    for (const on of [true, false]) {
      const tab = await open(page, on ? 'spacing' : '', ready);
      const controls = await tab.evaluate(([roots, controls]) => {
        const out = [];
        for (const root of document.querySelectorAll(roots))
          for (const e of root.querySelectorAll(controls)) {
            if (e.closest('.fs-avatar') || !(e.textContent.trim() || e.value || e.placeholder)) continue;
            const s = getComputedStyle(e);
            out.push({ name: `${e.tagName}.${e.getAttribute('class')}`, spacing: s.letterSpacing, size: parseFloat(s.fontSize), tracking: parseFloat(s.getPropertyValue('--fs-control-tracking')) || 0 });
          }
        return out;
      }, [roots, CONTROLS]);
      if (controls.length) found.add(page);
      // Off, a control keeps its own tracking (0 in the default preset's interface style) or the browser's normal.
      const wrong = controls.filter((c) => {
        const em = (parseFloat(c.spacing) || 0) / c.size;
        return on ? em < 0.01 || em > 0.035 : em !== 0 && Math.abs(em - c.tracking) > 0.001;
      });
      for (const c of new Set(wrong.map((c) => `${page} ${on ? 'on' : 'off'}: ${c.name} ${c.spacing} at ${c.size}px`))) failed.push(c);
      await close(tab);
    }
  }
  // The Gantt, graph, and createChart base pages show no text control.
  assert.deepEqual([...found], ['grid.html', 'scheduler.html', 'kanban.html?rows=200', 'timeline-view.html', 'time-editor.html', 'chart-plot.html', 'ui-kit.html'], 'pages with controls');
  assert.deepEqual(failed, []);
});

test('the weak button fill toggle fills every ghost button with gray 3; off, ghost buttons are transparent', { skip, timeout: 240_000 }, async () => {
  for (const [page, , ready] of [...COMPONENTS.filter(([p]) => /^(grid|kanban|time-editor)/.test(p)), ['ui-kit.html', '', '.fs-btn']]) {
    for (const on of [true, false]) {
      const tab = await open(page, on ? 'buttonFill' : '', ready);
      const fills = await tab.$$eval('.fs-btn[data-variant=ghost]:not([aria-pressed=true], .is-hover, .is-press, :disabled)', (es) => [...new Set(es.map((e) => getComputedStyle(e).backgroundColor))]);
      const gray3 = await tab.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fs-button-fill').trim());
      assert.ok(fills.length > 0, `${page}: ghost buttons found`);
      if (on) {
        assert.notEqual(gray3, 'transparent', 'the toggle sets a fill');
        assert.equal(fills.length, 1, `${page}: one fill ${fills}`);
        assert.notEqual(fills[0], 'rgba(0, 0, 0, 0)', `${page}: ghost buttons are filled`);
      } else assert.deepEqual(fills, ['rgba(0, 0, 0, 0)'], `${page}: ghost buttons are transparent`);
      await close(tab);
    }
  }
});
