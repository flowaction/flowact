// The example screens (ui-screens-<framework>.html): the basic UI kit and the schedule components working as one app.
// FLOWACT_SHOTS=<folder> also saves a picture of every screen.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { browserSkip, launch, relaunching } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';
import { axe, settle } from './ui-basics-page.mjs';

const skip = browserSkip();
const shots = process.env.FLOWACT_SHOTS;
let server, browser;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  browser = await relaunching(launch);
});
after(async () => {
  // Chrome's updater can hold the pipes of a closed browser for minutes. Run with --test-force-exit to end there.
  await Promise.race([browser?.close(), new Promise((done) => setTimeout(done, 5000))]);
  server?.close();
});

/**
 * A double click and Ctrl/Cmd+Enter on `item` open one and the same record, beside the views or over them, and closing
 * it puts focus back on the item.
 */
async function opensOne(page, item, why) {
  const panel = page.getByRole('complementary', { name: 'Open record' }).or(page.getByRole('dialog'));
  const titles = [];
  for (const how of ['double click', 'Ctrl/Cmd+Enter']) {
    if (how === 'double click') await item.dblclick();
    else await page.keyboard.press('ControlOrMeta+Enter');
    await panel.waitFor();
    assert.equal(await panel.count(), 1, `${why}, ${how}: the view opens nothing of its own`);
    titles.push(await panel.getByRole('heading').first().textContent());
    await panel.getByRole('button', { name: 'Close' }).click();
    await panel.waitFor({ state: 'hidden' });
    await page.waitForFunction((el) => el.contains(document.activeElement), await item.elementHandle(), { timeout: 3000 }).catch(() => assert.fail(`${why}, ${how}: focus does not return`));
  }
  assert.ok(titles[0], `${why}: a record has a title`);
  assert.equal(titles[0], titles[1], `${why}: the keyboard opens the same record`);
}

