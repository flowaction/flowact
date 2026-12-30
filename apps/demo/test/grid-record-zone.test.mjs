// Grid writes to a time column that keeps each value in the record's own zone (test/grid-record-zone-fixture, a
// London Grid). A row whose zone the runtime takes writes that zone's wall clock, and refuses the second instant of a
// wall time that occurs twice there with the time editor's `ambiguousTime`; a row whose zone it does not take refuses
// cell edit, paste and fill with `messages.writeFailed`. A refused write leaves the record as it was.
// Real keyboard, pointer, and clipboard input. Builds the fixture into a temp dir. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { fixtureDist } from './demo-dist.mjs';

const skip = browserSkip();
const BAD = 'Unknown time zone: Mars/Olympus_Mons';
const START = [
  { id: 'a', name: 'Alpha', at: '2026-03-10T09:00', zone: 'America/New_York' },
  { id: 'b', name: 'Beta', at: '2026-03-10T09:00', zone: 'Mars/Olympus_Mons' },
  { id: 'c', name: 'Gamma', at: '2026-03-10T09:00', zone: 'Mars/Olympus_Mons' },
];

let dist, server, browser, base;
before(async () => {
  if (skip) return;
  dist = fixtureDist('grid-record-zone-fixture');
  server = await serve(dist);
  base = `http://127.0.0.1:${server.address().port}/index.html`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const tab = await context.newPage();
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(base);
  await tab.waitForFunction(() => window.grid);
  tab.errors = errors;
  tab.done = () => context.close();
  return tab;
}

const cell = (tab, name, col) => tab.getByRole('row').filter({ has: tab.getByRole('gridcell', { name, exact: true }) }).getByRole('gridcell').nth(col);
const records = (tab) => tab.evaluate(() => window.store.ids().map((id) => window.store.get(id)));
const version = (tab) => tab.evaluate(() => window.store.version);
const live = (tab) => tab.locator('.fs-grid-live').textContent();
const editMessage = (tab) => tab.evaluate(() => {
  const msg = document.querySelector('.fs-grid-editor .fs-grid-edit-msg');
  return msg && !msg.hidden ? msg.textContent : null;
});

/** Opens the editor on `name`'s At cell with Enter, fills `value`, and commits with Enter. */
async function edit(tab, name, value) {
  await cell(tab, name, 1).click();
  await tab.keyboard.press('Enter');
  await tab.locator('.fs-grid-editor input').fill(value);
  await tab.keyboard.press('Enter');
}

test('a row with a zone the runtime takes shows the London wall clock and writes back New York wall clock', { skip }, async () => {
  const tab = await open();
  assert.equal(await cell(tab, 'Alpha', 1).textContent(), '2026-03-10 13:00:00');
  assert.equal(await cell(tab, 'Beta', 1).textContent(), '', 'a wall clock in an unknown zone cannot be read');
  await edit(tab, 'Alpha', '2026-03-10T14:00');
  assert.deepEqual((await records(tab))[0], { ...START[0], at: '2026-03-10T10:00' });
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a cell edit to a row whose zone the runtime does not take shows writeFailed and writes nothing', { skip }, async () => {
  const tab = await open();
  const v = await version(tab);
  await edit(tab, 'Beta', '2026-03-10T14:00');
  assert.equal(await editMessage(tab), BAD);
  assert.deepEqual(await records(tab), START);
  assert.equal(await version(tab), v);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('a paste and a fill into rows whose zone the runtime does not take announce writeFailed and write nothing', { skip }, async () => {
  const tab = await open();
  const v = await version(tab);
  await tab.evaluate(() => navigator.clipboard.writeText('2026-03-10 14:00'));
  await cell(tab, 'Beta', 1).click();
  await tab.keyboard.press('ControlOrMeta+v');
  assert.equal(await live(tab), BAD, 'paste');
  assert.deepEqual(await records(tab), START);
  await cell(tab, 'Alpha', 1).click();
  await cell(tab, 'Gamma', 1).click({ modifiers: ['Shift'] });
  await tab.evaluate(() => void (document.querySelector('.fs-grid-live').textContent = ''));
  await tab.keyboard.press('ControlOrMeta+d');
  assert.equal(await live(tab), BAD, 'fill down');
  assert.deepEqual(await records(tab), START);
  assert.equal(await version(tab), v);
  assert.deepEqual(tab.errors, []);
  await tab.done();
});

test('the second 01:30 of the New York fall-back night: cell edit, paste and fill refuse it with the reason and write nothing', { skip }, async () => {
  // London is on GMT after 2026-10-25: 05:30 is the first New York 01:30 (EDT), 06:30 the second (EST).
  const ambiguous = 'This time occurs twice in America/New_York and this field can save only the earlier one';
  const tab = await open();
  await edit(tab, 'Alpha', '2026-11-01T05:30');
  const first = { ...START[0], at: '2026-11-01T01:30' };
  assert.deepEqual((await records(tab))[0], first, 'the first 01:30 saves');
  const v = await version(tab);
  await edit(tab, 'Alpha', '2026-11-01T06:30');
  assert.equal(await editMessage(tab), ambiguous, 'cell edit');
  await tab.keyboard.press('Escape');
  await tab.evaluate(() => navigator.clipboard.writeText('2026-11-01 06:30'));
  await cell(tab, 'Alpha', 1).click();
  await tab.keyboard.press('ControlOrMeta+v');
  assert.equal(await live(tab), ambiguous, 'paste');
  assert.deepEqual((await records(tab))[0], first);
  assert.equal(await version(tab), v);
  // Alpha in London now holds 06:30, which filled down into Beta in New York is the second 01:30.
  const london = { ...START[0], at: '2026-11-01T06:30', zone: 'Europe/London' };
  const newYork = { ...START[1], at: '2026-11-01T00:00', zone: 'America/New_York' };
  await tab.evaluate(([a, b]) => window.store.transact((d) => [a, b].forEach((r) => d.update(r.id, () => r)), { origin: 'load' }), [london, newYork]);
  await cell(tab, 'Alpha', 1).click();
  await cell(tab, 'Beta', 1).click({ modifiers: ['Shift'] });
  await tab.evaluate(() => void (document.querySelector('.fs-grid-live').textContent = ''));
  await tab.keyboard.press('ControlOrMeta+d');
  assert.equal(await live(tab), ambiguous, 'fill down');
  assert.deepEqual(await records(tab), [london, newYork, START[2]]);
  assert.equal(await version(tab), v + 1, 'the load alone');
  assert.deepEqual(tab.errors, []);
  await tab.done();
});
