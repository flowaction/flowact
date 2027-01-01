// A PDF in the page with pdf.js (src/outside/pdf.ts), on the strict policy of ui-kit-suite.mjs, Trusted Types included:
// the worker comes from the page's own files. The file is made in src/ui-pdf-setup.ts. Its page 5 holds no text.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { readFileSync } from 'node:fs';
import { becomes, focused } from '../ui-kit-page.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const at = (page) => page.getByRole('textbox', { name: 'Page', exact: true }).inputValue();
const find = (page) => page.getByRole('searchbox', { name: 'Find in the document' });
const found = (page) => page.locator('.pdf-tools [role=status]').textContent();
const problem = (page) => page.locator('.pdf-problem').textContent();
const ready = (page) => page.locator('.textLayer', { hasText: 'Delivery plan' }).first().waitFor();
const inked = (canvas) => canvas.evaluate((el) => {
  const { data } = el.getContext('2d').getImageData(0, 0, el.width, el.height);
  return data.some((part, index) => index % 4 === 0 && part < 100 && data[index + 3] > 200);
});

export const SCENARIOS = {
  async 'the text of a page is there for a screen reader, over its picture'(page) {
    await ready(page);
    await page.getByRole('region', { name: 'Pages of Delivery plan' }).getByText('Oak frames arrive on Monday.').waitFor();
    await becomes(() => inked(page.locator('.pdfViewer canvas').first()), true);
    assert.equal(await page.locator('.pdf-tools').getByText('of 6').count(), 1);
  },

  async 'pages: buttons, a typed number and one out of range'(page) {
    await ready(page);
    assert.equal(await button(page, 'Previous page').getAttribute('aria-disabled'), 'true');
    await button(page, 'Next page').click();
    await becomes(() => at(page), '2');
    const box = page.getByRole('textbox', { name: 'Page', exact: true });
    await box.fill('4');
    await box.press('Enter');
    await becomes(() => at(page), '4');
    await becomes(() => page.locator('.textLayer').filter({ hasText: 'Hinges and screws' }).count(), 1);
    await box.fill('99');
    await box.press('Enter');
    await becomes(() => at(page), '6');
    await box.fill('x');
    await box.press('Enter');
    await becomes(() => at(page), '6');
  },

  async 'the keyboard scrolls the pages'(page) {
    await ready(page);
    const view = page.getByRole('region', { name: 'Pages of Delivery plan' });
    await view.focus();
    await page.keyboard.press('PageDown');
    await becomes(() => view.evaluate((el) => el.scrollTop > 100), true);
    await page.keyboard.press('End');
    await becomes(() => at(page), '6');
  },

  async 'zoom: in, out and to the width, also when the box changes its width'(page) {
    await ready(page);
    const wide = () => page.locator('.pdfViewer .page').first().evaluate((el) => el.getBoundingClientRect().width);
    const first = await wide();
    await button(page, 'Zoom in').click();
    await becomes(async () => (await wide()) > first + 10, true);
    await button(page, 'Zoom out').click();
    await button(page, 'Zoom out').click();
    await becomes(async () => (await wide()) < first - 10, true);
    await button(page, 'Fit the width').click();
    await becomes(async () => Math.abs((await wide()) - first) < 2, true);
    await page.setViewportSize({ width: 600, height: 900 });
    await becomes(async () => (await wide()) < 450, true);
  },

  async 'find: Ctrl or Cmd with F goes there, every match is marked, Enter goes on and the count is announced'(page) {
    await ready(page);
    await page.getByRole('region', { name: 'Pages of Delivery plan' }).focus();
    await page.keyboard.press('ControlOrMeta+F');
    await becomes(() => focused(find(page)), true);
    await page.keyboard.type('frames');
    await becomes(() => found(page), '1 of 4');
    await becomes(() => page.locator('.textLayer .highlight.selected').count(), 1);
    await page.keyboard.press('Enter');
    await becomes(() => found(page), '2 of 4');
    await becomes(() => at(page), '2');
    await page.keyboard.press('Shift+Enter');
    await becomes(() => found(page), '1 of 4');
    await button(page, 'Next match').click();
    await becomes(() => found(page), '2 of 4');
    await find(page).fill('pottery');
    await becomes(() => found(page), 'No match');
    await find(page).fill('');
    await becomes(() => found(page), '');
    await becomes(() => page.locator('.textLayer .highlight').count(), 0);
  },

  async 'pictures of the pages: one tab stop, the arrows walk, Enter goes there'(page) {
    await ready(page);
    const pages = page.getByRole('group', { name: 'Pages', exact: true });
    await becomes(() => pages.getByRole('button').count(), 6);
    await becomes(() => inked(pages.locator('canvas').first()), true);
    assert.equal(await pages.locator('[tabindex="0"]').count(), 1);
    await pages.getByRole('button', { name: 'Page 1', exact: true }).focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await becomes(() => at(page), '3');
    await becomes(() => pages.locator('[aria-current=page]').getAttribute('aria-label'), 'Page 3');
    await becomes(() => focused(pages.getByRole('button', { name: 'Page 3', exact: true })), true);
    await button(page, 'Pictures of the pages').click();
    await becomes(() => pages.isVisible(), false);
  },

  async 'a page without text says so, and the next one takes it back'(page) {
    await ready(page);
    const box = page.getByRole('textbox', { name: 'Page', exact: true });
    await box.fill('5');
    await box.press('Enter');
    await becomes(async () => /without text/.test(await problem(page)), true);
    await button(page, 'Next page').click();
    await becomes(() => problem(page), '');
  },

  async 'the download holds the file'(page) {
    await ready(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download' }).click()]);
    assert.equal(download.suggestedFilename(), 'delivery-plan.pdf');
    assert.match(readFileSync(await download.path(), 'latin1'), /^%PDF-1\.7/);
  },

  async 'an address, the files of the library and a file that is none'(page, { fw, base }) {
    if (fw !== 'react') return 'the same file in every framework';
    const library = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
    const asked = [];
    await page.route('**/library/**', (route) => {
      const path = new URL(route.request().url()).pathname.replace('/library/', '');
      asked.push(path);
      return route.fulfill({ body: readFileSync(`${library}/${path}`) });
    });
    // Japanese text in a font that is not in the file: it needs a table of `cmaps`.
    const japanese = await page.evaluate(() => {
      const text = new TextDecoder().decode(window.plan);
      return [...new TextEncoder().encode(text.replace('/Type /Font /Subtype /Type1 /BaseFont /Helvetica', '/Type /Font /Subtype /Type0 /BaseFont /Ryumin-Light /Encoding /90ms-RKSJ-H /DescendantFonts [<< /Type /Font /Subtype /CIDFontType0 /BaseFont /Ryumin-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 2 >> >>]'))];
    });
    await page.route('**/plan.pdf', (route) => route.fulfill({ body: Buffer.from(japanese), contentType: 'application/pdf' }));
    await page.route('**/none.pdf', (route) => route.fulfill({ body: 'no file', contentType: 'application/pdf' }));
    const open = (src) => page.evaluate(async ({ src, files }) => {
      const part = (name) => Object.assign(document.createElement('div'), { className: name });
      const [el, view, thumbs] = [part('pdf'), part('pdf-view'), part('pdf-thumbs')];
      view.append(part('pdfViewer'));
      el.append(view, thumbs);
      el.style.cssText = 'position:fixed;inset:0;background:#fff';
      document.body.append(el);
      let now;
      const pdf = window.createPdf({ el, view, thumbs, src, worker: window.worker, files, page: 2, onState: (state) => (now = state) });
      for (let i = 0; i < 100 && !now?.problem && !view.querySelector('[data-page-number="2"] .textLayer span'); i += 1) await new Promise((done) => setTimeout(done, 50));
      const result = { page: now.page, problem: now.problem, text: view.querySelector('[data-page-number="2"] .textLayer')?.textContent ?? '' };
      pdf.destroy();
      el.remove();
      return result;
    }, { src, files: `${base}/library/` });
    const shown = await open(`${base}/plan.pdf`);
    assert.equal(shown.page, 2);
    assert.match(shown.text, /Oak frames/);
    assert.ok(asked.some((path) => path.startsWith('cmaps/90ms-RKSJ-H')), String(asked));
    assert.equal((await open(`${base}/none.pdf`)).problem, 'This file did not open.');
  },
};
