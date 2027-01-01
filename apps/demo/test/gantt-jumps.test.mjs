// `barJumps` (`ganttBarJumps`) and `stickyContent` on test/gantt-plan-fixture: the button of a row whose bar is out of
// view, Alt+G from a table row and from a bar, and the text of a long bar that stays in view, in both directions, and
// the options through each wrapper. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist, fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('gantt-plan-fixture'));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** The plan from the 2nd to the 10th, and a task of four months, L, from the 2nd. */
async function open({ dir = 'ltr', options = {} } = {}) {
  const tab = await browser.newPage({ viewport: { width: 900, height: 500 } });
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.gantt);
  await tab.evaluate(
    ([dir, options]) => {
      document.getElementById('root').style.direction = dir;
      window.make({
        barJumps: window.lib.ganttBarJumps,
        stickyContent: true,
        barContent: (el, { record }) => {
          el.append(Object.assign(document.createElement('span'), { textContent: record.name }));
          return { update() {}, destroy() {} };
        },
        scheduler: undefined,
        ...options,
      });
      window.store.transact((d) => d.add({ id: 'L', name: 'Long', start: window.at(2), end: window.at(2, 17) + 120 * 1440 }));
    },
    [dir, options],
  );
  await frames(tab);
  return tab;
}
const close = async (tab) => {
  assert.deepEqual(tab.errors, []);
  await tab.close();
};
/** The buttons as [name, px from the edge of the timeline it is at]. */
const jumps = (tab) =>
  tab.evaluate(() => {
    const el = document.querySelector('.fs-gantt-right');
    const r = el.getBoundingClientRect();
    return [...document.querySelectorAll('.fs-gantt-jump')].map((b) => {
      const at = b.getBoundingClientRect();
      const side = b.parentElement.dataset.side;
      return [b.getAttribute('aria-label'), side, Math.round(side === 'left' ? at.left - r.left - el.clientLeft : r.left + el.clientLeft + el.clientWidth - at.right), b.tabIndex];
    });
  });
const inView = (tab, id) =>
  tab.evaluate((id) => {
    const [b, r] = [document.querySelector(`.fs-gantt-bar[data-id=${id}]`), document.querySelector('.fs-gantt-right')].map((e) => e?.getBoundingClientRect());
    return Boolean(b) && b.right > r.left && b.left < r.right;
  }, id);
const to = async (tab, days) => {
  await tab.evaluate((days) => window.gantt.scrollToTime(window.at(1) + days * 1440), days);
  await frames(tab);
};
const live = (tab) => tab.evaluate(() => document.querySelector('.fs-gantt-live').textContent.replace(/\u200b/g, ''));

for (const dir of ['ltr', 'rtl']) {
  const [before, past] = dir === 'rtl' ? ['right', 'left'] : ['left', 'right'];
  test(`a row whose bar is out of view has a button at that edge, which goes to the bar, ${dir}`, { skip }, async () => {
    const tab = await open({ dir });
    assert.deepEqual(await jumps(tab), []);
    await to(tab, 60);
    const all = await jumps(tab);
    assert.ok(all.length >= 3);
    assert.ok(all.every(([, side, px, stop]) => side === before && px === 4 && stop === -1), JSON.stringify(all));
    assert.ok(!all.some(([name]) => name.includes('Long')), 'a bar in view has none');
    // A scroll by a little keeps it at the edge.
    await tab.evaluate(() => document.querySelector('.fs-gantt-right').scrollBy(7, 0));
    await frames(tab);
    assert.ok((await jumps(tab)).every(([, , px]) => px === 4));
    const name = (await jumps(tab)).find(([n]) => n.startsWith('Go to Cut'))[0];
    assert.match(name, /^Go to Cut.*, 2026-11-\d\d$/);
    await tab.getByRole('button', { name }).click();
    await frames(tab);
    assert.equal(await inView(tab, 'C'), true);
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.id), 'C');
    // The other edge.
    await tab.evaluate(() => window.store.transact((d) => d.add({ id: 'F', name: 'Far', start: window.at(1) + 99 * 1440, end: window.at(1, 17) + 101 * 1440 })));
    await frames(tab);
    assert.deepEqual((await jumps(tab)).filter(([n]) => n.includes('Far')), [['Go to Far, 2027-02-08', past, 4, -1]]);
    // No scroll gets to a bar outside the range.
    await tab.evaluate(() => window.gantt.update({ timeRange: { from: window.at(1, 0), to: window.at(1, 0) + 60 * 1440 } }));
    await frames(tab);
    assert.ok(!(await jumps(tab)).some(([n]) => n.includes('Far')));
    await close(tab);
  });

  test(`the text of a long bar stays in view, ${dir}`, { skip }, async () => {
    const tab = await open({ dir });
    const text = () =>
      tab.evaluate((rtl) => {
        const el = document.querySelector('.fs-gantt-right');
        const [t, r] = [document.querySelector('.fs-gantt-bar[data-id=L] .fs-gantt-content').getBoundingClientRect(), el.getBoundingClientRect()];
        return Math.round(rtl ? r.left + el.clientLeft + el.clientWidth - t.right : t.left - r.left - el.clientLeft);
      }, dir === 'rtl');
    assert.ok((await text()) > 20, 'at the start of the bar');
    await to(tab, 30);
    assert.equal(await text(), 0);
    await to(tab, 60);
    assert.equal(await text(), 0);
    await close(tab);
    const plain = await open({ dir, options: { stickyContent: false } });
    await to(plain, 30);
    assert.equal(await plain.evaluate(() => getComputedStyle(document.querySelector('.fs-gantt-bar[data-id=L] .fs-gantt-content')).position), 'absolute');
    await close(plain);
  });
}

test('Alt+G goes to the bar of the row with the focus, says so, and leaves the focus', { skip }, async () => {
  const tab = await open();
  await to(tab, 60);
  await tab.evaluate(() => [...document.querySelectorAll('[role=gridcell],[role=rowheader]')].find((c) => c.textContent.startsWith('Cut')).focus());
  const focused = () => tab.evaluate(() => document.activeElement.textContent);
  const was = await focused();
  assert.ok(was.startsWith('Cut'));
  await tab.keyboard.press('Alt+g');
  await frames(tab);
  assert.equal(await inView(tab, 'C'), true);
  assert.equal(await focused(), was);
  assert.match(await live(tab), /^Cut.*, 2026-11-\d\d to 2026-11-\d\d, in view$/);
  // From a bar the chart was scrolled away from.
  await tab.evaluate(() => window.gantt.focusTask?.('A') ?? document.querySelector('.fs-gantt-bar[data-id=A]').focus());
  await to(tab, 60);
  await tab.keyboard.press('Alt+g');
  await frames(tab);
  assert.equal(await inView(tab, 'A'), true);
  await close(tab);
});

test('each wrapper passes the options on', { skip }, async () => {
  const demo = await serve(demoDist());
  for (const page of ['gantt-react', 'gantt-vue', 'gantt-svelte', 'gantt-angular']) {
    const tab = await browser.newPage({ viewport: { width: 900, height: 600 } });
    await tab.goto(`http://127.0.0.1:${demo.address().port}/${page}.html?tasks=40&jumps`);
    await tab.waitForFunction(() => document.querySelector('.fs-gantt.fs-gantt-sticky .fs-gantt-jump'));
    await tab.close();
  }
  demo.close();
});
