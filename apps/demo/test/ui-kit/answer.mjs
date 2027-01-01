// A Markdown answer that comes in a few letters at a time (src/outside/answer.ts), in a MessageScroller. Runs on the
// strict policy of ui-kit-suite.mjs, Trusted Types included, without a policy of the page's own.
import assert from 'node:assert/strict';
import { axe, settle } from '../ui-basics-page.mjs';
import { heard, listen } from '../ui-kit-inputs-page.mjs';
import { becomes, focused } from '../ui-kit-page.mjs';

const ask = async (page) => {
  await page.getByRole('button', { name: 'Ask' }).click();
  await page.locator('article[aria-busy=true]').waitFor();
};
const answer = (page) => page.locator('.fs-prose').last();
const over = (page) => page.locator('article[aria-busy=true]').waitFor({ state: 'detached' });
/** Holds the answer once that many letters of it are in. */
const upTo = async (page, text, more = 0) => {
  const at = await page.evaluate(([text, more]) => { const at = window.ANSWER.indexOf(text) + text.length + more; window.hold(at); return at; }, [text, more]);
  await ask(page);
  await page.waitForTimeout(at * 3 + 300);
};
const wider = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export const SCENARIOS = {
  async 'a whole answer has its table, its code and its list, and no accessibility violation'(page) {
    await ask(page);
    await over(page);
    const text = answer(page);
    assert.deepEqual(await text.locator('tr').allInnerTexts().then((all) => all.map((row) => row.trim().split(/\s*\t\s*/))), [['Order', 'Due', 'Late by'], ['Oak frames', '12 January', '4 days'], ['Glass', '14 January', '2 days']]);
    assert.match(await text.locator('pre').innerText(), /^const late/);
    assert.equal(await text.locator('td').last().evaluate((el) => getComputedStyle(el).textAlign), 'end');
    assert.equal(await text.locator('ol').getAttribute('start'), '3');
    assert.equal(await text.locator('ol > li').count(), 2);
    assert.equal(await text.locator('strong').innerText(), 'late');
    await settle(page);
    await axe(page, 'a whole answer');
  },

  async 'a script in an answer does not run, nor a picture or a link that is one'(page) {
    await ask(page);
    await over(page);
    const text = answer(page);
    assert.equal(await text.locator('script, img, [onerror]').count(), 0);
    assert.deepEqual(await text.locator('a').evaluateAll((all) => all.map((one) => one.getAttribute('href'))), ['https://example.com/orders/7']);
    await text.getByText('Do not press this.').click();
    await settle(page);
    assert.equal(await page.evaluate(() => window.hacked), undefined);
  },

  async 'a half-arrived table waits for the line under its head, and then grows by rows'(page) {
    await upTo(page, '| Order | Due');
    assert.equal((await answer(page).innerText()).trim(), 'Two orders are late.'); // WebKit ends a paragraph with line breaks.
    await page.evaluate(() => window.hold(window.ANSWER.indexOf('| Glass')));
    await becomes(() => answer(page).locator('tr').count(), 2);
    assert.equal(await answer(page).getByText('---').count(), 0);
  },

  async 'a half-arrived code block is one already, and scrolls in its own box'(page) {
    await page.setViewportSize({ width: 375, height: 700 });
    await upTo(page, '// A long line, which scrolls in its own box and does not');
    assert.equal(await answer(page).locator('pre').count(), 1);
    assert.equal(await answer(page).getByText('```').count(), 0);
    assert.ok((await wider(page)) <= 0);
    await page.evaluate(() => window.hold());
    await over(page);
    assert.ok((await wider(page)) <= 0);
    const code = answer(page).getByRole('group', { name: 'Code' });
    await code.focus();
    assert.ok(await focused(code));
    // WebKit drops the first arrow key on a page, on one without this library too, so press until it scrolls.
    await becomes(async () => { await page.keyboard.press('ArrowRight'); return code.evaluate((el) => el.scrollLeft > 0); }, true);
  },

  async 'what came in stays in place while more comes'(page) {
    await upTo(page, '| Glass');
    await answer(page).locator('p').first().evaluate((el) => { window.kept = el; getSelection().selectAllChildren(el); });
    await page.evaluate(() => window.hold());
    await over(page);
    assert.ok(await page.evaluate(() => window.kept.isConnected));
    assert.equal(await page.evaluate(() => getSelection().toString()), 'Two orders are late.');
  },

  async 'the answer is read out once, when it is whole'(page) {
    await listen(page);
    await ask(page);
    await over(page);
    const answers = async () => (await heard(page)).filter((one) => /Two orders/.test(one));
    await becomes(() => answers().then((all) => all.length), 1);
    await page.waitForTimeout(400); // longer than the kit waits before it reads out
    const all = await answers();
    assert.equal(all.length, 1, all.join(' / '));
    assert.match(all[0], /Oak frames.*Do not press this/s);
    assert.doesNotMatch(all[0], /---|```|hacked/);
  },
};
