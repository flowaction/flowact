// Gantt markers on gantt.html?markers: each marker sits at the scale x of
// its time within 1 px, before and after a zoom; the scale reaches a marker before every task; markers span the rows in
// view and follow vertical scroll with the label kept under the scale; the label and description are text in the
// accessibility tree and no marker takes focus; a `markers` prop change goes through the setter, not a new Gantt.
// axe finds no serious or critical violation with markers drawn. Builds the demo into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { PROJECT_START } from '../src/gantt-scenario.ts';

const skip = browserSkip();
const DAY = 1440;
const KICKOFF = PROJECT_START - 14 * DAY;
const FREEZE = PROJECT_START + 9 * DAY + 240;
const TODAY = PROJECT_START + 4 * DAY;
const RELEASE = [PROJECT_START + 16 * DAY - 480, PROJECT_START + 19 * DAY - 480];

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
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(fw) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${fw === 'vanilla' ? 'gantt.html' : `gantt-${fw}.html`}?markers&tasks=500`);
  await tab.waitForFunction(() => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0);
  await frames(tab);
  tab.errors = errors;
  return tab;
}

/** Scrolls the timeline so `t` is 300 px from its left edge, then reads the marker labelled `label` in content px. */
const markerAt = async (tab, t, label) => {
  await tab.evaluate((t) => {
    const r = document.querySelector('.fs-gantt-right');
    r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
  }, t);
  await frames(tab);
  return tab.evaluate((label) => {
    const r = document.querySelector('.fs-gantt-right');
    const box = r.getBoundingClientRect();
    const el = [...document.querySelectorAll('.fs-gantt-markers .fs-gantt-marker')].find((m) => m.querySelector('.fs-gantt-marker-label').textContent === label);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const head = document.querySelector('.fs-gantt-scale').getBoundingClientRect().bottom;
    const lab = el.querySelector('.fs-gantt-marker-label').getBoundingClientRect();
    const desc = el.querySelector('.fs-gantt-marker-desc').getBoundingClientRect();
    return {
      left: b.left - box.left + r.scrollLeft,
      right: b.right - box.left + r.scrollLeft,
      top: b.top,
      bottom: b.bottom,
      viewTop: head,
      viewBottom: box.top + r.clientHeight,
      labelTop: lab.top,
      descSize: [desc.width, desc.height],
      range: el.hasAttribute('data-range'),
      className: el.className,
      layer: el.closest('.fs-gantt-layer').dataset.layer,
    };
  }, label);
};

/** A line's 2 px stroke is centered on its x; a band runs from its start's x to its end's. */
async function assertPlaced(tab, why) {
  const [x0, freeze, rs, re] = await tab.evaluate((ts) => ts.map((t) => window.gantt.xOf(t)), [KICKOFF, FREEZE, ...RELEASE]);
  const line = await markerAt(tab, FREEZE, 'Design freeze');
  assert.ok(line, `${why}: Design freeze drawn`);
  assert.ok(Math.abs(line.left + 1 - freeze) <= 1, `${why}: line center ${line.left + 1}, scale x ${freeze}`);
  assert.equal(line.range, false);
  assert.equal(line.layer, 'markers', `${why}: drawn in the markers layer`);
  const band = await markerAt(tab, RELEASE[0], 'Release window');
  assert.ok(band?.range, `${why}: Release window is a band`);
  assert.ok(Math.abs(band.left + 1 - rs) <= 1 && Math.abs(band.right + 1 - re) <= 1, `${why}: band ${band.left + 1}..${band.right + 1}, scale ${rs}..${re}`);
  assert.match(band.className, /\bdemo-release\b/);
  const kickoff = await markerAt(tab, KICKOFF, 'Kickoff');
  assert.ok(kickoff && Math.abs(kickoff.left + 1 - x0) <= 1, `${why}: Kickoff at ${kickoff?.left + 1}, scale x ${x0}`);
  return line;
}

for (const fw of FRAMEWORKS)
  test(`${fw}: markers sit at their scale x within 1 px before and after zoom, span the rows, and change through the setter`, { skip }, async () => {
    const tab = await open(fw);
    const first = await tab.evaluate(() => ({ origin: window.gantt.timeAt(0), firstTask: Math.min(...window.store.ids().map((id) => window.store.get(id).start).filter((s) => typeof s === 'number')) }));
    assert.ok(first.origin <= KICKOFF && KICKOFF < first.firstTask, `scale from ${first.origin} covers Kickoff ${KICKOFF}, before the first task ${first.firstTask}`);
    const day = await assertPlaced(tab, 'day zoom');
    const today = await tab.evaluate((t) => {
      const r = document.querySelector('.fs-gantt-right');
      r.scrollLeft = Math.max(0, window.gantt.xOf(t) - 300);
      return new Promise((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const el = document.querySelector('.fs-gantt-today');
            const marker = document.querySelector('.fs-gantt-marker');
            done({ x: el.getBoundingClientRect().left - r.getBoundingClientRect().left + r.scrollLeft + 1, want: window.gantt.xOf(t), sameLayer: el.parentElement === marker?.parentElement });
          }),
        ),
      );
    }, TODAY);
    assert.ok(Math.abs(today.x - today.want) <= 1 && today.sameLayer, `today line at ${today.x}, scale x ${today.want}, in the markers' layer: ${today.sameLayer}`);
    assert.ok(day.top <= day.viewTop && day.bottom >= day.viewBottom, `line spans the rows in view: ${day.top}..${day.bottom} over ${day.viewTop}..${day.viewBottom}`);
    assert.ok(Math.abs(day.labelTop - day.viewTop - 2) <= 1, `label under the scale: ${day.labelTop} vs ${day.viewTop}`);
    assert.ok(day.descSize[0] <= 1 && day.descSize[1] <= 1, `description visually hidden: ${day.descSize}`);

    await tab.evaluate(() => (document.querySelector('.fs-gantt-right').scrollTop = 3000));
    await frames(tab);
    const scrolled = await markerAt(tab, FREEZE, 'Design freeze');
    assert.ok(scrolled.top <= scrolled.viewTop && scrolled.bottom >= scrolled.viewBottom, `after vertical scroll the line spans the rows in view: ${scrolled.top}..${scrolled.bottom}`);
    assert.ok(Math.abs(scrolled.labelTop - scrolled.viewTop - 2) <= 1, `after vertical scroll the label stays under the scale: ${scrolled.labelTop}`);

    const root = await tab.evaluate(() => (window.firstRoot = document.querySelector('.fs-gantt')) !== null);
    assert.ok(root);
    await tab.evaluate(() => window.demo.zoom('week'));
    await frames(tab);
    await assertPlaced(tab, 'week zoom');
    await tab.evaluate(() => window.demo.zoom('day'));
    await frames(tab);
    await assertPlaced(tab, 'day zoom again');

    const name = await tab.locator('.fs-gantt-marker', { hasText: 'Design freeze' }).ariaSnapshot();
    assert.match(name, /Design freeze/, `label in the accessibility tree: ${name}`);
    assert.match(name, /No scope change after this time/, `description in the accessibility tree: ${name}`);
    const focusable = await tab.evaluate(() => [...document.querySelectorAll('.fs-gantt-markers *')].filter((e) => e.tabIndex >= 0 || e.hasAttribute('role') || e.hasAttribute('aria-label')).length);
    assert.equal(focusable, 0, 'markers take no focus and carry no role');

    const moved = FREEZE + DAY;
    await tab.evaluate((at) => window.demo.markers([{ at, label: 'Moved' }]), moved);
    await frames(tab);
    const after = await markerAt(tab, moved, 'Moved');
    const x = await tab.evaluate((t) => window.gantt.xOf(t), moved);
    assert.ok(after && Math.abs(after.left + 1 - x) <= 1, `moved marker at ${after?.left + 1}, scale x ${x}`);
    assert.equal(await tab.evaluate(() => document.querySelectorAll('.fs-gantt-marker').length), 1, 'the old markers are gone');
    assert.equal(await tab.evaluate(() => document.querySelector('.fs-gantt') === window.firstRoot), true, 'the setter keeps the Gantt');
    assert.ok(await tab.evaluate((k) => window.gantt.timeAt(0) > k, KICKOFF), 'the scale no longer reaches back to the removed Kickoff');
    assert.deepEqual(tab.errors, []);
    await tab.close();
  });

