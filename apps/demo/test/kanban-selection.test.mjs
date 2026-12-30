// The Kanban board's selecting and opening on kanban.html: the shared rules of selection-open.mjs run on its one
// part, the card. The scenario is read-only, since the board's own action on a double click is the card editor in a
// modal dialog, which would make every element behind it inert for the key gesture of the same check; the `builtIn`
// entry opens the editable page for itself. Real mouse and keyboard input. Builds the demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { selectionAndOpen } from './selection-open.mjs';

const skip = browserSkip();
const frames = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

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

/** `query` is what the shared rules ask for; `page` the scenario, the read-only board unless a check names another. */
async function open(query = '', page = 'readonly') {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-US' });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`${base}/kanban.html?${page}${query.replace('?', '&')}`);
  await tab.waitForFunction(() => window.kanban && document.querySelector('.fs-kb-card'));
  tab.errors = errors;
  return tab;
}

selectionAndOpen({
  test,
  skip,
  open,
  view: {
    name: 'Kanban',
    engine: 'kanban',
    // Cards 2 and 3 sit one above the other at the top of the first cell, so both are drawn and a range over them
    // stays inside that cell.
    ids: { a: 2, b: 3, missing: 999_999 },
    parts: [
      {
        part: 'card',
        at: (id) => `.fs-kb-card[data-id="${id}"]`,
        pick: 'ControlOrMeta+Space',
        shown: () => [...document.querySelectorAll('.fs-kb-card.fs-selected')].map((c) => c.dataset.id),
      },
    ],
    builtIn: [
      {
        why: 'a double click on a card opens its editor',
        page: '',
        at: '.fs-kb-card[data-id="2"]',
        gesture: 'dblclick',
        shows: () => document.querySelectorAll('dialog[open]').length,
        without: 1,
        prevented: 0,
      },
      {
        why: 'Ctrl/Cmd+Enter on a card opens its editor',
        page: '',
        at: '.fs-kb-card[data-id="2"]',
        gesture: 'key',
        shows: () => document.querySelectorAll('dialog[open]').length,
        without: 1,
        prevented: 0,
      },
    ],
  },
});

test('Kanban: a control the app drew in a card keeps its own keys and double click', { skip }, async () => {
  // The editable page, so a key that reached the card would open the editor and take the control's press with it.
  const tab = await open('?card=controls&open', '');
  const at = '.fs-kb-card[data-id="2"]';
  const probe = () => tab.evaluate(() => window.probe.join(','));
  const state = () =>
    tab.evaluate(() => ({
      opens: window.opens.length,
      dialogs: document.querySelectorAll('dialog[open]').length,
      drags: window.events.filter(([name]) => name === 'dragStart').length,
      focus: `${document.activeElement.tagName}.${document.activeElement.className}`,
    }));
  const quiet = { opens: 0, dialogs: 0, drags: 0, focus: 'BUTTON.probe' };

  await tab.focus(`${at} button.probe`);
  await tab.keyboard.press('Enter');
  await frames(tab);
  assert.equal(await probe(), 'click', 'Enter presses the button itself');
  assert.deepEqual(await state(), quiet, 'Enter on the button opens no card and no editor');

  await tab.keyboard.press(' ');
  await frames(tab);
  assert.equal(await probe(), 'click,click', 'Space presses the button itself');
  assert.deepEqual(await state(), quiet, 'Space on the button picks up no card');

  await tab.keyboard.press('ControlOrMeta+Space');
  await tab.keyboard.press('ControlOrMeta+Enter');
  await frames(tab);
  assert.deepEqual(await state(), quiet, 'the selection and the open key are the button\'s as well');

  await tab.focus(`${at} input.probe`);
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('r');
  await frames(tab);
  assert.deepEqual(await state(), { ...quiet, focus: 'INPUT.probe' }, 'the arrows and R in a field stay in it');

  await tab.dblclick(`${at} button.probe`);
  await frames(tab);
  assert.match(await probe(), /,dblclick$/, 'the double click is the button\'s');
  // Not the focus: Safari leaves it where it was on a press, so the card keeps it while Chrome gives it the button.
  const pressed = await state();
  assert.deepEqual([pressed.opens, pressed.dialogs, pressed.drags], [0, 0, 0], 'a double click on the button opens nothing');

  // The same gesture on the card itself still opens it, so the checks above are the control and not the page.
  await tab.dblclick(`${at} .meta`);
  await frames(tab);
  const after = await state();
  assert.deepEqual([after.opens, after.dialogs], [1, 1], 'a double click on the card opens it');
  assert.deepEqual(tab.errors, []);
  await tab.close();
});
