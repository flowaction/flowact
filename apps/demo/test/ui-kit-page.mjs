// What the parts, fields and choices scenarios share beyond ui-basics-page.mjs.
import assert from 'node:assert/strict';

/** Reads until it gets `want`, and fails with what it got instead. */
export async function becomes(read, want, message) {
  const end = Date.now() + 3000;
  for (;;) {
    const got = await read();
    try {
      return assert.deepEqual(got, want, ...(message ? [message] : []));
    } catch (error) {
      if (Date.now() > end) throw error;
    }
    await new Promise((done) => setTimeout(done, 40));
  }
}

/** What a screen reader adds after the name: the texts behind `aria-describedby`, in order. */
export const described = (control) =>
  control.evaluate((el) =>
    (el.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((id) => el.ownerDocument.getElementById(id)?.innerText.trim().replace(/\s+/g, ' ') ?? `missing ${id}`),
  );

export const focused = (control) => control.evaluate((el) => el === document.activeElement);

/** Everything the page put in the change log since the last call. */
export const reported = (page) => page.evaluate(() => window.log.splice(0));

/** What the live regions of the page hold now. */
export const announced = (page) => page.evaluate(() => [...document.querySelectorAll('[aria-live]')].map((el) => el.textContent.trim()).join(' ').trim());

/** What a browser does when it translates a page: every text moves into a `font` element of its own. */
export const translate = (page) =>
  page.evaluate(() => {
    const walk = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walk.nextNode()) if (walk.currentNode.textContent.trim() && !walk.currentNode.parentElement.closest('textarea,option,script,style')) texts.push(walk.currentNode);
    for (const text of texts) {
      const font = document.createElement('font');
      text.replaceWith(font);
      font.append(document.createTextNode(text.textContent));
    }
    return texts.length;
  });
