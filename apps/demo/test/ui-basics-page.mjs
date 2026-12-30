// What the basic UI kit scenarios use to talk to a page: role, name, focus and the value the app stored.
// Only the three places a look is measured name a class of @flowact/ui-css; nothing here reads an attribute of the
// behaviour library, so the same scenarios would hold if the kit were rebuilt on another one.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const AXE = createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js');

export const trigger = (name) => `[role=combobox][aria-label="${name}"]`;
// By accessible name, not by text: an option's label sits in a span of its own, which `:text-is` would match instead.
export const option = (text) => `[role=listbox]:visible >> role=option[name="${text}"s]`;
export const press = (text) => `button:text-is("${text}")`;

/** The page has drawn once. Every framework page marks it, so the tests wait for the same thing. */
export const drawn = () => performance.getEntriesByName('fs:first-render').length > 0;

/** Two frames and a tick: long enough for every framework to have drawn again. */
export const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 30)))));

export const focusName = (page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    return `${element?.getAttribute('role') ?? element?.localName}:${element?.getAttribute('aria-label') ?? element?.textContent?.trim().slice(0, 24)}`;
  });

export const opened = (page) =>
  page
    .locator('[role=listbox]:visible')
    .first()
    .waitFor({ state: 'visible', timeout: 2000 })
    .catch(() => assert.fail('the list did not open'));

export const closed = (page) =>
  page
    .waitForFunction(() => ![...document.querySelectorAll('[role=listbox]')].some((list) => list.checkVisibility()), null, { timeout: 2000 })
    .catch(() => assert.fail('the list is still open'));

export const onTrigger = (page, name) =>
  page
    .waitForFunction((selector) => document.activeElement === document.querySelector(selector), trigger(name), { timeout: 2000 })
    .catch(async () => assert.fail(`focus is on ${await focusName(page)}, not the ${name} trigger`));

export const label = async (page, name) => (await page.textContent(trigger(name))).trim();

/** Every option on screen is what a pointer at its centre hits. */
export const uncovered = (page) =>
  page.evaluate(() => {
    const list = [...document.querySelectorAll('[role=listbox]')].find((element) => element.checkVisibility());
    return [...list.querySelectorAll('[role=option]')]
      .filter((item) => {
        const box = item.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return !item.contains(hit);
      })
      .map((item) => item.textContent);
  });

/** Clicks without a pointer, so a control can change while a list is open. */
export const quietPress = (page, where, text) =>
  page.evaluate(
    ([where, text]) => {
      const found = [...document.querySelectorAll(`${where} button`)].find((button) => button.textContent.trim() === text);
      if (!found) throw new Error(`no ${text} button in ${where}`);
      found.click();
    },
    [where, text],
  );

/** What the open list offers, in order. A framework's template may leave whitespace around a label; the test reads words. */
export const optionTexts = (page) => page.locator('[role=listbox]:visible [role=option]').allTextContents().then((all) => all.map((text) => text.trim()));

/** The label of the option the open list shows as chosen. */
export const chosen = async (page) => (await page.locator('[role=listbox]:visible [role=option][aria-selected=true]').textContent()).trim();

/** Every value a select reported, in order. */
export const changes = (page) => page.evaluate(() => window.log);

/** Not through a script tag: a strict policy blocks that. */
export const loadAxe = (page) => page.evaluate(readFileSync(AXE, 'utf8'));

/** `off` names rules a page breaks through a part that is not the kit's. */
export async function axe(page, what, off = []) {
  await loadAxe(page);
  const violations = await page.evaluate(
    (rules) =>
    window.axe
      .run({ resultTypes: ['violations'], rules: Object.fromEntries(rules.map((rule) => [rule, { enabled: false }])) })
      .then((result) => result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)),
    ['region', ...off],
  );
  assert.deepEqual(violations, [], `axe on ${what}`);
}

export async function openDialog(page) {
  await page.click(`#controls ${press('Open dialog')}`);
  await page.locator(trigger('Dialog status')).waitFor({ timeout: 2000 });
  await settle(page);
}

/** The page HTML with a nonce in its `csp-nonce` meta, for the strict-policy scenario. */
export const withNonce = (html, nonce) => readFileSync(html, 'utf8').replace('<meta property="csp-nonce" content="">', `<meta property="csp-nonce" content="${nonce}">`);
