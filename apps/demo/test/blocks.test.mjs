// The blocks of the showcase, written in React and made for the other frameworks by apps/showcase/tools/blocks. Each one
// is drawn beside the React one, and both are used in the same way: every button, box, tab and field in turn, with what
// a screen reader is told compared after each step. BLOCK_NAMES picks blocks, BLOCKS picks frameworks.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { browserSkip, launch, suiteLock } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';

const skip = browserSkip();
const demo = fileURLToPath(new URL('..', import.meta.url));
const dist = process.env.BLOCKS_DIST ?? `${demo}.blocks`;
const names = process.env.BLOCK_NAMES?.split(',') ?? readdirSync(new URL('../../showcase/src/blocks/', import.meta.url)).filter((one) => one.endsWith('.tsx')).map((one) => one.slice(0, -4));
const frameworks = (process.env.BLOCKS ?? 'vue,svelte,angular').split(',').filter((one) => one !== 'react');
/** How long one block may take, in ms. */
const LIMIT = 20_000;
const STEPS = Number(process.env.BLOCK_STEPS ?? 14);
let server;
let browser;
let free;

before(async () => {
  if (skip) return;
  if (!process.env.BLOCKS_DIST) execFileSync('pnpm', ['exec', 'vite', 'build', '-c', 'blocks.config.ts', '--outDir', dist, '--logLevel', 'error'], { cwd: demo, stdio: 'inherit', timeout: 300_000, killSignal: 'SIGKILL' });
  // The runner of the whole suite holds the lock already.
  if (!process.env.FLOWACT_LOCKED) free = await suiteLock();
  server = await serve(dist);
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  await free?.();
});

/** What is on the screen, as a screen reader hears it, with ids and the order of attributes left out. */
const heard = async (page) => (await page.locator('body').ariaSnapshot()).replace(/ \[cursor=pointer\]/g, '');
const USED = ':is(button, [role=button], [role=tab], [role=checkbox], [role=switch], [role=radio], [role=combobox], [role=menuitem], [role=option], input, textarea, select):not(:disabled, [aria-disabled=true], [type=hidden], [type=file], [aria-hidden=true])';

/** Lets tenths of a second go by, one at a time: a framework draws between two timers of a real clock. */
const pass = async (page, tenths) => { for (let i = 0; i < tenths; i++) await page.clock.runFor(100); };

