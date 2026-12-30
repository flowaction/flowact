// The recipe for a UI kit's select or popover inside the Kanban card editor and the Scheduler event editor, on
// kanban.html and scheduler.html with `?editor=list` (the list drawn in the dialog) and `?editor=list-body` (the same
// list drawn under `body`, the case the READMEs warn about). Both pages draw the list themselves, with no UI kit.
// Runs in Chrome, Firefox, and WebKit, because the recipe is a promise to readers of the README. Builds the demo
// first. Needs the browser the run names (CHROME_PATH or the macOS default for Chrome).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { ANCHOR } from '../src/scheduler-scenario.ts';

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

const TRIGGER = 'dialog[open] button[aria-haspopup=listbox]';
const LIST = '[role=listbox]';
const OPTION = `${LIST} [role=option]`;

/** The event the scheduler page edits: 10:00 on the day after the anchor Monday, inside the shown week. */
const MEETING = { id: 'a', title: 'Design review', start: ANCHOR + 86_400_000 + 10 * 3_600_000, end: ANCHOR + 86_400_000 + 11 * 3_600_000 };

/** The two editors under test. Each opens its dialog on one record and reads that record's saved title back. */
const CASES = [
  {
    what: 'Kanban card editor',
    page: 'kanban.html?rows=60',
    ready: () => window.kanban && document.querySelector('.fs-kb-card'),
    titles: ['Backlog grooming', 'Design review', 'Release checklist'],
    async openEditor(tab, id) {
      const card = id ?? (await tab.$eval('.fs-kb-card', (e) => Number(e.dataset.id)));
      await tab.focus(`.fs-kb-card[data-id="${card}"]`);
      await tab.keyboard.press('Enter');
      return card;
    },
  },
  {
    what: 'Scheduler event editor',
    page: 'scheduler.html?events=0',
    ready: () => window.scheduler && performance.getEntriesByName('fs:first-render').length > 0,
    titles: ['Design review', 'Standup', 'Retrospective'],
    async openEditor(tab, id) {
      if (id === undefined) await tab.evaluate((r) => window.store.transact((d) => d.add(r)), MEETING);
      await tab.focus(`[data-key="${MEETING.id}@${MEETING.start}"]`);
      await tab.keyboard.press('F2');
      return MEETING.id;
    },
  },
];

async function open(c, editor) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.errors = errors;
  await tab.goto(`${base}/${c.page}&editor=${editor}`);
  await tab.waitForFunction(c.ready);
  tab.record = await reopen(c, tab);
  return tab;
}

/** Opens the editor again on the same record and waits for the trigger the page draws in it. */
async function reopen(c, tab) {
  const id = await c.openEditor(tab, tab.record);
  await tab.waitForSelector(TRIGGER);
  return id;
}

const close = async (tab) => {
  assert.deepEqual(tab.errors, [], 'page errors');
  await tab.close();
};

/** What has focus: `listbox`, `trigger`, or the active element's role, name, or tag. */
const focus = (tab) =>
  tab.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    if (el.getAttribute('role') === 'listbox') return 'listbox';
    if (el.getAttribute('aria-haspopup') === 'listbox') return 'trigger';
    return el.getAttribute('role') ?? el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.localName;
  });

const dialogOpen = (tab) => tab.evaluate(() => Boolean(document.querySelector('dialog[open]')));
const listIn = (tab) => tab.evaluate(() => document.querySelector('[role=listbox]')?.parentElement?.localName ?? null);
const triggerText = (tab) => tab.$eval(TRIGGER, (e) => e.textContent);
const saved = (tab) => tab.evaluate((id) => window.store.get(id).title, tab.record);
const save = (tab) => tab.click('dialog[open] button:text-is("Save")');

