// languages-<framework>.html: the same page twice, in Korean under a Language and in English without one. No text and
// no accessible name of the Korean side is in English, popups included, and the English side stays as it is.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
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

/** Every text and accessible name or description in `root`, or in the whole page outside `but`. */
const texts = (page, root, but) =>
  page.evaluate(
    ([root, but]) => {
      const out = new Set();
      const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) out.add(node.data.trim());
        if (node.nodeType !== Node.ELEMENT_NODE || (but && node.matches(but)) || /^(SCRIPT|STYLE)$/.test(node.tagName)) return;
        for (const name of ['aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext', 'title', 'placeholder', 'alt']) if (node.hasAttribute(name)) out.add(node.getAttribute(name));
        for (const child of [...node.childNodes, ...(node.shadowRoot?.childNodes ?? [])]) walk(child);
      };
      walk(document.querySelector(root));
      return [...out].filter(Boolean);
    },
    [root, but],
  );
// Keys, and what the app's own page around the Korean side says.
const KEYS = /\b(Enter|Escape|Space|Tab|Shift|Alt|Control|Ctrl|Home|End|Delete|Page (Up|Down)|F2|UTC)\b/g;
const english = (list) => list.filter((text) => /[A-Za-z]{2,}/.test(text.replace(KEYS, '')));

for (const fw of ['react', 'vue', 'svelte', 'angular'])
  test(`${fw}: a page in Korean beside one in English`, { skip, timeout: 120_000 }, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'UTC' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/languages-${fw}.html`);
    const ko = page.locator('#ko');
    await ko.getByRole('button', { name: '다음 주' }).waitFor();
    await ko.locator('.fs-gantt-bar, [data-fs-bar], [role=gridcell]').first().waitFor();

    const outside = '#en, .demo-head, .demo-bar, header';
    const check = async (what) => {
      assert.deepEqual(english(await texts(page, 'body', outside)), [], `${what} has English left`);
      const popups = await page.evaluate(() => [...document.querySelectorAll(':popover-open, dialog[open], [role=dialog]')].filter((el) => el.checkVisibility()).map((el) => el.closest('[lang]').lang));
      assert.equal(popups.length > 0, what !== 'the page', `${what}: no popup found`);
      assert.deepEqual(popups.filter((lang) => lang !== 'ko'), [], `${what} is drawn outside the element with the language`);
    };
    await check('the page');
    assert.equal(await ko.getAttribute('lang'), 'ko');
    const said = (await texts(page, '#ko')).join('\n');
    assert.match(said, /2027년 1월/, 'dates follow the language');
    assert.match(said, /현장 조사, 시작 2027-01-11/, 'a bar is named in Korean');

    await ko.getByRole('combobox').first().click();
    await page.getByRole('option', { name: '진행 중' }).waitFor();
    await check('an open Select');
    await page.keyboard.press('Escape');

    await ko.getByRole('button', { name: '설정 열기' }).click();
    const dialog = page.getByRole('dialog', { name: '설정' });
    await dialog.getByRole('button', { name: '닫기' }).waitFor();
    await dialog.getByRole('button', { name: '다음 페이지' }).waitFor();
    await check('an open Dialog');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });

    await ko.getByRole('button', { name: /날짜 선택/ }).first().click();
    await page.getByRole('button', { name: '다음 달' }).waitFor();
    await check('an open DatePicker');
    await page.keyboard.press('Escape');

    // The editors of the views: a Grid cell menu, the Gantt's task dialog and the Scheduler's event editor.
    await ko.getByRole('columnheader', { name: /비용/ }).first().focus();
    await page.keyboard.press('Alt+ArrowDown');
    await page.getByRole('menuitem', { name: '오름차순 정렬' }).waitFor();
    await check('the menu of a Grid column');
    await page.keyboard.press('Escape');
    // Only the component of React hands `editor` to the Gantt.
    if (fw === 'react') {
      await ko.getByRole('button', { name: /^현장 조사, 시작/ }).or(ko.locator('[aria-label^="현장 조사, 시작"]')).first().focus();
      await page.keyboard.press('F2');
      await page.getByRole('dialog', { name: '현장 조사 편집' }).waitFor();
      await check("the Gantt's editor");
      await page.keyboard.press('Escape');
    }
    await ko.locator('[tabindex]').filter({ hasText: '착수 회의' }).last().focus();
    await page.keyboard.press('F2');
    await page.getByRole('dialog', { name: '착수 회의 편집' }).waitFor();
    await check("the Scheduler's editor");
    await page.keyboard.press('Escape');

    const own = (await texts(page, '#own')).join('\n');
    assert.match(own, /상태 선택/, "a component's own text wins");
    const other = (await texts(page, '#en')).join('\n');
    assert.doesNotMatch(other, /[가-힣]/, 'the side without a pack stays in English');
    assert.match(other, /Site survey, start 2027-01-11/);
    assert.match(other, /Next week/);
    assert.deepEqual(errors, []);
    await page.close();
  });
