// What the grid-row-*.test.mjs files share: the build of test/grid-rows-fixture, a browser, and an opener.
import { after, before } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

export const skip = browserSkip();
export const WRAPPERS = ['vanilla', 'react', 'vue', 'angular', 'svelte'];

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(fixtureDist('grid-rows-fixture', { config: true }));
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

export const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

export async function open(name, query = '', wrapper = 'vanilla') {
  const tab = await browser.newPage({ viewport: { width: 1000, height: 600 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  tab.setDefaultTimeout(5000);
  tab.errors = [];
  tab.on('pageerror', (e) => tab.errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && tab.errors.push(m.text()));
  await tab.goto(`${base}?case=${name}&wrapper=${wrapper}${query && `&${query}`}`);
  await tab.waitForFunction(() => window.grid && document.querySelector('.fs-grid-body [role=row]')).catch((e) => Promise.reject(new Error(tab.errors.join('\n') || e.message)));
  await frames(tab);
  return tab;
}

/** The first data cell of each body row on the page, top to bottom. */
export const ids = (tab, col = 'id') =>
  tab.evaluate((col) => {
    const at = [...document.querySelectorAll('[role=columnheader]')].find((h) => h.dataset.id === col || h.textContent.trim().toLowerCase() === col)?.getAttribute('aria-colindex');
    return [...document.querySelectorAll('.fs-grid [role=row]')]
      .filter((r) => r.getClientRects().length > 0 && !r.classList.contains('fs-grid-head'))
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((r) => r.querySelector(`[role=gridcell][aria-colindex="${at}"]`)?.textContent ?? '');
  }, col);

/** Whether the page still has the grid it started with: a changed prop reached its setter and made no new one. */
export const sameGrid = (tab) => tab.evaluate(() => window.first !== undefined && window.grid === window.first);
export const said = (tab) => tab.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join(' ').trim());
/** The body cell that reads `text` and nothing else. */
export const cell = (tab, text) => tab.locator('[role=gridcell]').filter({ hasText: new RegExp(`^${text}$`) }).first();
/** The box of the row whose id cell reads `id`. */
export const rowBox = (tab, id) => cell(tab, id).locator('xpath=..').boundingBox();
