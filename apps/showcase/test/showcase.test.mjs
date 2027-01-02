// The showcase in Chrome, on the built site: every page and every framed screen opens without an error and without a
// request to another host, the launch date follows the plan, one look reaches the site, and axe finds nothing
// serious. Takes the machine-wide browser lock.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { availableParallelism } from 'node:os';
import { after, before, test } from 'node:test';
import { browserSkip, launch, suiteLock } from '../../../tools/browser-gate.mjs';
import { DOCS, NPM, PAGES as MENU, REPOSITORY, SITE } from '../src/name.ts';
import { partOf, partsOf } from '../src/index-of-parts.ts';
import { SCREEN_COUNT, SCREEN_GROUPS, SCREENS } from '../src/screens.ts';
import { BLOCK_GROUPS, BLOCKS } from '../src/blocks.ts';
import { KINDS } from '../src/kinds.ts';
import { ALSO, VARIANTS } from '../src/variants.ts';
import { SETS } from '../src/sets.ts';

const skip = browserSkip();
const here = new URL('..', import.meta.url).pathname;
const PAGES = ['/', '/views', '/screens', '/screens/shop', '/charts', '/components', '/components/Combobox', '/blocks', '/blocks/tables', '/blocks/account/sign-in', '/themes', '/open', '/scale', '/create'];
const PRESET_NAMES = readdirSync(`${here}../../packages/theme/src/presets`).map((file) => file.slice(0, -3)).filter((name) => name !== 'index');
const LIVE = Object.keys(SCREENS).map((name) => `/live/${name}`);
let server;
let browser;
let address;

const freePort = () => new Promise((done) => {
  const probe = createServer().listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
});

before(async () => {
  if (skip) return;
  if (!process.env.FLOWACT_BUILT) execFileSync('pnpm', ['build'], { cwd: here, stdio: 'ignore', timeout: 300_000 });
  await suiteLock();
  const port = await freePort();
  address = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [createRequire(import.meta.url).resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)], { cwd: here, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ready, failed) => {
    server.stdout.on('data', (text) => String(text).includes('Ready') && ready());
    server.once('exit', () => failed(new Error('the site did not start')));
  });
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.kill();
});