/** The topmost element at the centre of the first option: the option itself only when nothing covers it. */
const hitFirstOption = (tab) =>
  tab.evaluate(() => {
    const option = document.querySelector('[role=listbox] [role=option]');
    const box = option.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit === option ? 'option' : hit === null ? 'none' : hit.closest('dialog') ? 'dialog' : hit.localName;
  });

for (const c of CASES) {
  test(`${c.what}: a list under body is covered by the modal dialog, takes no focus, and no click`, { skip }, async () => {
    const tab = await open(c, 'list-body');
    const before = await triggerText(tab);
    await tab.click(TRIGGER);
    assert.equal(await listIn(tab), 'body', 'the page drew the list under body');
    // Where focus stays differs: Chrome leaves it on the clicked trigger, Firefox and WebKit on the dialog.
    assert.notEqual(await focus(tab), 'listbox', 'focus cannot enter the list the dialog made inert');
    assert.notEqual(await hitFirstOption(tab), 'option', 'the modal dialog is over the option');

    const at = await tab.$eval(OPTION, (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await tab.mouse.click(at.x, at.y);
    assert.equal(await triggerText(tab), before, 'the click chose nothing');
    await close(tab);
  });

  test(`${c.what}: a list drawn in the dialog takes pointer and keyboard, and Save writes what was chosen`, { skip }, async () => {
    const tab = await open(c, 'list');
    assert.equal(await focus(tab), 'trigger', 'the dialog focuses the trigger');
    await tab.click(TRIGGER);
    assert.equal(await listIn(tab), 'dialog', 'the page drew the list in the dialog');
    assert.equal(await focus(tab), 'listbox', 'focus moves into the list');
    assert.equal(await hitFirstOption(tab), 'option', 'nothing covers the option');
    await tab.click(`${OPTION}:text-is("${c.titles[2]}")`);
    assert.equal(await focus(tab), 'trigger', 'focus comes back to the trigger');
    assert.equal(await triggerText(tab), c.titles[2]);
    await save(tab);
    assert.equal(await dialogOpen(tab), false);
    assert.equal(await saved(tab), c.titles[2], 'the pointer choice is written');

    // The saved title is the third item, so the list opens on it: ArrowDown wraps to the first, then the second.
    await reopen(c, tab);
    await tab.keyboard.press('ArrowDown');
    assert.equal(await focus(tab), 'listbox', 'ArrowDown on the trigger opens the list');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('ArrowUp');
    await tab.keyboard.press('Enter');
    assert.equal(await focus(tab), 'trigger', 'Enter chooses and comes back to the trigger');
    assert.equal(await triggerText(tab), c.titles[0]);
    await save(tab);
    assert.equal(await dialogOpen(tab), false);
    assert.equal(await saved(tab), c.titles[0], 'the keyboard choice is written');
    await close(tab);
  });

  test(`${c.what}: Escape closes the list before the dialog, and the cancelled edit writes nothing`, { skip }, async () => {
    const tab = await open(c, 'list');
    const before = await saved(tab);
    await tab.click(TRIGGER);
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Escape');
    assert.equal(await dialogOpen(tab), true, 'the first Escape left the dialog open');
    assert.equal((await tab.$(LIST)) === null, true, 'the first Escape closed the list');
    assert.equal(await focus(tab), 'trigger', 'focus comes back to the trigger');
    await tab.keyboard.press('Escape');
    assert.equal(await dialogOpen(tab), false, 'the second Escape closed the dialog');
    assert.equal(await saved(tab), before, 'a cancelled edit writes nothing');

    // A kit that only stops the event keeps it from the page, not from the browser, which closes the dialog itself.
    await reopen(c, tab);
    await tab.click(TRIGGER);
    await tab.$eval(LIST, (e) => e.addEventListener('keydown', (k) => k.stopImmediatePropagation(), { capture: true }));
    await tab.keyboard.press('Escape');
    await tab.waitForFunction(() => !document.querySelector('dialog[open]'));
    assert.equal(await saved(tab), before);
    await close(tab);
  });
}