async function open(framework, name, pages) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce', timezoneId: 'UTC', locale: 'en-US' });
  pages.push(page);
  page.wrong = [];
  // WebKit tells an observer that goes on in the next frame as an error.
  page.on('pageerror', (error) => error.message.startsWith('ResizeObserver loop') || page.wrong.push(error.message.split('\n')[0]));
  page.on('console', (one) => one.type() === 'error' && page.wrong.push(one.text().split('\n')[0]));
  // Random ids are the same in each framework, and time moves only when the test says so.
  await page.addInitScript(() => { let n = 0; Math.random = () => 0.137; crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`; });
  await page.clock.install({ time: new Date('2027-01-19T10:00:00Z') });
  await page.goto(`http://127.0.0.1:${server.address().port}/${framework}.html?name=${name}`);
  await page.waitForFunction(() => document.querySelector('#root')?.childElementCount);
  // Real time stops here, so a thing that counts by itself is as far in both pages.
  await page.clock.pauseAt(new Date('2027-01-19T10:00:10Z'));
  await pass(page, 6);
  return page;
}

/** Uses the next thing that has not been used yet, and says what it was. */
async function step(page, used) {
  const targets = page.locator(USED);
  const all = await targets.evaluateAll((list) => list.map((one, i) => {
    const box = one.getBoundingClientRect();
    const shown = one.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && box.width > 1 && !one.closest('[inert], .fs-toast');
    return shown && { i, what: `${one.role || one.getAttribute('role') || one.localName}/${one.type ?? ''}/${one.ariaLabel || (one.matches('textarea') ? '' : one.textContent.replace(/[\s\u2066-\u2069]/g, '').slice(0, 40)) || one.name || ''}`, writes: one.matches('textarea, input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=button])') && !one.readOnly };
  }).filter(Boolean));
  const next = all.find(({ what }) => !used.has(what));
  if (!next) return undefined;
  used.add(next.what);
  const one = targets.nth(next.i);
  if (next.writes) { await one.focus({ timeout: 3000 }); await pass(page, 1); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('7'); } else await one.click({ timeout: 3000, force: true });
  await pass(page, 7);
  return next.what;
}

const differs = (a, b) => {
  const [left, right] = [a.split('\n'), b.split('\n')];
  const i = left.findIndex((line, at) => line !== right[at]);
  return `React: ${left[i]?.trim()} | here: ${right[i]?.trim()}`;
};

/** The first thing that is not as in React, or undefined. */
async function compare(framework, name) {
  const pages = [];
  try {
    const [react, other] = await Promise.all([open('react', name, pages), open(framework, name, pages)]);
    const box = (page) => page.evaluate(() => [...document.querySelectorAll('#root button, #root h3, #root input:not([type=checkbox], [type=radio], [type=file]), #root table, #root .fs-card')].map((one) => { const { x, y, width, height } = one.getBoundingClientRect(); return [x, y, width, height].map(Math.round); }).filter(([, , width]) => width > 1));
    const [a, b] = await Promise.all([box(react), box(other)]);
    const moved = a.findIndex((one, i) => !b[i] || one.some((side, k) => Math.abs(side - b[i][k]) > 2));
    const used = [new Set(), new Set()];
    let last = 'at first';
    for (let i = 0; i <= STEPS; i++) {
      let [one, two] = await Promise.all([heard(react), heard(other)]);
      // A framework draws a moment after the change, each at its own pace.
      // After that one of the two may be a step behind in something that counts by itself, so each moves alone.
      for (let wait = 0; one !== two && wait < 13; wait++) {
        await Promise.all((wait < 5 ? [react, other] : wait < 9 ? [react] : [other]).map((page) => page.clock.runFor(100)));
        await react.waitForTimeout(60);
        [one, two] = await Promise.all([heard(react), heard(other)]);
      }
      if (one !== two) return `${last}: ${differs(one, two)}`;
      const said = await Promise.all([step(react, used[0]), step(other, used[1])]);
      if (said[0] !== said[1]) return `after ${last}, next is ${said.join(' and ')}`;
      if (!said[0]) break;
      last = `after ${said[0]}`;
    }
    if (moved >= 0) return `the box ${moved} of ${a.length} stands at ${a[moved]} in React and at ${b[moved]} here`;
    if (other.wrong.length && !react.wrong.length) return other.wrong[0];
    return undefined;
  } finally {
    // A page that never stops drawing does not answer this either.
    await Promise.race([Promise.all(pages.map((page) => page.close())), sleep(3000)]);
  }
}

for (const framework of frameworks) {
  test(`every block works in ${framework} as it does in React`, { skip }, async () => {
    const off = [];
    const again = [];
    const run = async (some, at, late) => {
      const left = [...some];
      await Promise.all(Array.from({ length: at }, async () => {
        for (let name; (name = left.pop());) {
          const wrong = await Promise.race([compare(framework, name), sleep(LIMIT).then(() => 'no end in sight')]).catch((error) => error.message.split('\n')[0]);
          if (wrong && late && /Timeout|no end in sight/.test(wrong)) again.push(name);
          else if (wrong) off.push(`${name}: ${wrong}`);
        }
      }));
    };
    const fresh = async () => {
      await Promise.race([browser.close(), sleep(5000)]);
      browser = await launch();
    };
    for (let from = 0; from < names.length; from += 50) {
      if (from) await fresh();
      await run(names.slice(from, from + 50), 8, true);
    }
    // A browser that stops answering says nothing about a block, so those get a new one, with less to do.
    if (again.length) {
      await fresh();
      await run(again, 2, false);
    }
    assert.deepEqual(off.sort(), []);
  });
}
