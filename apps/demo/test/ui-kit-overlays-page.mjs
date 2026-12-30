// What the feedback, select and overlay scenarios of the basic UI kit use on top of ui-basics-page.mjs.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';

export const button = (at, name) => at.getByRole('button', { name, exact: true });

/** What the page reported since the last call, in order. */
export const reported = (page) => page.evaluate(() => window.log.splice(0));

/** Reads until the answer is `want`, for three seconds, then fails with the last answer. */
export async function eventually(read, want, what) {
  let got;
  for (const end = Date.now() + 3000; Date.now() < end; await new Promise((next) => setTimeout(next, 30))) {
    got = await read();
    if (isDeepStrictEqual(got, want)) return;
  }
  assert.deepEqual(got, want, ...(what ? [what] : []));
}

/** The reports of the page, collected until they are `want`. */
export async function reports(page, want, what) {
  const all = [];
  await eventually(async () => (all.push(...(await reported(page))), all), want, what);
}

/** The name of the focused element, `body` when nothing has focus. */
export const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'body';
    const by = el.getAttribute('aria-labelledby')?.split(' ').map((id) => document.getElementById(id)?.textContent.trim()).join(' ');
    return by || el.getAttribute('aria-label') || el.labels?.[0]?.textContent.trim() || el.textContent.trim().slice(0, 60);
  });

export const pause = (page, ms) => page.waitForTimeout(ms);

/** The box of what a locator finds, once two reads in a row agree: an animation has ended. */
export async function restingBox(locator) {
  let last;
  for (let tries = 0; tries < 60; tries++) {
    const box = await locator.boundingBox();
    if (box && isDeepStrictEqual(box, last)) return box;
    last = box;
    await new Promise((next) => setTimeout(next, 50));
  }
  assert.fail('it never came to rest');
}

/** The page behind can be scrolled with the wheel. */
export async function wheelMoves(page) {
  const top = () => page.evaluate(() => scrollY);
  const before = await top();
  await page.mouse.wheel(0, before > 0 ? -120 : 120);
  await pause(page, 250);
  const moved = (await top()) !== before;
  await page.evaluate((y) => scrollTo(0, y), before);
  return moved;
}