test('axe finds no serious or critical violation with markers drawn', { skip }, async () => {
  const tab = await open('vanilla');
  await markerAt(tab, FREEZE, 'Design freeze');
  await tab.addScriptTag({ path: new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url).pathname });
  const v = await tab.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes.length}`));
  assert.deepEqual(v, []);
  await tab.close();
});

test('the today line follows now each minute, today false draws none, and a time passed as today is refused', { skip }, async () => {
  const tab = await open('vanilla');
  const got = await tab.evaluate(async (t) => {
    const ticks = [];
    const set = window.setInterval;
    window.setInterval = (f) => ticks.push(f);
    const host = document.body.appendChild(document.createElement('div'));
    host.style.cssText = 'width:1000px;height:400px';
    let at = t;
    const gantt = window.createGantt(host, { ...window.ganttOptions, now: () => at });
    window.setInterval = set;
    const line = () => {
      const el = host.querySelector('.fs-gantt-today');
      const pane = host.querySelector('.fs-gantt-right');
      return el && Math.abs(el.getBoundingClientRect().left + 1 - pane.getBoundingClientRect().left + pane.scrollLeft - gantt.xOf(at)) <= 1;
    };
    const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    gantt.scrollToTime(t - 1440);
    await frame();
    const out = [line()];
    at += 1440;
    for (const f of ticks) f();
    await frame();
    out.push(line());
    gantt.update({ today: false });
    await frame();
    out.push(host.querySelector('.fs-gantt-today'));
    for (const today of [t, null]) {
      try {
        gantt.update({ today });
      } catch (e) {
        out.push(e.name);
      }
    }
    gantt.destroy();
    host.remove();
    return out;
  }, TODAY);
  assert.deepEqual(got, [true, true, null, 'TypeError', 'TypeError']);
});

test('scrollToRecord brings the row and the bar of a far task into view and leaves focus', { skip }, async () => {
  const tab = await open('vanilla');
  const got = await tab.evaluate(async () => {
    const id = window.store.ids().at(-1);
    document.activeElement?.blur?.();
    const found = [window.gantt.scrollToRecord(id), window.gantt.scrollToRecord('nope')];
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const bar = document.querySelector(`.fs-gantt-bar[data-id="${CSS.escape(String(id))}"]`)?.getBoundingClientRect();
    const pane = document.querySelector('.fs-gantt-right').getBoundingClientRect();
    return { found, seen: bar !== undefined && bar.top >= pane.top && bar.bottom <= pane.bottom && bar.left < pane.right && bar.right > pane.left, focus: document.activeElement === document.body };
  });
  assert.deepEqual(got, { found: [true, false], seen: true, focus: true });
});
