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
import { DOCS, NPM, REPOSITORY } from '../src/name.ts';
import { partsOf } from '../src/index-of-parts.ts';
import { SCREEN_COUNT, SCREEN_GROUPS, SCREENS } from '../src/screens.ts';
import { BLOCK_GROUPS, BLOCKS } from '../src/blocks.ts';
import { SETS } from '../src/sets.ts';

const skip = browserSkip();
const here = new URL('..', import.meta.url).pathname;
const PAGES = ['/', '/views', '/screens', '/screens/shop', '/charts', '/components', '/components/Combobox', '/blocks', '/blocks/tables', '/themes', '/open', '/scale', '/create'];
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
  page.on('pageerror', (error) => wrong.push(error.message));
  page.on('console', (message) => message.type() === 'error' && wrong.push(message.text()));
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
  assert.ok(parts.length >= 109);
  assert.deepEqual(parts.filter((part) => !part.text).map(({ name }) => name), [], 'a component without a sentence');
  assert.deepEqual(SETS.filter(({ id }) => !parts.some((part) => part.set === id)), []);
  assert.deepEqual(SCREEN_GROUPS.flatMap(({ names }) => names).sort(), Object.keys(SCREENS).sort());
  assert.ok(Object.keys(SCREENS).length > Number.parseInt(SCREEN_COUNT));
});

test('the scene of every set draws, and nothing sticks out of its place', { skip }, async () => {
  for (const width of [1440, 390]) {
    const { page, wrong } = await open('/components', { viewport: { width, height: 900 } });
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
const each = async (list, check) => {
  const rest = [...list];
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, async () => {
    while (rest.length) await check(rest.shift());
  }));
};

test('every block is one file, in one group', () => {
  const files = readdirSync(`${here}src/blocks`).filter((file) => file.endsWith('.tsx')).map((file) => file.slice(0, -4));
  assert.deepEqual(BLOCKS.map(([id]) => id).sort(), files.sort());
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
];

test('the blocks do what their buttons say', { skip }, async () => {
  const off = [];
  await each(USES, async ([group, id, use]) => {
    const { page, wrong } = await open(`/blocks/${group}`, { reducedMotion: 'reduce' });
    page.setDefaultTimeout(10_000);
    const live = page.locator(`#${id} .block-live`);
    try {
      await live.scrollIntoViewIfNeeded();
      await page.waitForFunction((name) => document.querySelector(`#${name} .block-live`).firstElementChild?.matches(':not(.wait)'), id);
      await use(live, page);
    } catch (error) {
      off.push(`${id}: ${error.message.slice(0, 300)}`);
    }
    if (wrong.length) off.push(`${id}: ${wrong.join(' ')}`);
    await page.close();
  });
  assert.deepEqual(off, []);
});

test('a block at the width of a phone, its code with its records, and the search', { skip }, async () => {
  const { page, wrong } = await open('/blocks/schedule');
  const block = page.locator('#task-detail');
  await block.getByRole('button', { name: 'Phone' }).click();
  assert.ok((await block.locator('.block-live').boundingBox()).width < 391);
  await block.getByRole('button', { name: 'Code' }).click();
  await block.getByText("from 'flowact/gantt'").first().waitFor();
  assert.equal(await block.locator('.take').count(), 2);
  await page.goto(`${address}/blocks`);
  await page.getByRole('searchbox', { name: 'Find a block' }).fill('undo');
  await page.getByRole('link', { name: 'Delete with care' }).click();
  await page.waitForURL('**/blocks/states#delete-confirm');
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
  await page.locator('html[data-fs-preset="retro"] .scene .cell').first().waitFor();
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
  await desk.page.mouse.wheel(0, 1500);
  await desk.page.waitForFunction(() => scrollY > 1000);
  await desk.page.getByRole('banner').getByRole('link', { name: 'Charts' }).click();
  await desk.page.waitForURL('**/charts');
  assert.deepEqual(desk.wrong, []);
  await desk.page.close();
  const { page, wrong } = await open('/', { viewport: { width: 390, height: 844 } });
  const edge = (shown) => page.waitForFunction((want) => (document.querySelector('.head').getBoundingClientRect().bottom > 1) === want, shown);
  await edge(true);
  // The header listens once React runs. A slow machine can scroll before that, and the next move counts.
  await page.mouse.wheel(0, 1500);
  await page.waitForFunction(() => scrollY > 1000);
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
