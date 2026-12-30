// Inline options on the four wrapper pages (`gantt-<fw>.html?inline`, `scheduler-<fw>.html?inline`). The page passes
// an option whose change recreates the view as a value built again on every render, the way an app that writes it in
// its markup does, and `window.demo.bump()` renders the parent with nothing else changed. The shared rule in
// inline-options.mjs says what must hold. Builds the demo first. Needs Chrome (CHROME_PATH or the macOS default).
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { inlineOptions } from './inline-options.mjs';

const skip = browserSkip();
const frameworks = ['react', 'vue', 'angular', 'svelte'];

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

/** Opens `page` for `fw` with `?inline` and waits for the view and the first render. */
const opener = (page, ready) => async (fw) => {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/${page}-${fw}.html?inline`);
  await tab.waitForFunction(ready);
  await tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  tab.errors = errors;
  return tab;
};

inlineOptions({
  test,
  skip,
  frameworks,
  open: opener('gantt', () => window.gantt && window.demo && performance.getEntriesByName('fs:first-render').length > 0),
  view: {
    name: 'Gantt',
    keys: 'zoomLevels array',
    engine: 'gantt',
    root: '.fs-gantt',
    scroller: '.fs-gantt-right',
    // A dated task half way down the list: `focusBar` scrolls both panes to its bar and focuses it.
    reach: () => {
      const dated = window.store.ids().filter((id) => typeof window.store.get(id).start === 'number');
      window.gantt.focusBar(dated[Math.floor(dated.length / 2)]);
    },
    // The inline levels draw the day level twice as wide as the default ones, so 80 px is one day only while they are in force.
    shows: () => Math.round(window.gantt.timeAt(80) - window.gantt.timeAt(0)),
    expect: 1440,
  },
});

inlineOptions({
  test,
  skip,
  frameworks,
  open: opener('scheduler', () => window.scheduler && window.demo && performance.getEntriesByName('fs:first-render').length > 0),
  view: {
    name: 'Scheduler',
    keys: 'views array and hours object',
    engine: 'scheduler',
    root: '.fs-sched',
    scroller: '.fs-sched-tg',
    reach: () => {
      const pane = document.querySelector('.fs-sched-tg');
      pane.scrollTop = Math.round((pane.scrollHeight - pane.clientHeight) / 2);
      document.querySelector('.fs-sched-ev').focus();
    },
    shows: () => ({
      views: [...document.querySelectorAll('.fs-sched-bar [data-view]')].map((b) => b.dataset.view),
      hours: document.querySelector('.fs-sched').style.getPropertyValue('--fs-sched-hours'),
    }),
    expect: { views: ['week', 'day', 'month'], hours: '22' },
  },
});
