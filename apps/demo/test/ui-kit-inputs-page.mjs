// What the chat and the inputs scenarios of the UI kit share: waiting for a value, what the app was told, what a screen
// reader heard, files that are dropped or pasted, and a browser that translates the page.
import assert from 'node:assert/strict';

/** Reads until it gets what is wanted, and shows the last thing it got when it does not. */
export async function soon(read, want, what, timeout = 4000) {
  const end = Date.now() + timeout;
  for (;;) {
    const got = await read();
    try {
      return what ? assert.deepEqual(got, want, what) : assert.deepEqual(got, want);
    } catch (error) {
      if (Date.now() > end) throw error;
    }
    await new Promise((done) => setTimeout(done, 25));
  }
}

/** Every value the page reported under a name, in order. */
export const told = (page, name) => page.evaluate((from) => window.log.filter((one) => one.startsWith(from)).map((one) => one.slice(from.length)), `${name}=`);
export const lastTold = async (page, name) => (await told(page, name)).at(-1);

/** Starts listening to the live regions outside the app's own content, where the kit reads things out. */
export const listen = (page) =>
  page.evaluate(() => {
    window.heard = [];
    new MutationObserver(() => {
      for (const region of document.querySelectorAll('[aria-live=polite],[aria-live=assertive]')) {
        const text = region.textContent.trim();
        if (region.closest('main') || !text || window.heard.at(-1) === text) continue;
        window.heard.push(text);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
export const heard = (page) => page.evaluate(() => window.heard);

/** A file for `setInputFiles`, `drop` and `paste`. */
export const file = (name, mimeType, size = 1) => ({ name, mimeType, buffer: Buffer.alloc(size, 'a') });
const plain = (files) => files.map(({ name, mimeType, buffer, lastModified }) => ({ name, type: mimeType, size: buffer.length, lastModified }));

/** Drags files over an element and lets them go there. */
export const drop = (target, files) =>
  target.evaluate((el, list) => {
    const data = new DataTransfer();
    for (const { name, type, size, lastModified } of list) data.items.add(new File(['a'.repeat(size)], name, { type, ...(lastModified && { lastModified }) }));
    for (const type of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }));
  }, plain(files));

/** Pastes a text or files. Says whether the page took the paste over from the browser. */
export const paste = (target, { text, files = [] }) =>
  target.evaluate(
    (el, { text, list }) => {
      const data = new DataTransfer();
      if (text !== undefined) data.setData('text/plain', text);
      for (const { name, type, size } of list) data.items.add(new File(['a'.repeat(size)], name, { type }));
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      return !el.dispatchEvent(event);
    },
    { text, list: plain(files) },
  );

/** The Enter that ends a composition, both ways browsers send it: while composing, and in WebKit right after. */
export const composedEnter = (target) =>
  target.evaluate((el) => {
    const enter = (isComposing) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, isComposing, bubbles: true, cancelable: true }));
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    enter(true);
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: el.value }));
    enter(false);
  });

/** What Chrome's translation does to a page: every text moves into elements the framework knows nothing about. */
export const translate = (page) =>
  page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest('textarea,style,script')) texts.push(walk.currentNode);
    for (const text of texts) {
      const font = document.createElement('font');
      text.replaceWith(font);
      font.append(Object.assign(document.createElement('font'), { textContent: text.data }));
    }
  });