/** A page of the site, and what went wrong on it. */
async function open(path, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  const wrong = [];
  // WebKit names a page fetched ahead and cut off by the next one an error.
  const say = (text) => text.endsWith('due to access control checks.') || wrong.push(text);
  page.on('pageerror', (error) => say(error.message));
  page.on('console', (message) => message.type() === 'error' && say(message.text()));
  page.on('request', (request) => /^(data|blob):/.test(request.url()) || request.url().startsWith(address) || wrong.push(`asks ${request.url()}`));
  // What a script changed before React took the page over: it names the element if the two ever disagree.
  await page.addInitScript(() => {
    globalThis.early = [];
    new MutationObserver((all) => {
      if (globalThis.early.length < 40 && document.readyState !== 'loading') globalThis.early.push(...all.slice(0, 5).map((one) => `${one.type} ${one.attributeName ?? ''} ${one.target.outerHTML?.slice(0, 160) ?? one.target.data}`));
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await page.goto(address + path, { waitUntil: 'load' });
  if (wrong.some((text) => /React error #4[12]/.test(text))) wrong.push(...(await page.evaluate(() => globalThis.early)));
  return { page, wrong };
}
const shown = (page) => page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && document.documentElement.dataset.fsPreset);

test('every framed page draws, with no error and nothing asked of another host', { skip }, async () => {
  for (const path of LIVE) {
    const { page, wrong } = await open(path);
    await shown(page);
    assert.ok((await page.locator('main').innerText()).length > 20, `${path} is empty`);
    assert.deepEqual(wrong, [], path);
    await page.close();
  }
});

test('every page leads to the docs, GitHub and npm, and an address with no page leads back', { skip }, async () => {
  for (const path of [...PAGES, '/no-such-page']) {
    const { page } = await open(path);
    for (const [name, href] of [['Docs', DOCS], ['GitHub', REPOSITORY], ['npm', NPM]]) assert.equal(await page.locator('.head').getByRole('link', { name, exact: true }).getAttribute('href'), href, `${path}: ${name}`);
    await page.close();
  }
  const { page } = await open('/no-such-page');
  await page.getByRole('link', { name: 'Find a component' }).click();
  await page.waitForURL('**/components');
  await page.close();
});

test('every component stands in one set, and every screen in one group', () => {
  const parts = partsOf();
  assert.ok(parts.length >= 118);
  assert.deepEqual(parts.filter((part) => !part.text).map(({ name }) => name), [], 'a component without a sentence');
  // The page opens with that sentence, not with a detail, and has the props of the component itself first.
  assert.deepEqual(parts.filter(({ name, text }) => !partOf(name).text[0].startsWith(text) || partOf(name).tables[0]?.name !== name).map(({ name }) => name), []);
  assert.deepEqual(SETS.filter(({ id }) => !parts.some((part) => part.set === id)), []);
  assert.deepEqual(SCREEN_GROUPS.flatMap(({ names }) => names).sort(), Object.keys(SCREENS).sort());
  assert.ok(Object.keys(SCREENS).length > Number.parseInt(SCREEN_COUNT));
});

test('the scene of every set draws, and nothing sticks out of its place', { skip }, async () => {
  for (const width of [1440, 390]) {
    const { page, wrong } = await open('/components?show=scenes', { viewport: { width, height: 900 } });
    for (const { id } of SETS) {
      await page.locator(`.scene[data-set="${id}"]`).scrollIntoViewIfNeeded();
      await page.locator(`.scene[data-set="${id}"] .cell`).first().waitFor();
    }
    const out = await page.evaluate(() => [...document.querySelectorAll('.cell')].filter((cell) => cell.scrollWidth > cell.clientWidth + 1).map((cell) => cell.querySelector('h3').textContent));
    assert.deepEqual(out, [], `at ${width} px`);
    assert.deepEqual(wrong, []);
    await page.close();
  }
});

/** Runs `check` over the list, six at a time, or one for each core where there are fewer. */
const each = async (list, check, at = 6) => {
  const rest = [...list];
  await Promise.all(Array.from({ length: Math.min(at, availableParallelism()) }, async () => {
    while (rest.length) await check(rest.shift());
  }));
};

test('every block is one file, in one group and one category, and has its pictures', () => {
  const files = readdirSync(`${here}src/blocks`).filter((file) => file.endsWith('.tsx')).map((file) => file.slice(0, -4));
  const ids = BLOCKS.map(([id]) => id).sort();
  assert.deepEqual(ids, files.sort());
  assert.deepEqual(KINDS.flatMap(({ blocks }) => blocks).sort(), ids);
  for (const { id, blocks } of BLOCK_GROUPS) assert.deepEqual(KINDS.filter((kind) => kind.in === id).flatMap((kind) => kind.blocks).sort(), Object.keys(blocks).sort(), id);
  const pictures = (names) => names.flatMap((name) => [`${name}.webp`, `${name}-dark.webp`]).sort();
  assert.deepEqual(readdirSync(`${here}public/thumbs/blocks`).sort(), pictures(ids), 'run tools/thumbs.mjs');
  assert.deepEqual(readdirSync(`${here}public/thumbs/parts`).sort(), pictures([...partsOf().map(({ name }) => name), ...VARIANTS.map(({ id }) => id)]), 'run tools/thumbs.mjs');
});

test('every block draws at both widths, light and dark, with nothing sticking out and nothing serious from axe', { skip }, async () => {
  const axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
  await each(BLOCK_GROUPS.flatMap((group) => [[group, 1440], [group, 390]]), async ([group, width]) => {
    const { page, wrong } = await open(`/blocks/${group.id}`, { viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    for (const id of Object.keys(group.blocks)) {
      const live = page.locator(`#${id} .block-live`);
      await live.scrollIntoViewIfNeeded();
      await page.waitForFunction((name) => document.querySelector(`#${name} .block-live`).firstElementChild?.matches(':not(.wait)'), id);
      assert.ok(await live.evaluate((room) => room.scrollWidth <= room.clientWidth && room.offsetHeight > 60), `${id} at ${width} px`);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `/blocks/${group.id} at ${width} px`);
    await page.evaluate(axe);
    for (const mode of ['light', 'dark']) {
      if (mode === 'dark') {
        await page.getByRole('button', { name: 'Use dark colors' }).click();
        // Buttons and fields fade to their new colors.
        await page.waitForTimeout(500);
      }
      // A branch of a tree has its own words as its name, and the rows under it are inside it.
      const bad = await page.evaluate(async () => (await globalThis.axe.run('main')).violations.map((one) => ({ ...one, nodes: one.nodes.filter(({ html }) => one.id !== 'label-content-name-mismatch' || !html.includes('role="treeitem"')) })).filter(({ nodes }) => nodes.length).filter(({ impact }) => impact === 'serious' || impact === 'critical').map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map(({ html }) => html.slice(0, 160)).join(' | ')}`));
      assert.deepEqual(bad, [], `/blocks/${group.id} at ${width} px, ${mode}`);
    }
    assert.deepEqual(wrong, [], group.id);
    await page.close();
  });
});

/** What a person does in a block, and the words that must stand in it after. */
const USES = [
  ['schedule', 'critical-path', (one) => one.getByText('Can wait 8 days').waitFor()],
  ['schedule', 'dependency-editor', async (one) => { await one.getByRole('button', { name: 'Do not wait for Install the glass' }).click(); await one.getByText('It waits for nothing').waitFor(); await one.getByRole('button', { name: 'Undo' }).click(); await one.getByLabel('Days after Install the glass').waitFor(); }],
  ['schedule', 'board-toolbar', async (one) => { await one.getByText('By person').click(); await one.getByText('Kenji Arai').first().waitFor(); }],
  ['schedule', 'undo-history', async (one, page) => { await one.getByRole('button', { name: 'Glass, a day longer' }).click(); await one.getByRole('button', { name: 'Heating, a day longer' }).click(); await one.getByRole('button', { name: 'History, 2 of 2' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Go here' }).last().click(); await one.getByText('History, 0 of 2').waitFor(); }],
  ['schedule', 'conflict-dialog', async (one, page) => { await one.getByRole('button', { name: 'Solve it' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Do it' }).click(); await one.getByText('Jan 25 to Jan 26, Ola Berg').waitFor(); }],
  ['schedule', 'recurrence-scope', async (one, page) => { await one.getByRole('button', { name: 'Move to 14:00' }).click(); await page.getByRole('dialog').getByText('January 20 and the ones after it').click(); await page.getByRole('dialog').getByRole('button', { name: 'Move 3' }).click(); await one.getByText('February 3, 14:00').waitFor(); }],
  ['schedule', 'leave-approvals', async (one, page) => { await one.getByRole('button', { name: 'Refuse Kenji Arai' }).click(); await page.getByRole('dialog').getByRole('textbox').fill('The glass comes'); await page.getByRole('dialog').getByRole('button', { name: 'Refuse' }).click(); await one.getByRole('tab', { name: /Answered/ }).click(); await one.getByText('The glass comes').waitFor(); }],
  ['schedule', 'room-booking', async (one) => { await one.getByRole('group', { name: 'Times in Library' }).getByRole('button', { name: '09:00' }).click(); await one.getByText('Library, 09:00, one hour').waitFor(); }],
  ['schedule', 'shift-coverage', async (one) => { for (const day of ['Thu', 'Sat', 'Sat', 'Sun']) await one.getByRole('button', { name: new RegExp(`on ${day}$`) }).click(); await one.getByText('Every day is full').waitFor(); }],
  ['tables', 'filter-builder', async (one) => { await one.getByRole('button', { name: 'Remove rule 1' }).click(); await one.getByRole('button', { name: 'Remove rule 1' }).click(); await one.getByText('24 of 24 orders').waitFor(); }],
  ['tables', 'inline-edit', async (one, page) => { await one.getByText('Clara Mendes').first().dblclick(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('Clara M.'); await page.keyboard.press('Enter'); await one.getByText('not saved: A-2041').waitFor(); await one.getByRole('button', { name: 'Drop' }).click(); await one.getByText('Clara Mendes').first().waitFor(); }],
  ['tables', 'permission-matrix', async (one) => { await one.getByRole('checkbox', { name: 'Guest: Delete a project' }).click(); await one.getByText('2 changed').waitFor(); }],
  ['tables', 'tree-table', async (one) => { await one.getByRole('button', { name: 'Fold all' }).click(); await one.getByText('Final check').waitFor({ state: 'hidden' }); }],
  ['tables', 'compare-table', async (one) => { await one.getByText('Alba Vetro').click(); await one.getByText('€11,200').waitFor(); }],
  ['tables', 'duplicate-merge', async (one) => { await one.getByRole('button', { name: 'Join them' }).click(); await one.getByText('Clara Mendes, clara@example.com, 555 0142, Lisbon').waitFor(); }],
  ['numbers', 'donut-total', async (one) => { await one.getByText('Install', { exact: true }).last().click(); await one.getByText('182', { exact: true }).first().waitFor(); }],
  ['numbers', 'status-monitor', async (one) => { await one.getByRole('button', { name: /95 minutes/ }).click(); await one.getByText('Nobody could sign in, for 95 minutes').waitFor(); }],
  ['numbers', 'chart-records', async (one) => { await one.getByText('Open', { exact: true }).first().click(); await one.getByRole('heading', { name: 'Open' }).waitFor(); }],
  ['forms', 'invite-people', async (one, page) => { await one.getByRole('textbox').first().click(); await page.keyboard.type('new@example.com,'); await one.getByRole('button', { name: 'Invite 2' }).click(); await one.getByRole('button', { name: 'Take back the invitation of new@example.com' }).waitFor(); }],
  ['forms', 'repeating-rows', async (one, page) => { await one.getByRole('button', { name: 'Add a line' }).click(); await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Line 3, what'); }],
  ['forms', 'range-filter', async (one) => { await one.getByRole('button', { name: 'Any price' }).click(); await one.getByText('180 of 180 rooms').waitFor(); }],
  ['forms', 'time-slots', async (one) => { await one.getByRole('button', { name: '09:45' }).click(); await one.getByRole('textbox', { name: /Your email/ }).fill('a@example.com'); await one.getByRole('button', { name: 'Book 09:45' }).click(); await one.getByText('A message goes to a@example.com').waitFor(); }],
  ['forms', 'transfer-list', async (one) => { await one.getByRole('checkbox', { name: 'Region' }).click(); await one.getByRole('button', { name: 'Put in the export' }).click(); await one.getByRole('list', { name: 'In the export' }).getByText('Region').waitFor(); }],
  ['forms', 'password-strength', async (one) => { await one.getByLabel('New password', { exact: true }).fill('greenHouse 2027'); await one.getByText('Strong', { exact: true }).waitFor(); }],
  ['frame', 'command-search', async (one, page) => { await one.getByRole('combobox', { name: 'Search everything here' }).fill('kenji'); await page.keyboard.press('Enter'); await page.getByText('You chose Kenji Arai').first().waitFor(); }],
  ['frame', 'settings-layout', async (one) => { await one.getByRole('textbox', { name: 'Name' }).fill('Hana S.'); await one.getByText('Not saved').waitFor(); await one.getByRole('button', { name: 'Undo' }).click(); await one.getByText('Not saved').waitFor({ state: 'detached' }); }],
  ['frame', 'notification-menu', async (one, page) => { await one.getByRole('button', { name: 'News' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'I read them all' }).click(); await page.getByRole('dialog').getByText('Only new').click(); await page.getByText('Nothing new.').waitFor(); }],
  ['frame', 'breadcrumb-menus', async (one, page) => { await one.getByRole('button', { name: /change the project/ }).click(); await page.getByRole('menuitemradio', { name: 'West side' }).click(); await one.getByRole('heading', { name: 'West side, Plan' }).waitFor(); }],
  ['records', 'share-dialog', async (one, page) => { await one.getByRole('button', { name: 'Share' }).click(); await page.getByRole('dialog').getByRole('textbox', { name: 'Add someone' }).fill('ines@example.com'); await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click(); await page.getByRole('dialog').getByRole('combobox', { name: 'What ines may do' }).waitFor(); }],
  ['records', 'folder-tree', async (one, page) => { await one.getByRole('button', { name: 'Move Roof, east side.pdf' }).click(); await page.getByRole('menuitem', { name: 'Doors' }).click(); await one.getByRole('treeitem', { name: 'Doors' }).click(); await one.getByRole('button', { name: 'Move Roof, east side.pdf' }).waitFor(); }],
  ['records', 'version-history', async (one) => { await one.getByRole('button', { name: /January 12/ }).click(); await one.getByRole('button', { name: 'Bring this one back' }).click(); await one.getByRole('button', { name: /You/ }).waitFor(); }],
  ['account', 'verification-code', async (one, page) => { await one.locator('input').first().click(); await page.keyboard.type('111111'); await one.getByText('That code is not right').waitFor(); }],
  ['account', 'api-keys', async (one, page) => { await one.getByRole('button', { name: 'New key' }).click(); await page.getByRole('dialog').getByRole('textbox').fill('Shop two'); await page.getByRole('dialog').getByRole('button', { name: 'Make the key' }).click(); await one.getByText('Copy it now').waitFor(); }],
  ['account', 'plan-choice', async (one) => { await one.getByText('By month', { exact: true }).click(); await one.getByText('€72').waitFor(); }],
  ['assistant', 'team-chat', async (one, page) => { await one.getByRole('button', { name: /Heating/ }).click(); await one.getByRole('textbox', { name: 'Message to Heating' }).fill('Thank you'); await page.keyboard.press('Enter'); await one.getByText('Thank you').first().waitFor(); }],
  ['states', 'first-run', async (one) => { await one.getByRole('button', { name: 'Invite people' }).click(); await one.getByText('2 of 4 done').waitFor(); }],
  ['schedule', 'day-agenda', async (one) => { await one.getByText('Wed 20').click(); await one.getByText('Nothing on this day').waitFor(); }],
  ['schedule', 'recurrence-rule', async (one) => { await one.getByText('Mon, Feb 1', { exact: true }).waitFor(); await one.getByRole('button', { name: 'Mon', exact: true }).click(); await one.getByText('Thu, Mar 18').waitFor(); }],
  ['schedule', 'load-grid', async (one, page) => { await one.getByRole('button', { name: '52, Kenji Arai, week of Jan 25' }).click(); await page.getByRole('dialog').getByText('12 hours too many').waitFor(); }],
  ['schedule', 'skill-match', async (one) => { await one.getByText('Crane', { exact: true }).click(); await one.getByText(/Knows all of it, 32 hours/).waitFor(); }],
  ['schedule', 'what-if', async (one) => { await one.getByText('1 day after the promised day').waitFor(); await one.getByRole('button', { name: 'Move all four' }).click(); await one.getByRole('button', { name: 'Undo' }).click(); await one.getByText('The promised day holds').waitFor(); }],
  ['schedule', 'late-work', async (one, page) => { await one.getByRole('button', { name: 'New day for Old mill valves' }).click(); await page.getByRole('menuitem', { name: 'Friday' }).click(); await one.getByText('3 tasks, 7 days in all').waitFor(); }],
  ['schedule', 'plan-export', async (one, page) => { await one.getByRole('button', { name: 'Export the plan' }).click(); await page.getByRole('dialog').getByText('9 weeks. 3 pages of A4').waitFor(); await page.getByRole('dialog').getByText('A3', { exact: true }).click(); await page.getByRole('dialog').getByText('9 weeks. 2 pages of A3').waitFor(); }],
  ['schedule', 'waiting-list', async (one) => { await one.getByRole('button', { name: 'Offer it to Sara Costa' }).click(); await one.getByText('Sara Costa has it now, and gets a message.').waitFor(); }],
  ['tables', 'pager-table', async (one) => { await one.getByLabel('Rows on a page').selectOption('12'); await one.getByText('1 to 12 of 24').waitFor(); await one.getByRole('button', { name: 'Sum' }).click(); await one.getByRole('columnheader', { name: 'Sum' }).and(one.locator('[aria-sort=ascending]')).waitFor(); }],
  ['tables', 'table-chart', async (one) => { await one.getByRole('checkbox', { name: 'All orders' }).click(); await one.getByRole('checkbox', { name: 'All orders' }).click(); await one.getByText('Tick a row to see it here').waitFor(); }],
  ['tables', 'table-states', async (one) => { await one.getByRole('button', { name: 'Try again' }).click(); await one.getByText('A-2041').waitFor(); }],
  ['tables', 'find-in-table', async (one) => { await one.getByRole('searchbox').fill('clara'); await one.getByText('1 of 2').waitFor(); await one.getByRole('button', { name: 'Next' }).click(); await one.getByText('2 of 2').waitFor(); }],
  ['numbers', 'burndown-card', async (one) => { await one.getByText('8 hours behind').waitFor(); for (let i = 0; i < 3; i++) await one.getByRole('button', { name: '3 hours done' }).click(); await one.getByText('In time', { exact: true }).waitFor(); }],
  ['numbers', 'annotated-chart', async (one) => { await one.getByRole('textbox', { name: /What happened/ }).fill('New prices'); await one.getByRole('button', { name: 'Add the note' }).click(); await one.getByText('Jan 17: New prices').waitFor(); }],
  ['numbers', 'score-card', async (one) => { await one.getByRole('button', { name: /^2 stars/ }).click(); await one.getByText('I had to call three times.').waitFor(); await one.getByText('Warm in winter').waitFor({ state: 'detached' }); }],
  ['forms', 'address-form', async (one) => { await one.getByRole('textbox', { name: /Street/ }).fill('Rua das Flores 12'); await one.getByRole('textbox', { name: /City/ }).fill('Lisbon'); await one.getByRole('textbox', { name: /Postal code/ }).fill('1200'); await one.getByRole('button', { name: 'Save the address' }).click(); await one.getByText('Write it like 1200-012').waitFor(); }],
  ['forms', 'conditional-fields', async (one) => { await one.getByText('Somebody could get hurt').click(); await one.getByText('Keep people away from it').waitFor(); await one.getByText('A question about a bill').click(); await one.getByRole('textbox', { name: /Number of the bill/ }).waitFor(); }],
  ['forms', 'quick-add', async (one) => { await one.getByRole('textbox', { name: /New task/ }).fill('Paint the door tomorrow @ines'); await one.getByRole('button', { name: 'Add', exact: true }).click(); const list = one.getByRole('list', { name: 'Tasks' }); await list.getByText('Paint the door', { exact: true }).waitFor(); await list.getByText('Tomorrow').waitFor(); await list.getByText('Ines').waitFor(); }],
  ['forms', 'availability-week', async (one) => { await one.getByText('20 hours a week').waitFor(); await one.getByRole('button', { name: 'Wed, the whole day' }).click(); await one.getByText('28 hours a week').waitFor(); }],
  ['forms', 'error-summary', async (one, page) => { await one.getByRole('button', { name: 'Make the project' }).click(); await one.getByText('3 fields need another look').waitFor(); await one.getByRole('link', { name: 'Write a number above 0' }).click(); await page.waitForFunction(() => document.activeElement?.id === 'project-budget'); }],
  ['forms', 'autosave-note', async (one) => { await one.getByText('Connected').click(); await one.getByRole('textbox').fill('Two words'); await one.getByText('Not saved, no connection').waitFor(); await one.getByText('Connected').click(); await one.getByRole('button', { name: 'Try again' }).click(); await one.getByText('Saved', { exact: true }).waitFor(); }],
  ['frame', 'step-header', async (one, page) => { await one.getByRole('button', { name: 'Next' }).click(); await one.getByRole('button', { name: 'Leave' }).click(); await page.getByRole('alertdialog').getByRole('button', { name: 'Leave' }).click(); await one.getByText('You stopped at step 3 of 4.').waitFor(); }],
  ['frame', 'open-tabs', async (one) => { await one.getByRole('button', { name: 'Close the tab' }).click(); await one.getByRole('heading', { name: 'Hang the lights' }).waitFor(); }],
  ['frame', 'help-menu', async (one, page) => { await one.getByRole('button', { name: 'Help' }).click(); await page.getByRole('searchbox', { name: 'Search the help' }).fill('print'); await page.getByRole('button', { name: 'Print a plan' }).click(); await page.getByText('Choose the paper first.').waitFor(); }],
  ['records', 'person-hover', async (one, page) => { await one.getByRole('link', { name: 'Kenji Arai' }).hover(); await page.getByText('Away until Monday').waitFor(); }],
  ['records', 'org-chart', async (one) => { await one.getByRole('button', { name: /work for Ola Berg/ }).click(); await one.getByText('Lena Voss').waitFor({ state: 'detached' }); await one.getByRole('searchbox').fill('lena'); await one.getByText('Lena Voss').waitFor(); }],
  ['records', 'file-grid', async (one, page) => { await one.getByRole('button', { name: 'Remove' }).click(); await one.getByText('5 files').waitFor(); await page.getByRole('button', { name: 'Undo' }).click(); await one.getByText('6 files').waitFor(); }],
  ['records', 'approval-trail', async (one) => { await one.getByRole('button', { name: 'Say yes' }).click(); await one.getByText('Waits for Clara Mendes').waitFor(); }],
  ['account', 'sign-up', async (one) => { await one.getByRole('textbox', { name: /Your name/ }).fill('Hana'); await one.getByRole('textbox', { name: /Email/ }).fill('hana@example.com'); await one.getByText('This address has an account. Sign in instead.').waitFor(); await one.getByRole('textbox', { name: /Email/ }).fill('new@example.com'); await one.getByLabel(/Password/).fill('greenHouse 2027'); await one.getByRole('checkbox').click(); await one.getByRole('button', { name: 'Make the account' }).click(); await one.getByText('We wrote to new@example.com.').waitFor(); }],
  ['account', 'security-settings', async (one, page) => { await one.getByRole('button', { name: 'Turn it on' }).click(); await page.getByRole('dialog').locator('input').first().click(); await page.keyboard.type('123456'); await one.getByRole('button', { name: 'Turn it off' }).waitFor(); await one.getByRole('button', { name: 'Sign out everywhere else' }).click(); await one.getByText('Tablet, Porto').waitFor({ state: 'detached' }); }],
  ['account', 'usage-limits', async (one) => { await one.getByRole('button', { name: 'Add 5: People' }).click(); await one.getByText('18 of 25').waitFor(); await one.getByText('€8 more a month').waitFor(); }],
  ['account', 'order-summary', async (one) => { await one.getByRole('textbox', { name: /Code/ }).fill('spring'); await one.getByRole('button', { name: 'Use it' }).click(); await one.getByText('€144.90').waitFor(); }],
  ['assistant', 'conversation-list', async (one, page) => { await one.getByRole('button', { name: 'More for Which pump fits' }).click(); await page.getByRole('menuitem', { name: 'Rename' }).click(); await page.getByRole('dialog').getByRole('textbox').fill('The pump'); await page.getByRole('dialog').getByRole('button', { name: 'Rename' }).click(); await one.getByText('The pump', { exact: true }).waitFor(); }],
  ['assistant', 'answer-feedback', async (one) => { await one.getByRole('button', { name: 'Not good' }).click(); await one.getByText('Too long').click(); await one.getByRole('button', { name: 'Send' }).click(); await one.getByText(/^Thank you/).waitFor(); }],
  ['states', 'offline-bar', async (one) => { await one.getByText('Connected').click(); await one.getByText('Everything is sent').waitFor(); }],
  ['states', 'session-ending', async (one, page) => { await one.getByRole('button', { name: 'Skip the 20 minutes' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Sign out now' }).click(); await one.getByText('You are signed out').waitFor(); }],
  ['states', 'no-result', async (one) => { await one.getByRole('button', { name: 'Search for glass' }).click(); await one.getByText('Install the glass').waitFor(); }],
  ['schedule', 'event-card', async (one) => { await one.getByRole('button', { name: 'Yes' }).click(); await one.getByText('3 of 4 come').waitFor(); }],
  ['schedule', 'zoom-controls', async (one) => { await one.getByRole('button', { name: 'Closer' }).click(); await one.getByText('You see days').waitFor(); await one.getByRole('button', { name: 'All of it' }).click(); await one.getByText('You see everything').waitFor(); }],
  ['schedule', 'deadline-list', async (one) => { for (let i = 0; i < 2; i++) await one.getByRole('button', { name: 'Promise a day later: Hang the lights' }).click(); await one.getByText('All end in time').waitFor(); }],
  ['schedule', 'auto-level', async (one) => { await one.getByText('Nobody has too much').waitFor(); await one.getByRole('switch', { name: 'Move Repair at Pier 3' }).click(); await one.getByText('1 person has too much').waitFor(); }],
  ['schedule', 'plan-versions', async (one, page) => { await one.getByText('6 tasks are not as in As agreed').waitFor(); await one.getByRole('row', { name: /Connect the heating/ }).getByRole('gridcell').first().click(); await one.getByRole('button', { name: 'Put back the chosen' }).click(); await one.getByText('Put back 1 task').waitFor(); await one.getByRole('button', { name: 'Put back all' }).click(); await one.getByRole('row', { name: /Install the glass/ }).filter({ hasText: 'Moved' }).waitFor({ state: 'detached' }); await one.getByRole('button', { name: 'Keep this version' }).click(); await page.getByRole('dialog').getByRole('textbox').fill('Monday'); await page.getByRole('dialog').getByRole('button', { name: 'Keep it' }).click(); await one.getByRole('combobox', { name: 'Compare with' }).filter({ hasText: 'Monday' }).waitFor(); }],
  ['schedule', 'dispatch-desk', async (one) => { await one.getByRole('button', { name: 'Send Ruth Okafor' }).click(); await one.getByText('3 calls wait').waitFor(); }],
  ['schedule', 'task-context-menu', async (one, page) => { await one.getByText('Hang the lights').click({ button: 'right' }); await page.getByRole('menuitemradio', { name: 'Done' }).click(); await one.locator('.fs-badge', { hasText: 'Done' }).waitFor(); }],
  ['tables', 'unsaved-rows', async (one, page) => { await one.getByRole('textbox', { name: 'Sum of A-2042' }).fill('300'); await page.keyboard.press('Tab'); await one.getByText('1 row not saved').waitFor(); await one.getByRole('button', { name: 'Undo A-2042' }).click(); await one.getByText('All saved').waitFor(); }],
  ['tables', 'reorder-rows', async (one) => { await one.getByRole('button', { name: 'Up: Install the glass' }).click(); await one.getByText('2. Install the glass').waitFor(); await one.getByText('5. Hang the lights').dragTo(one.getByText('1. Order the glass')); await one.getByText('1. Hang the lights').waitFor(); }],
  ['tables', 'pivot-table', async (one) => { await one.getByLabel('Down the side').selectOption('state'); await one.getByRole('columnheader', { name: 'East' }).waitFor(); await one.getByText('Orders', { exact: true }).click(); await one.getByRole('cell', { name: '24', exact: true }).waitFor(); }],
  ['numbers', 'live-metric', async (one) => { await one.getByRole('button', { name: 'Hold' }).click(); await one.getByText('Held').waitFor(); }],
  ['numbers', 'dashboard-editor', async (one, page) => { await one.getByRole('button', { name: 'Add a card' }).click(); await page.getByRole('menuitem', { name: 'People' }).click(); await one.getByText('5 cards').waitFor(); await one.getByRole('button', { name: 'Take out Late' }).click(); await one.getByText('4 cards').waitFor(); }],
  ['numbers', 'balance-card', async (one) => { await one.getByText('There is always enough').waitFor(); await one.getByRole('checkbox', { name: 'Count Clara Mendes, invoice 014' }).click(); await one.getByText('At one point €9,750 are missing').waitFor(); }],
  ['forms', 'money-input', async (one) => { await one.getByText('You pay €1,727.53').waitFor(); await one.getByLabel('Currency').selectOption('EUR'); await one.getByText('You pay €1,850.00').waitFor(); }],
  ['forms', 'people-picker', async (one) => { await one.getByRole('checkbox', { name: 'Glass, 1 of 2' }).click(); await one.getByRole('checkbox', { name: 'Glass, 2 of 2' }).waitFor(); }],
  ['forms', 'inline-edit-field', async (one, page) => { await one.getByRole('button', { name: 'Greenhouse retrofit, change name' }).click(); await one.getByRole('textbox', { name: 'Name' }).fill('West side'); await page.keyboard.press('Escape'); await one.getByRole('button', { name: 'Greenhouse retrofit, change name' }).click(); await one.getByRole('textbox', { name: 'Name' }).fill('West side'); await page.keyboard.press('Enter'); await one.getByRole('button', { name: 'West side, change name' }).waitFor(); }],
  ['forms', 'paste-import', async (one) => { await one.getByText('2 of 4 can be added').waitFor(); await one.getByRole('button', { name: 'Add 2' }).click(); await one.getByText('2 added').waitFor(); }],
  ['forms', 'consent-form', async (one) => { await one.getByRole('checkbox', { name: 'I have read the text' }).click(); await one.getByRole('button', { name: 'Yes to all' }).click(); await one.getByText('Kept: 3 of 3').waitFor(); }],
  ['forms', 'search-suggest', async (one) => { await one.getByRole('combobox').fill('kenji'); await one.getByRole('option', { name: /Kenji Arai/ }).click(); await one.getByText('You opened Kenji Arai, glazier').waitFor(); }],
  ['forms', 'schedule-message', async (one) => { const { height } = await one.getByRole('textbox', { name: 'To Kenji, in Osaka' }).boundingBox(); assert.ok(height > 70, `three rows are ${height} pixels high`); await one.getByRole('button', { name: 'Tomorrow, 13:00' }).click(); await one.getByText(/Most people sleep then/).waitFor(); await one.getByRole('button', { name: 'Send later' }).click(); await one.getByText('It waits').waitFor(); }],
  ['forms', 'image-crop', async (one, page) => { await one.getByRole('slider', { name: 'Closer' }).focus(); await page.keyboard.press('ArrowRight'); await one.getByText('Not kept yet').waitFor(); await one.getByRole('button', { name: 'Keep it' }).click(); await one.getByText('Kept', { exact: true }).waitFor(); }],
  ['frame', 'phone-frame', async (one, page) => { await one.getByRole('button', { name: 'New task' }).click(); await page.getByRole('dialog').getByRole('textbox').fill('Paint the door'); await page.getByRole('dialog').getByRole('button', { name: 'Add it' }).click(); await one.getByText('Paint the door').waitFor(); }],
  ['frame', 'three-panes', async (one) => { await one.getByRole('button', { name: 'Move to Kept' }).click(); await one.getByRole('heading', { name: 'The door' }).waitFor(); await one.getByRole('button', { name: /^Kept/ }).click(); await one.getByText('Your delivery').first().waitFor(); }],
  ['frame', 'menu-bar', async (one, page) => { await one.getByRole('menuitem', { name: 'Insert' }).click(); await page.getByRole('menuitem', { name: 'Today' }).click(); await one.getByText('3 lines').waitFor(); await one.getByRole('menuitem', { name: 'Edit' }).click(); await page.getByRole('menuitem', { name: 'Undo' }).click(); await one.getByText('2 lines').waitFor(); }],
  ['frame', 'bottom-actions', async (one) => { await one.getByRole('button', { name: 'All' }).click(); await one.getByText('12 of 12 rooms, 42 panes').waitFor(); }],
  ['records', 'grouped-list', async (one) => { await one.getByRole('button', { name: 'M', exact: true }).click(); await one.locator('button[aria-pressed=true]', { hasText: 'M' }).waitFor(); }],
  ['records', 'related-records', async (one, page) => { await one.getByRole('button', { name: 'Cut the link to Offer, glass' }).click(); await page.getByRole('button', { name: 'Undo' }).click(); await one.getByRole('link', { name: 'Offer, glass' }).waitFor(); await one.getByRole('combobox').click(); await page.getByRole('option', { name: /Porto Glass/ }).click(); await one.getByRole('link', { name: 'Porto Glass' }).waitFor(); }],
  ['records', 'file-preview', async (one) => { await one.getByRole('button', { name: 'It is right' }).click(); await one.getByText('File 1 of 3, 3 pages, 1 checked').waitFor(); }],
  ['account', 'reset-password', async (one) => { await one.getByRole('textbox').fill('hana@example.com'); await one.getByRole('button', { name: 'Send the link' }).click(); await one.getByRole('button', { name: 'Open the link' }).click(); await one.getByLabel(/New password/).fill('greenHouse 2027'); await one.getByLabel(/Once more/).fill('greenHouse'); await one.getByText('The two are not the same').waitFor(); await one.getByLabel(/Once more/).fill('greenHouse 2027'); await one.getByRole('button', { name: 'Keep it' }).click(); await one.getByText('That worked').waitFor(); }],
  ['account', 'profile-settings', async (one) => { await one.getByRole('textbox', { name: 'What you do' }).fill('Runs the site'); await one.getByText('Not saved').waitFor(); await one.getByRole('button', { name: 'Save' }).click(); await one.getByText('Saved', { exact: true }).waitFor(); }],
  ['account', 'language-region', async (one, page) => { await one.getByRole('combobox', { name: 'Language' }).click(); await page.getByRole('option', { name: 'German' }).click(); await one.getByText('Dienstag, 19. Januar 2027').waitFor(); }],
  ['account', 'connected-apps', async (one, page) => { await one.getByRole('button', { name: 'Connect Calendar' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Allow it' }).click(); await one.getByRole('button', { name: 'Cut off Calendar' }).waitFor(); }],
  ['account', 'payment-methods', async (one, page) => { await one.getByRole('button', { name: 'Add a card' }).click(); await page.getByRole('dialog').getByRole('textbox', { name: /Number/ }).fill('5555 5555 5555 4444'); await page.getByRole('dialog').getByRole('textbox', { name: /Good until/ }).fill('13/28'); await page.getByRole('dialog').getByRole('button', { name: 'Add it' }).click(); await page.getByRole('dialog').getByText('Like 08/28').waitFor(); await page.getByRole('dialog').getByRole('textbox', { name: /Good until/ }).fill('11/28'); await page.getByRole('dialog').getByRole('button', { name: 'Add it' }).click(); await one.getByText('Card ending in 4444').waitFor(); }],
  ['account', 'billing-history', async (one) => { await one.getByRole('button', { name: 'Pay it now' }).click(); await one.getByText('€72 are open').waitFor({ state: 'detached' }); await one.getByLabel('Year').selectOption('2026'); await one.getByText('4 bills, €198').waitFor(); }],
  ['account', 'team-setup', async (one) => { await one.getByLabel('Role 1').selectOption('guest'); await one.getByText('Somebody has to lead').waitFor(); await one.getByLabel('Role 1').selectOption('lead'); await one.getByRole('button', { name: 'Make the team' }).click(); await one.getByText('Glass and roofs is ready').waitFor(); }],
  ['account', 'sso-choice', async (one) => { await one.getByRole('button', { name: 'Next' }).click(); await one.getByRole('button', { name: 'Go on with Porto Glass' }).waitFor(); await one.getByRole('button', { name: 'Another address' }).click(); await one.getByRole('textbox').fill('clara@example.com'); await one.getByRole('button', { name: 'Next' }).click(); await one.getByRole('button', { name: 'Send me a link' }).waitFor(); }],
  ['assistant', 'support-widget', async (one) => { await one.getByRole('button', { name: 'My delivery' }).click(); await one.getByText(/on Tuesday before noon/).waitFor(); await one.getByRole('button', { name: 'Get a person' }).click(); await one.getByText('Answers in a minute').waitFor(); }],
  ['assistant', 'prompt-tools', async (one, page) => { await one.getByRole('button', { name: 'Look at 1' }).click(); await page.getByRole('menuitemcheckbox', { name: 'Orders' }).click(); await one.getByText('It looks at the plan and orders.').waitFor(); }],
  ['assistant', 'starter-prompts', async (one, page) => { await one.getByRole('button', { name: 'Which task can wait?' }).click(); await one.getByRole('textbox').press('Enter'); await one.getByRole('button', { name: 'New talk' }).waitFor(); }],
  ['assistant', 'plan-proposal', async (one) => { await one.getByText('Done 2 days earlier').waitFor(); await one.getByRole('checkbox', { name: 'Final check' }).click(); await one.getByText('Done on the same day').waitFor(); }],
  ['states', 'page-banner', async (one) => { for (let i = 0; i < 3; i++) await one.getByRole('button', { name: 'Close' }).click(); await one.getByRole('button', { name: 'Show the news again' }).waitFor(); }],
  ['states', 'permission-request', async (one, page) => { await one.getByRole('button', { name: 'Turn messages on' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Block' }).click(); await one.getByText('Your browser said no').waitFor(); }],
  ['states', 'maintenance-page', async (one) => { await one.getByRole('textbox').fill('hana@example.com'); await one.getByRole('button', { name: 'Tell me' }).click(); await one.getByText('We write to hana@example.com when it is over.').waitFor(); }],
  ['states', 'long-job', async (one) => { await one.getByRole('button', { name: 'Go on in the background' }).click(); await one.getByRole('button', { name: 'Show it' }).click(); await one.getByRole('button', { name: 'Stop' }).click(); await one.getByText('Stopped. Nothing was changed.').waitFor(); }],
  ['states', 'notification-center', async (one) => { await one.getByRole('button', { name: 'Later: Ola Berg asked you about the old frames' }).click(); await one.getByText('Kept for later').click(); await one.getByRole('button', { name: 'Back: Ola Berg asked you about the old frames' }).waitFor(); }],
];

test('the blocks do what their buttons say', { skip }, async () => {
  const off = [];
  const check = async ([group, id, use]) => {
    const { page, wrong } = await open(`/blocks/${group}`, { reducedMotion: 'reduce' });
    page.setDefaultTimeout(10_000);
    const live = page.locator(`#${id} .block-live`);
    try {
      await live.scrollIntoViewIfNeeded();
      await page.waitForFunction((name) => document.querySelector(`#${name} .block-live`).firstElementChild?.matches(':not(.wait)'), id);
      // The blocks around it come in too and move the page. Wait until they stand, then bring this one back.
      await page.waitForFunction((name) => {
        const top = document.querySelector(`#${name}`).getBoundingClientRect().top + scrollY;
        const quiet = !document.querySelector('.block-live > .wait[role=status]') && window.top0 === top;
        window.top0 = top;
        return quiet;
      }, id, { polling: 200 });
      await live.scrollIntoViewIfNeeded();
      await use(live, page);
    } catch (error) {
      off.push(`${id}: ${error.message.slice(0, 300)}`);
    }
    if (wrong.length) off.push(`${id}: ${wrong.join(' ')}`);
    await page.close();
  };
  // Firefox has one mouse for all its pages, so a use that rests or drags it goes alone.
  const rests = ([, , use]) => /\.hover\(|\.dragTo\(|mouse\./.test(String(use));
  // All pages of a Firefox share one mouse, and two presses at once wait for each other.
  await each(USES.filter((one) => !rests(one)), check, process.env.FLOWACT_BROWSER === 'firefox' ? 1 : 6);
  for (const one of USES.filter(rests)) await check(one);
  assert.deepEqual(off, []);
});

test('the lists of blocks and components show every picture, in both looks and at both widths', { skip }, async () => {
  const axe = readFileSync(createRequire(new URL('../../../tools/package.json', import.meta.url)).resolve('axe-core/axe.min.js'), 'utf8');
  for (const width of [1440, 390]) for (const [path, count] of [['/blocks', KINDS.length], ['/blocks?show=all', BLOCKS.length], ['/components', partsOf().length + VARIANTS.length]]) {
    const { page, wrong } = await open(path, { viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const cards = page.locator(path.endsWith('blocks') ? '.kinds > li' : '.shots > li');
    await cards.nth(count - 1).waitFor();
    assert.equal(await cards.count(), count, path);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} at ${width} px`);
    await page.evaluate(axe);
    for (const mode of ['light', 'dark']) {
      if (mode === 'dark') {
        await page.getByRole('button', { name: 'Use dark colors' }).click();
        await page.waitForTimeout(500);
      }
      const broken = await page.evaluate(async () => (await Promise.all([...document.querySelectorAll('.shot img')].filter((one) => getComputedStyle(one).display !== 'none').map(async (one) => { one.loading = 'eager'; await one.decode().catch(() => {}); return one.naturalWidth ? '' : one.src; }))).filter(Boolean));
      assert.deepEqual(broken, [], `${path}, ${mode}`);
      const bad = await page.evaluate(async () => (await globalThis.axe.run('main')).violations.filter(({ impact }) => impact === 'serious' || impact === 'critical').map(({ id, nodes }) => `${id}: ${nodes[0].html.slice(0, 200)}`));
      assert.deepEqual(bad, [], `${path} at ${width} px, ${mode}`);
    }
    assert.deepEqual(wrong, [], path);
    await page.close();
  }
});

test('a component is found by the other names it has, and what it does behind a prop has its own place', { skip }, async () => {
  const parts = partsOf().map(({ name }) => name);
  assert.deepEqual([...Object.keys(ALSO), ...VARIANTS.map(({ of }) => of)].filter((name) => !parts.includes(name)), []);
  const { page, wrong } = await open('/components');
  const search = page.getByRole('searchbox', { name: 'Find a component' });
  for (const [word, name] of [['modal', 'Dialog'], ['toast', 'Toaster'], ['segmented control', 'ToggleGroup'], ['multi select', 'MultiSelect'], ['date range', 'DateRangePicker']]) {
    await search.fill(word);
    await page.locator('.shots').getByRole('link', { name, exact: true }).waitFor();
  }
  await page.locator('.shots').getByRole('link', { name: 'DateRangePicker', exact: true }).click();
  await page.waitForURL('**/components/DatePicker#DateRangePicker');
  await page.locator('#DateRangePicker .fs-date-picker').waitFor();
  assert.deepEqual(wrong, []);
  await page.close();
});

test('one search finds a component, a block, a template, a chart, and a page of the docs, by key and by button', { skip }, async () => {
  const { page, wrong } = await open('/views');
  await page.waitForFunction(() => document.documentElement.dataset.fsPreset);
  const asked = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  const field = page.getByRole('combobox', { name: 'Search the site and the docs' });
  for (const [word, name, href] of [['date range', 'DateRangePicker', '/components/DatePicker#DateRangePicker'], ['delete confirm', 'Delete confirmation', '/blocks/states/delete-confirm'], ['help desk', 'Help desk', '/screens/help'], ['treemap', 'Treemap', '/charts#treemap'], ['time zones', 'Dates and time zones', `${DOCS}/guides/dates/`]]) {
    await page.keyboard.press('ControlOrMeta+k');
    await field.fill(word);
    const row = page.getByRole('option', { name }).first();
    await row.waitFor();
    assert.equal(await row.evaluate((one) => (one.closest('a') ?? one.querySelector('a')).getAttribute('href')), href);
    // The first one empties the field.
    for (let i = 0; i < 2; i++) await page.keyboard.press('Escape');
    await field.waitFor({ state: 'detached' });
  }
  assert.equal(asked.filter((path) => path === '/search.json').length, 1);
  await page.getByRole('button', { name: 'Search' }).click();
  await field.fill('splitter');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/components/Resizable');
  await field.waitFor({ state: 'detached' });
  assert.deepEqual(wrong, []);
  await page.close();
});

test('at 320 px one button shows all six pages, whole, and a press goes there', { skip }, async () => {
  const { page, wrong } = await open('/', { viewport: { width: 320, height: 640 } });
  const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
  assert.equal(await links.count(), 0);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  for (const [, name] of MENU) {
    const box = await links.filter({ hasText: name }).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 640, `${name}: ${JSON.stringify(box)}`);
  }
  await links.filter({ hasText: 'Themes' }).click();
  await page.waitForURL('**/themes');
  assert.equal(await links.count(), 0);
  assert.deepEqual(wrong, []);
  await page.close();
});

test('every page describes itself and names its own address', { skip }, async () => {
  const paths = [...(await (await fetch(`${address}/sitemap.xml`)).text()).matchAll(/<loc>([^<]+)</g)].map(([, url]) => url.slice(SITE.length) || '/');
  assert.ok(paths.length > 350);
  const said = new Map();
  await each([...paths, ...LIVE], async (path) => {
    const html = await (await fetch(address + path)).text();
    const text = /<meta name="description" content="([^"]+)"/.exec(html)?.[1];
    assert.ok(text, `${path} says nothing`);
    assert.ok(!said.has(text), `${path} says the same as ${said.get(text)}: ${text}`);
    said.set(text, path);
    assert.equal(/<link rel="canonical" href="([^"]+)"/.exec(html)?.[1].replace(/\/$/, ''), (SITE + path).replace(/\/$/, ''));
  });
});

test('the header stays inside the window at every width', { skip }, async () => {
  const { page } = await open('/blocks');
  for (const width of [320, 390, 600, 768, 880, 900, 1024, 1041, 1121]) {
    await page.setViewportSize({ width, height: 900 });
    // WebKit lays the page out a moment after its window changes.
    await page.waitForFunction((now) => innerWidth === now && document.documentElement.scrollWidth <= now && document.querySelector('.head a').getBoundingClientRect().left >= 15 && document.querySelector('.head-out').getBoundingClientRect().right <= now, width, { timeout: 5000 }).catch(() => assert.fail(`at ${width} px`));
  }
  await page.close();
});

test('a block at the width of a phone, its code inside the page with its records, and the search', { skip }, async () => {
  const { page, wrong } = await open('/blocks/schedule');
  const block = page.locator('#task-detail');
  await block.getByRole('button', { name: 'Mobile' }).click();
  assert.ok((await block.locator('.block-live').boundingBox()).width < 391);
  await block.getByRole('button', { name: 'Code' }).click();
  await block.getByText("from 'flowact/gantt'").first().waitFor();
  assert.equal(await block.locator('.take').count(), 2);
  // The code in another framework, and the choice stays on the next page.
  await block.getByRole('tab', { name: 'Angular' }).click();
  await block.getByText("from 'flowact/angular'").first().waitFor();
  // The command names a file of this site, and that file holds the code on the page.
  const command = await block.locator('.block-add code').innerText();
  assert.ok(command.startsWith(`npx shadcn@latest add ${SITE}/r/angular/task-detail.json`), command);
  const item = await (await fetch(`${address}/r/angular/task-detail.json`)).json();
  assert.deepEqual(item.files.map(({ target, type }) => [target, type]), [['app/blocks/task-detail.ts', 'registry:file'], ['app/blocks/plan.ts', 'registry:file']]);
  assert.match(item.dependencies.join(), /^flowact@\^\d+\.\d+\.\d+$/);
  for (const framework of ['react', 'vue', 'svelte', 'angular']) {
    const index = await (await fetch(`${address}/r/${framework}/registry.json`)).json();
    assert.deepEqual(index.items.map(({ name }) => name), BLOCKS.map(([id]) => id));
  }
  // Long lines scroll inside the code, or are none: the code is as wide as the block it belongs to.
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const wide = await block.evaluate((one) => ({ block: one.clientWidth, code: Math.max(...[...one.querySelectorAll('.take, .take pre')].map((each) => each.getBoundingClientRect().width)), page: document.documentElement.scrollWidth - innerWidth }));
    assert.ok(wide.code < wide.block + 1 && wide.page <= 0, `${width}: ${JSON.stringify(wide)}`);
  }
  await page.goto(`${address}/blocks`);
  await page.getByRole('searchbox', { name: 'Find a block' }).fill('delete');
  await page.getByRole('link', { name: 'Delete confirmation' }).click();
  await page.waitForURL('**/blocks/states#delete-confirm');
  await page.locator('#delete-confirm').getByRole('button', { name: 'Code' }).click();
  await page.locator('#delete-confirm').getByRole('tab', { name: 'Angular', selected: true }).waitFor();
  await page.locator('#delete-confirm').getByRole('link', { name: 'Delete confirmation' }).click();
  await page.waitForURL('**/blocks/states/delete-confirm');
  await page.getByText("from 'flowact/angular'").first().waitFor();
  const map = await (await fetch(`${address}/sitemap.xml`)).text();
  assert.equal(map.match(/\/blocks\/[\w-]+\/[\w-]+</g).length, BLOCKS.length);
  assert.deepEqual(wrong, []);
  await page.close();
});

test('every component runs its own example, in the middle or over the width', { skip }, async () => {
  const off = [];
  await each(partsOf(), async ({ name }) => {
    for (const width of [1440, 390]) {
      const { page, wrong } = await open(`/components/${name}`, { viewport: { width, height: 900 } });
      await page.waitForFunction(() => document.querySelector('.example > div')?.childElementCount);
      const said = await page.evaluate(() => {
        const example = document.querySelector('.example');
        const room = example.firstElementChild.getBoundingClientRect();
        const shown = [...example.firstElementChild.children].filter((one) => getComputedStyle(one).position !== 'fixed').map((one) => one.getBoundingClientRect()).filter((box) => box.width > 2);
        const start = Math.min(...shown.map(({ left }) => left)) - room.left;
        const end = room.right - Math.max(...shown.map(({ right }) => right));
        return example.scrollWidth > example.clientWidth || Math.abs(start - end) > 12 ? `${Math.round(start)} px before it, ${Math.round(end)} px after it` : '';
      });
      if (said) off.push(`${name} at ${width}: ${said}`);
      if (wrong.length) off.push(`${name}: ${wrong.join(' ')}`);
      await page.close();
    }
  });
  assert.deepEqual(off, []);
});

for (const width of [1440, 390]) {
  test(`the pages at ${width} px: no error, no sideways scroll, nothing serious from axe`, { skip }, async () => {
    for (const path of PAGES) {
      const { page, wrong } = await open(path, { viewport: { width, height: 900 } });
      await page.waitForFunction(() => document.documentElement.dataset.fsPreset);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width, `${path} scrolls sideways`);
      await page.addScriptTag({ content: readFileSync(new URL('../../../tools/node_modules/axe-core/axe.min.js', import.meta.url), 'utf8') });
      const found = await page.evaluate(async () => {
        const { violations } = await globalThis.axe.run({ exclude: ['iframe'] }, { iframes: false });
        return violations.filter((one) => ['serious', 'critical'].includes(one.impact)).map((one) => `${one.id}: ${one.nodes.map((node) => node.html.slice(0, 120)).join(' | ')}`);
      });
      assert.deepEqual(found, [], path);
      assert.deepEqual(wrong, [], path);
      await page.close();
    }
  });
}

test('dragging a task moves the launch date, and undo brings it back', { skip }, async () => {
  const { page } = await open('/');
  const said = () => page.locator('.hero-date').innerText();
  await page.keyboard.press('Shift'); // ends the show, so the plan is the visitor's
  const first = await said();
  const bar = page.locator('.fs-gantt-bar[data-id="p3"]');
  await bar.waitFor();
  const box = await bar.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction((text) => document.querySelector('.hero-date').innerText !== text, first);
  assert.match(await said(), /^Launch moved to \w+, (February|March) \d+$/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction((text) => document.querySelector('.hero-date').innerText === text, first);
  await page.close();
});

test('the first page shows by itself that the plan moves, and leaves nothing behind', { skip }, async () => {
  const { page, wrong } = await open('/');
  await page.getByText('Launch moved to Monday, March 1').waitFor();
  await page.getByText('Launch on Monday, February 22').waitFor();
  await page.locator('.show-hand').waitFor({ state: 'detached' });
  assert.ok(await page.getByRole('button', { name: 'Undo' }).isDisabled());
  assert.deepEqual(wrong, []);
  await page.close();
  const still = await open('/', { reducedMotion: 'reduce' });
  await still.page.waitForTimeout(2600);
  assert.equal(await still.page.locator('.show-hand').count(), 0);
  assert.match(await still.page.locator('.hero-date').innerText(), /February 22/);
  await still.page.close();
});

test('an edit in one view is there in the next', { skip }, async () => {
  const { page, wrong } = await open('/views');
  const ways = page.locator('.ways-names button');
  await ways.filter({ hasText: 'Board' }).click();
  const card = page.locator('.fs-kb-card', { hasText: 'Book venues' });
  await card.focus();
  for (const key of ['Space', 'ArrowRight', 'Space']) await page.keyboard.press(key);
  await ways.filter({ hasText: 'Grid' }).click();
  const row = page.locator('.fs-grid-row', { hasText: 'Book venues' });
  await row.waitFor();
  assert.match(await row.innerText(), /Design/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.fs-grid-row')].some((one) => /Book venues/.test(one.textContent) && /No team yet/.test(one.textContent)));
  assert.deepEqual(wrong, []);
  await page.close();
});

test('every chart draws and opens its code', { skip }, async () => {
  const { page, wrong } = await open('/charts');
  await page.waitForFunction(() => document.documentElement.dataset.fsPreset);
  const tiles = page.locator('.tile');
  const count = await tiles.count();
  assert.ok(count >= 28);
  for (let i = 0; i < count; i++) {
    await tiles.nth(i).scrollIntoViewIfNeeded();
    await tiles.nth(i).locator('svg, canvas').first().waitFor();
  }
  await tiles.first().getByRole('button', { name: /Code/ }).click();
  const code = page.locator('pre', { hasText: 'export default function' });
  await code.waitFor();
  assert.doesNotMatch(await code.innerText(), /@flowact/);
  assert.deepEqual(wrong, []);
  await page.close();
});

test('the code of a screen by its address, and the screen behind it', { skip }, async () => {
  const { page, wrong } = await open('/screens/factory?code');
  await page.locator('pre', { hasText: 'export function Factory' }).waitFor();
  assert.doesNotMatch(await page.locator('pre').innerText(), /@flowact/);
  for (const [label, own] of [['Vue', '<template>'], ['Svelte', '<script lang="ts">'], ['Angular', '@Component('], ['Its data', 'createStore']]) {
    await page.getByRole('group', { name: 'File' }).getByText(label, { exact: true }).click();
    await page.locator('pre', { hasText: own }).waitFor();
    assert.doesNotMatch(await page.locator('pre').innerText(), /@flowact/);
  }
  assert.equal(new URL(page.url()).search, '?code=data');
  await page.getByRole('group', { name: 'Show' }).getByText('Screen').click();
  await page.frameLocator('iframe').getByRole('heading', { name: 'Factory' }).waitFor();
  assert.equal(new URL(page.url()).search, '');
  assert.deepEqual(wrong, []);
  await page.close();
});

test('a screen opens in the look it was made with, and another one stays in the address', { skip }, async () => {
  const { page } = await open('/screens/market');
  const worn = (name) => page.frameLocator('iframe').locator(`html[data-fs-preset="${name}"]`).waitFor({ state: 'attached' });
  await worn('midnight');
  await page.getByRole('button', { name: 'Another look' }).click();
  await page.waitForURL('**/screens/market?look=*');
  const next = new URL(page.url()).searchParams.get('look');
  await page.reload();
  await worn(next.includes('.') ? 'house' : next);
  await page.close();
});

test('a look from the themes reaches the site and the next page', { skip }, async () => {
  const { page } = await open('/themes');
  await page.getByRole('button', { name: 'Retro' }).click();
  await page.locator('html[data-fs-preset="retro"][data-fs-mode="dark"]').waitFor({ state: 'attached' });
  await page.locator('.head a[href="/components"]').click();
  await page.waitForURL('**/components');
  await page.locator('html[data-fs-preset="retro"] .shots li').first().waitFor();
  await page.close();
});

test('a file opens, is saved, and opens again; a wrong one says why', { skip }, async () => {
  const { page, wrong } = await open('/open');
  const pick = (file) => page.locator('input[type=file]').setInputFiles(file);
  const says = (text) => page.getByRole('status').filter({ hasText: text }).waitFor();
  for (const [example, drawn, save, again] of [['A Project file', '20 tasks', 'Project XML', 'plan.xml'], ['A calendar file', '13 events', 'Calendar file', 'events.ics'], ['An Excel file', '13 rows', 'Excel', 'table.xlsx']]) {
    await page.getByRole('button', { name: example }).click();
    await says(drawn);
    const saved = page.waitForEvent('download');
    await page.getByRole('button', { name: `Save as ${save}` }).click();
    await pick({ name: again, mimeType: '', buffer: readFileSync(await (await saved).path()) });
    await page.getByRole('region', { name: `${again}, opened` }).waitFor();
    await says(drawn);
  }
  await pick({ name: 'wrong.xml', mimeType: '', buffer: Buffer.from('<nope/>') });
  await page.getByText('wrong.xml did not open').waitFor();
  await page.getByRole('region', { name: 'table.xlsx, opened' }).waitFor();
  assert.deepEqual(wrong, []);
  await page.close();
});

test('a hundred thousand rows are made, sorted and scrolled to the last', { skip }, async () => {
  const { page, wrong } = await open('/scale');
  const ready = () => page.getByText('100,000 rows are in the grid.').waitFor();
  await page.getByRole('button', { name: '100,000 rows', exact: true }).click();
  await ready();
  await page.getByText('Largest first', { exact: true }).click();
  await page.locator('.scale-took', { hasText: 'Largest first' }).waitFor();
  await ready();
  const sums = (await page.locator('.opener-view [role="gridcell"]:last-child').allInnerTexts()).map((text) => Number(text.replace(/[^\d.]/g, '')));
  assert.ok(sums.length > 10);
  assert.deepEqual(sums, [...sums].sort((a, b) => b - a));
  await page.getByText('As made', { exact: true }).click();
  await page.locator('.scale-took', { hasText: 'As made' }).waitFor();
  await ready();
  await page.getByRole('button', { name: 'Scroll to the end' }).click();
  await page.getByText('A-100000', { exact: true }).waitFor();
  assert.deepEqual(wrong, []);
  await page.close();
});

test('the maker: a choice, its address opened by another person, and a code that does not read', { skip }, async () => {
  const { page } = await open('/create');
  const primary = (at) => at.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fs-primary').trim());
  const before = await primary(page);
  await page.getByRole('button', { name: 'Shuffle' }).click();
  await page.waitForURL('**/create?preset=*');
  const made = await primary(page);
  assert.notEqual(made, before);
  // The look as a file for a design tool, in the mode that was asked for.
  await page.getByRole('tab', { name: 'Design tokens' }).click();
  const files = [];
  for (const mode of ['light', 'dark']) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: `Download ${mode}` }).click()]);
    assert.match(file.suggestedFilename(), new RegExp(`\\.${mode}\\.tokens\\.json$`));
    files.push(JSON.parse(readFileSync(await file.path(), 'utf8')));
  }
  assert.equal(files[0].fs.primary.$value.hex, made, 'the light one is the look on the page');
  assert.notEqual(files[1].fs.bg.$value.hex, files[0].fs.bg.$value.hex);
  const other = await open(page.url().slice(address.length));
  await other.page.waitForFunction((value) => getComputedStyle(document.documentElement).getPropertyValue('--fs-primary').trim() === value, made);
  assert.deepEqual(other.wrong, []);
  await page.close();
  await other.page.close();
  const broken = await open('/create?preset=nonsense');
  await broken.page.getByText('That preset code does not read').first().waitFor();
  assert.deepEqual(broken.wrong, []);
  await broken.page.close();
});

test('the header stays with the reader: always on a desk, on the way up on a phone', { skip }, async () => {
  const desk = await open('/');
  await desk.page.getByRole('link', { name: 'myflowaction, home' }).waitFor();
  // Firefox goes one screen for one turn of the wheel, however far that turn is.
  await desk.page.mouse.wheel(0, 1500);
  await desk.page.waitForFunction(() => scrollY > 500);
  await desk.page.getByRole('banner').getByRole('link', { name: 'Charts' }).click();
  await desk.page.waitForURL('**/charts');
  assert.deepEqual(desk.wrong, []);
  await desk.page.close();
  const { page, wrong } = await open('/', { viewport: { width: 390, height: 844 } });
  const edge = (shown) => page.waitForFunction((want) => (document.querySelector('.head').getBoundingClientRect().bottom > 1) === want, shown);
  await edge(true);
  // The header listens once React runs. A slow machine can scroll before that, and the next move counts.
  await page.mouse.wheel(0, 1500);
  await page.waitForFunction(() => scrollY > 500);
  await page.waitForLoadState('networkidle');
  await page.mouse.wheel(0, 300);
  await edge(false);
  await page.mouse.wheel(0, -200);
  await edge(true);
  assert.deepEqual(wrong, []);
  await page.close();
});

test('code is colored, and every color can be read in every preset, light and dark', { skip }, async () => {
  const { page, wrong } = await open('/components/Combobox');
  await page.locator('.code-keyword').first().waitFor();
  const low = [];
  for (const preset of ['house', ...PRESET_NAMES]) {
    for (const mode of ['light', 'dark']) {
      await page.evaluate((look) => sessionStorage.setItem('flowact-look', JSON.stringify(look)), { preset, display: { mode } });
      await page.reload();
      await page.waitForFunction(([name, want]) => document.documentElement.dataset.fsPreset === name && (document.documentElement.dataset.fsMode === want || name === 'print'), [preset, mode]) // print is light alone;
      low.push(...await page.evaluate((name) => {
        const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const light = (color) => {
          paint.clearRect(0, 0, 1, 1);
          paint.fillStyle = color;
          paint.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const block = document.querySelector('.fs-codeblock');
        const ground = light(getComputedStyle(block).backgroundColor);
        return ['keyword', 'string', 'function', 'constant', 'comment'].flatMap((kind) => {
          const piece = document.createElement('span');
          piece.className = `code-${kind}`;
          block.append(piece);
          const ink = light(getComputedStyle(piece).color);
          piece.remove();
          const ratio = (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
          return ratio < 4.5 ? [`${name} ${kind} ${ratio.toFixed(2)}`] : [];
        });
      }, `${preset} ${mode}`));
    }
  }
  assert.deepEqual(low, []);
  assert.deepEqual(wrong, []);
  await page.close();
});