/** Each starts on its own screen. A step that waits for text or a control fails when it never comes. */
const SCREENS = {
  async login(page) {
    const button = page.getByRole('button', { name: 'Sign in' });
    await button.click();
    assert.equal(await page.getByLabel('Email').getAttribute('aria-invalid'), 'true', 'an empty email is refused');
    await page.getByLabel('Email').fill('ada@example.com');
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong');
    await button.click();
    await page.getByText('The email or the password is wrong.').waitFor();
    await page.getByRole('textbox', { name: 'Password' }).fill('letmein');
    await button.click();
    await page.getByRole('heading', { name: 'Lakeside house' }).waitFor();
  },
  async settings(page) {
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByText('Profile saved').first().waitFor();
    await page.getByRole('tab', { name: 'Notifications' }).click();
    const comments = page.getByRole('switch', { name: 'Someone comments' });
    await comments.click();
    assert.equal(await comments.isChecked(), true);
    await page.getByRole('tab', { name: 'Workspace' }).click();
    await page.getByRole('button', { name: 'Delete workspace' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' });
  },
  async plans(page) {
    const read = () => page.evaluate(() => ['end', 'late', 'clash', 'open'].map((id) => document.getElementById(`plans-${id}`).textContent));
    const view = (name) => page.getByRole('group', { name: 'View' }).getByText(name, { exact: true }).click();
    const planned = await read();
    const shown = page.locator('.plans-view:not([hidden])');
    await opensOne(page, shown.locator('.fs-gantt-bar:visible').nth(2), 'a bar');
    await opensOne(page, shown.locator('[role=gridcell][aria-colindex="3"]:visible').nth(1), 'a row of the Gantt');
    await view('Board');
    await opensOne(page, shown.locator('.fs-kb-card:visible').first(), 'a card');
    await view('Table');
    await opensOne(page, shown.locator('[role=gridcell][aria-colindex="3"]:visible').nth(1), 'a row');
    await view('Calendar');
    await opensOne(page, shown.locator('.fs-sched-ev:visible').first(), 'an event');
    await opensOne(page, page.locator('.work-views .fs-tl-item:visible').first(), 'an item of the load');
    await page.setViewportSize({ width: 900, height: 860 });
    await opensOne(page, shown.locator('.fs-sched-ev:visible').first(), 'an event, with the record over the views');
    await page.setViewportSize({ width: 1280, height: 860 });
    await view('Gantt');
    // One filter reaches every tab, and the load still counts every project.
    await page.getByRole('combobox', { name: 'Project' }).click();
    await page.getByRole('option', { name: 'North depot' }).click();
    for (const [name, other] of [['Gantt', 'Measure the hall'], ['Board', 'Pour the new floor'], ['Table', 'Measure the hall'], ['Calendar', 'Pour the new floor']]) {
      await view(name);
      const tab = page.locator('.plans-view:not([hidden])');
      await tab.getByText('Drainage').first().waitFor();
      await tab.getByText(other).filter({ visible: true }).first().waitFor({ state: 'detached' });
    }
    assert.ok(await page.locator('.work-views').getByText('Pour the new floor').count(), 'the load keeps the other projects');
    // An edit in the open record moves the tasks after it in the other views, and one undo takes it all back.
    await view('Table');
    await page.locator('.plans-view:not([hidden])').getByRole('button', { name: 'Groundwork' }).click();
    const days = page.getByLabel('Working days');
    const was = await days.inputValue();
    await days.fill('20');
    await days.press('Enter');
    await page.waitForFunction((end) => document.getElementById('plans-end').textContent !== end, planned[0]);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await page.waitForFunction((end) => document.getElementById('plans-end').textContent === end, planned[0]);
    assert.deepEqual(await read(), planned);
    assert.equal(await days.inputValue(), was);
    // A double click on a bar of the load opens its task, as one in the views does.
    await page.locator('.work-views .fs-tl-item').first().dblclick();
    await page.waitForFunction(() => document.querySelector('[aria-label="Open record"] :is(h2, h3)')?.textContent !== 'Groundwork');
    // A card moved to another team by keyboard or in the record changes the count of tasks without one.
    await page.getByRole('combobox', { name: 'Go to' }).or(page.getByRole('button', { name: 'Go to' })).first().click();
    await page.keyboard.type('forklift');
    await page.keyboard.press('Enter');
    const side = page.getByRole('complementary', { name: 'Open record' });
    await side.getByRole('heading', { name: 'Forklift bays' }).waitFor();
    await side.getByRole('combobox', { name: 'Team' }).click();
    await page.getByRole('option', { name: 'Survey' }).click();
    await page.waitForFunction((open) => Number(document.getElementById('plans-open').textContent) === open - 1, Number(planned[3]));
    // Without room beside the views the same record is in a sheet over them.
    await page.setViewportSize({ width: 900, height: 860 });
    await page.getByRole('dialog', { name: 'Forklift bays' }).getByLabel('Working days').waitFor();
  },
  async dispatch(page) {
    const read = () => page.evaluate(() => ['waiting', 'free', 'late'].map((id) => document.getElementById(`dispatch-${id}`).textContent));
    const waiting = (n) => page.waitForFunction((want) => document.getElementById('dispatch-waiting').textContent === String(want), n);
    const planned = await read();
    const first = page.locator('[data-undated]:visible').first();
    await opensOne(page, first, 'a waiting visit');
    await opensOne(page, page.locator('.fs-tl-item:visible').first(), 'a visit');
    await opensOne(page, page.getByRole('gridcell').filter({ visible: true }).nth(1), 'a row');
    const name = await first.textContent();
    /** Drags the first waiting visit onto a technician's lane, `at` of the way along the day. */
    const drop = async (who, at) => {
      const from = await first.boundingBox();
      const lane = await page.locator('.fs-tl-row', { hasText: who }).first().locator('.fs-tl-lane').boundingBox();
      await page.mouse.move(from.x + 20, from.y + 10);
      await page.mouse.down();
      await page.mouse.move(from.x + 100, from.y + 20, { steps: 3 });
      await page.mouse.move(lane.x + lane.width * at, lane.y + 14, { steps: 6 });
      const refused = await page.locator('.fs-tl-ghost').getAttribute('data-refused');
      await page.mouse.up();
      return refused !== null;
    };
    assert.equal(await drop('Tomas Berg', 0.3), true, 'a booked hour is refused, and marked so');
    assert.deepEqual(await read(), planned);
    // The one-hour visit takes one hour of the free time, whatever length a drop has by itself.
    assert.equal(await drop('Tomas Berg', 0.85), false);
    await waiting(planned[0] - 1);
    assert.equal(Math.round((planned[1].replace('h', '') - (await read())[1].replace('h', '')) * 10) / 10, 1);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await waiting(planned[0]);
    assert.deepEqual([await read(), await first.textContent()], [planned, name], 'one undo takes back the time and the technician');
    // A visit taken off its day from the open record goes back to the list.
    await page.getByRole('searchbox', { name: 'Search visits' }).fill('nothing like it');
    await page.getByText('No visit matches').waitFor();
    await page.getByRole('button', { name: 'Clear the filters' }).click();
    await page.locator('.fs-tl-item').first().dblclick();
    await page.getByRole('complementary', { name: 'Open record' }).getByRole('button', { name: 'Take off the schedule' }).click();
    await waiting(Number(planned[0]) + 1);
  },
  async roster(page) {
    const read = () => page.evaluate(() => ['open', 'short', 'tight', 'hours'].map((id) => parseInt(document.getElementById(`roster-${id}`).textContent, 10)));
    const planned = await read();
    /** Drags the open kitchen shift of Thursday into a person's row, `days` on. */
    const give = async (who, days) => {
      const shift = await page.locator('.fs-sched-lane[data-row="0"] .fs-sched-ev', { hasText: 'Late, Kitchen' }).boundingBox();
      const name = await page.locator('.fs-sched').getByRole('rowheader', { name: who }).boundingBox();
      const [x, y] = [shift.x + 40, shift.y + shift.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 8, y + 8, { steps: 2 });
      await page.mouse.move(x + days * shift.width, name.y + 12, { steps: 8 });
      await page.mouse.up();
    };
    const hours = () => page.locator('.roster-under [role=row]:visible', { hasText: 'Tomas Berg' }).innerText();
    await give('Tomas Berg', 1);
    assert.deepEqual(await read(), planned, 'an agreed day off refuses a shift');
    await page.evaluate(() => [...document.querySelectorAll('.roster-under *')].filter((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY)).forEach((e) => e.scrollTo(0, 99_999)));
    const before = await hours();
    await give('Tomas Berg', 0);
    await page.waitForFunction((n) => Number(document.getElementById('roster-open').textContent) === n - 1, planned[0]);
    const after = await read();
    assert.deepEqual([after[1], after[3]], [planned[1] - 1, planned[3] + 8], 'one person fewer is missing and eight hours more are planned');
    assert.notEqual(await hours(), before, 'the hours table follows');
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await page.waitForFunction((n) => Number(document.getElementById('roster-open').textContent) === n, planned[0]);
    assert.deepEqual(await read(), planned);
    // The people needed on a day change what is missing.
    await page.getByRole('group', { name: 'Role' }).getByText('Desk', { exact: true }).click();
    await page.getByRole('button', { name: 'People needed' }).click();
    const monday = page.getByLabel('Mon 1', { exact: true });
    await monday.fill('9');
    await monday.press('Enter');
    await page.waitForFunction((n) => Number(document.getElementById('roster-short').textContent) > n, planned[1]);
    await page.keyboard.press('Escape');
    // Publishing says what is still open, and a later change shows.
    await page.getByRole('button', { name: 'Publish' }).click();
    await page.getByRole('alertdialog').getByText(`${planned[0]} shifts have nobody`).waitFor();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Publish anyway' }).click();
    await page.getByText('Published', { exact: true }).waitFor();
    await give('Tomas Berg', 0);
    await page.getByText('Changed since it was published').waitFor();
  },
  async factory(page) {
    const count = (id) => page.evaluate((id) => parseInt(document.getElementById(`factory-${id}`).textContent, 10), id);
    const twice = await count('clash');
    assert.ok(twice > 1);
    await opensOne(page, page.locator('.fs-tl-item:visible').first(), 'a step');
    // The warning names a free machine, and one press moves the step there.
    const share = () => page.locator('.factory-node progress').evaluateAll((all) => all.map((one) => one.value).join());
    const before = await share();
    assert.ok(before);
    await page.locator('#factory-alert').getByRole('button', { name: /^Move to/ }).click();
    await page.waitForFunction((n) => parseInt(document.getElementById('factory-clash').textContent, 10) < n, twice);
    assert.notEqual(await share(), before, 'the diagram follows');
    await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
    await page.waitForFunction((n) => parseInt(document.getElementById('factory-clash').textContent, 10) === n, twice);
    assert.equal(await share(), before);
    // A step opened from the warning can go to machines of its own kind only.
    await page.locator('#factory-alert').getByRole('button', { name: 'Show' }).click();
    const panel = page.getByRole('complementary', { name: 'Open record' });
    await panel.getByRole('combobox').first().click();
    assert.deepEqual((await page.getByRole('option').allInnerTexts()).map((one) => one.trim()), ['Weld cell 1', 'Weld cell 2', 'Weld robot']);
    await page.keyboard.press('Escape');
    // Only the late orders and their steps.
    const rows = () => page.getByRole('treegrid', { name: 'Orders and their steps' }).getAttribute('aria-rowcount').then(Number);
    const all = await rows();
    await page.getByRole('switch', { name: 'Late orders only' }).click();
    await page.waitForFunction((n) => Number(document.querySelector('[role=treegrid]').getAttribute('aria-rowcount')) < n, all);
  },
  async analysis(page) {
    const read = (id) => page.evaluate((id) => parseInt(document.getElementById(`analysis-${id}`).textContent, 10), id);
    await page.locator('#by-cause svg[role=img]').waitFor();
    const total = await read('rows');
    // A press on a part of a chart narrows the table, and the same press takes it back.
    const box = await page.locator('#by-day svg [role=img], #by-day svg').first().boundingBox();
    const press = () => page.mouse.click(box.x + box.width * 0.6, box.y + box.height - 45);
    await page.mouse.move(box.x + box.width * 0.6 - 3, box.y + box.height - 45);
    await press();
    await page.locator('#analysis-pick').waitFor();
    assert.ok((await read('rows')) < total && (await read('rows')) > 0);
    await press();
    await page.locator('#analysis-pick').waitFor({ state: 'detached' });
    assert.equal(await read('rows'), total);
    // The keyboard's cursor picks the point it is on, and a slice and a cell answer a press as a bar does.
    for (const id of ['by-day', 'by-cause', 'by-hour']) {
      await page.locator(`#${id} svg[role=img]`).focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await page.locator('#analysis-pick').waitFor();
      await page.keyboard.press('Enter');
      await page.locator('#analysis-pick').waitFor({ state: 'detached' });
    }
    // The middle of a slice's box can lie outside the slice, so the first point that hits it is taken.
    const [x, y] = await page.locator('#by-cause svg[role=img] path').first().evaluate((slice) => {
      const { left, top, width, height } = slice.getBoundingClientRect();
      for (let i = 1; i < 400; i++) {
        const at = [left + (width * (i % 20)) / 20, top + (height * Math.floor(i / 20)) / 20];
        if (document.elementFromPoint(...at) === slice) return at;
      }
    });
    await page.mouse.click(x, y);
    await page.locator('#analysis-pick').waitFor();
    await page.locator('#analysis-pick').getByRole('button').click();
    // Nothing found, and the way back.
    await page.getByRole('searchbox', { name: 'Search deliveries' }).fill('zzz');
    await page.getByRole('button', { name: 'Clear the filters' }).click();
    await page.waitForFunction((n) => parseInt(document.getElementById('analysis-rows').textContent, 10) === n, total);
    await page.getByText('Last week', { exact: true }).click();
    await page.waitForFunction((n) => parseInt(document.getElementById('analysis-count').textContent, 10) < n, total);
  },
  async staffing(page) {
    const read = (id) => page.evaluate((id) => parseInt(document.getElementById(`staffing-${id}`).textContent, 10), id);
    const everyone = await read('people');
    const lanes = () => page.locator('.fs-tl [role=rowheader]').count();
    await page.locator('.fs-graph-node[data-id=web]').click();
    await page.waitForFunction((n) => parseInt(document.getElementById('staffing-people').textContent, 10) < n, everyone);
    const web = await read('people');
    assert.equal(await lanes(), web + 1, 'the timeline has the people of the unit, and the row for nobody');
    // Another team for one of them: gone from this one, and counted in the other.
    const team = page.getByRole('grid', { name: 'People' }).getByRole('gridcell', { name: 'Web', exact: true }).first();
    await team.dblclick();
    await page.getByRole('grid', { name: 'People' }).locator('select').selectOption('Mobile');
    await page.keyboard.press('Enter');
    await page.waitForFunction((n) => parseInt(document.getElementById('staffing-people').textContent, 10) === n - 1, web);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await page.waitForFunction((n) => parseInt(document.getElementById('staffing-people').textContent, 10) === n, web);
    // Up by the path, down again by the keyboard.
    await page.getByRole('navigation', { name: 'Units above' }).getByRole('button', { name: 'Lakeside' }).click();
    await page.waitForFunction((n) => parseInt(document.getElementById('staffing-people').textContent, 10) === n, everyone);
    for (const key of ['Space', 'ControlOrMeta+Enter']) {
      await page.locator('.fs-graph-node[data-id=web]').focus();
      await page.keyboard.press(key);
      await page.waitForFunction((n) => parseInt(document.getElementById('staffing-people').textContent, 10) === n, web);
      assert.deepEqual(await page.locator('.fs-graph-node[data-selected]').evaluateAll((all) => all.map((one) => one.dataset.id)), ['web'], `${key}: the unit shown is the one picked`);
      await page.getByRole('navigation', { name: 'Units above' }).getByRole('button', { name: 'Lakeside' }).click();
      await page.waitForFunction((n) => parseInt(document.getElementById('staffing-people').textContent, 10) === n, everyone);
    }
  },
  async project(page) {
    const end = page.locator('#project-end');
    const first = await end.textContent();
    // A name and a length are edited in place, and a longer task moves the end of the plan.
    const edit = async (row, column, text) => {
      await page.locator('.fs-gantt [role=row]', { hasText: row }).locator('[role=gridcell]').nth(column).dblclick();
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
    };
    await edit('Frame', 1, '10');
    await page.waitForFunction((was) => document.querySelector('#project-end').textContent !== was, first);
    const planned = await end.textContent();
    await edit('Groundwork', 0, 'Foundations');
    await page.locator('.fs-gantt [role=gridcell]', { hasText: 'Foundations' }).waitFor();
    await page.getByRole('button', { name: 'Add task' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Handover');
    await dialog.getByRole('combobox', { name: 'Starts after' }).click();
    await page.getByRole('option', { name: 'Roof' }).click();
    await dialog.getByRole('button', { name: 'Add', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction((was) => document.querySelector('#project-end').textContent !== was, planned);
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.waitForFunction((was) => document.querySelector('#project-end').textContent === was, planned);
  },
  async people(page) {
    await page.getByText('1 without a person').waitFor();
    await page.getByText('Ada Lovelace').first().waitFor();
    await page.getByRole('combobox', { name: 'Team' }).click();
    await page.getByRole('option', { name: 'Build' }).click();
    await page.getByText('Omar Khayyam').first().waitFor();
    assert.equal(await page.locator('.screen-fill').getByText('Grace Hopper').count(), 0, 'the other team is out of the rows');
  },
  async booking(page) {
    const times = page.getByRole('group', { name: 'Free times' });
    assert.deepEqual(await times.getByRole('button').allTextContents(), ['09:00', '12:00', '13:00', '15:00', '16:00']);
    await times.getByRole('button', { name: '12:00' }).click();
    await page.getByLabel('What for').fill('Site visit');
    await page.getByRole('button', { name: 'Book', exact: true }).click();
    await page.getByText('Room booked').first().waitFor();
    assert.deepEqual(await times.getByRole('button').allTextContents(), ['09:00', '13:00', '15:00', '16:00']);
    await page.locator('.screen-fill').getByText('Site visit').first().waitFor();
  },
};

const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular'].filter((fw) => existsSync(new URL(`../ui-screens-${fw}.html`, import.meta.url)));

for (const fw of FRAMEWORKS) describe(`example screens, ${fw}`, { skip }, () => {
  const written = fw === 'react' ? Object.keys(SCREENS) : readdirSync(new URL(`../src/screens-${fw}/`, import.meta.url)).map((file) => file.split('.')[0]);
  for (const [name, scenario] of Object.entries(SCREENS).filter(([name]) => written.includes(name)))
    test(name, async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, locale: 'en-US', timezoneId: 'UTC' });
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', (error) => /^ResizeObserver loop/.test(error.message) || errors.push(error.message));
      const go = () => page.goto(`http://127.0.0.1:${server.address().port}/ui-screens-${fw}.html?screen=${name}`);
      try {
        await go();
        await page.getByRole('heading', { level: 1 }).waitFor();
        await settle(page);
        if (shots) await page.screenshot({ path: `${shots}/${fw}-${name}.png` });
        await axe(page, name);
        await scenario(page);
        await page.setViewportSize({ width: 390, height: 800 });
        await go();
        await page.getByRole('heading', { level: 1 }).waitFor();
        await settle(page);
        if (shots) await page.screenshot({ path: `${shots}/${fw}-${name}-narrow.png` });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'a phone does not scroll sideways');
        const squeezed = await page.locator('.fs-alert-title').evaluateAll((all) => all.filter((one) => one.clientWidth < 200).length);
        assert.equal(squeezed, 0, 'the buttons of an alert go under its text on a phone');
        assert.deepEqual(errors, []);
      } catch (error) {
        if (shots) await page.screenshot({ path: `${shots}/${fw}-${name}-failed.png` }).catch(() => {});
        throw error;
      } finally {
        await page.close();
      }
    });
  test('controls have their colors in the first frame, and icon lines grow with the icon', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    try {
      await page.addInitScript(() => {
        globalThis.faded = [];
        addEventListener('transitionrun', (event) => event.propertyName === 'background-color' && faded.push(event.target.className), true);
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/ui-screens-${fw}.html?screen=project`);
      await page.getByRole('heading', { level: 1 }).waitFor();
      await settle(page);
      assert.deepEqual(await page.evaluate(() => faded), []);
      assert.deepEqual(await page.locator('.fs-icon').evaluateAll((all) => [...new Set(all.map((one) => getComputedStyle(one.firstElementChild ?? one).vectorEffect))]), ['none']);
    } finally {
      await page.close();
    }
  });
});
