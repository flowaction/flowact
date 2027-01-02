// Scenarios of ui-select-<framework>.html: what Select and Combobox do beyond the basics of ui-basics-scenarios.mjs.
import assert from 'node:assert/strict';
import { button, eventually, focused, pause, reported, reports } from '../ui-kit-overlays-page.mjs';

const box = (page, name) => page.getByRole('combobox', { name, exact: true });
/** The smallest part of the page that holds the control with its own buttons. */
const around = (page, name) => page.locator('.ui-cell').filter({ has: box(page, name) });
const list = (page) => page.getByRole('listbox').filter({ visible: true });
const option = (page, name) => list(page).getByRole('option', { name });
const options = (page) => list(page).getByRole('option').filter({ visible: true }).evaluateAll((all) => all.map((one) => one.textContent.trim()));
const isClosed = (page) => eventually(() => list(page).count(), 0, 'the list is still open');
const text = (page, name) => box(page, name).textContent().then((words) => words.trim());
const value = (page, name) => box(page, name).inputValue();
const open = async (page, name) => {
  await box(page, name).click();
  await list(page).waitFor();
};
const search = async (page, name, words) => {
  await box(page, name).click();
  await page.keyboard.type(words);
};
const chips = (at) => at.getByRole('group').evaluateAll((all) => all.map((one) => one.textContent.trim()));
const data = (page) => page.evaluate(() => String(new URLSearchParams(new FormData(document.getElementById('form')))));

export const SCENARIOS = {
  async 'select: clear gives null, the placeholder and the focus back'(page) {
    await open(page, 'Status');
    await option(page, 'In progress').click();
    await reports(page, ['Status=doing']);
    assert.equal(await text(page, 'Status'), 'In progress');
    await button(around(page, 'Status'), 'Clear').click();
    await reports(page, ['Status=-']);
    await eventually(() => text(page, 'Status'), 'Choose status');
    assert.equal(await focused(page), 'Status');
    assert.equal(await button(around(page, 'Status'), 'Clear').count(), 0, 'nothing is left to clear');
  },

  async 'select: groups have names and a disabled option is not taken'(page) {
    await open(page, 'Status');
    await list(page).getByRole('group', { name: 'Open' }).waitFor();
    await list(page).getByRole('group', { name: 'Closed' }).waitFor();
    await option(page, 'Blocked').click({ force: true });
    await pause(page, 100);
    assert.deepEqual(await reported(page), []);
    assert.equal(await option(page, 'Blocked').getAttribute('aria-disabled'), 'true');
  },

  async 'select: several values are named, counted, and Tab leaves them as they are'(page) {
    assert.equal(await text(page, 'Labels'), 'To do, In progress, and 1 more');
    await open(page, 'Labels');
    await option(page, 'In progress').click();
    await reports(page, ['Labels=todo+done']);
    assert.ok(await list(page).isVisible(), 'the list closed after the first choice');
    await page.keyboard.press('Tab');
    await isClosed(page);
    assert.deepEqual(await reported(page), []);
    await button(around(page, 'Labels'), 'Clear').click();
    await reports(page, ['Labels=']);
  },

  async 'select: a value the app refuses does not stay'(page) {
    await box(page, 'Frozen').focus();
    await page.keyboard.press('ArrowDown');
    await list(page).waitFor();
    await option(page, 'Done').click();
    await reports(page, ['Frozen=done']);
    await eventually(() => text(page, 'Frozen'), 'To do');
  },

  async 'select: read only keeps focus and takes no key or click'(page) {
    await box(page, 'Read only').click();
    // Safari does not focus a button that was clicked.
    await box(page, 'Read only').focus();
    for (const key of ['ArrowDown', 'Enter', 't']) await page.keyboard.press(key);
    await pause(page, 150);
    assert.equal(await list(page).count(), 0);
    assert.equal(await focused(page), 'Read only');
    assert.equal(await text(page, 'Read only'), 'Done');
    assert.equal(await box(page, 'Read only').getAttribute('aria-readonly'), 'true');
    assert.ok(await box(page, 'Disabled').isDisabled());
    assert.equal(await box(page, 'Invalid').getAttribute('aria-invalid'), 'true');
  },

  async 'select: a value that is not in the list still shows'(page) {
    assert.equal(await text(page, 'Unlisted'), 'archived');
    assert.equal(await text(page, 'Unlisted named'), 'Old: archived');
    assert.equal(await value(page, 'Unlisted search'), 'Left: gone');
  },

  async 'select: a long list opens at the chosen option'(page) {
    await open(page, 'Long');
    await eventually(
      () =>
        list(page).evaluate((el) => {
          const [box, one] = [el.getBoundingClientRect(), el.querySelector('[aria-selected=true]').getBoundingClientRect()];
          return one.top >= box.top - 1 && one.bottom <= box.bottom + 1 && box.bottom <= innerHeight;
        }),
      true,
    );
  },

  async 'form: sends what is chosen, and nothing for an empty control'(page) {
    assert.equal(await data(page), 'country=kr&labels=todo&labels=done&people=ines&outside=done');
    await button(page.locator('#form'), 'Remove Ines Moreau').click();
    await eventually(() => data(page), 'country=kr&labels=todo&labels=done&outside=done');
    await page.keyboard.press('Escape');
    await box(page, 'Form country').fill('');
    await page.keyboard.press('Tab');
    await pause(page, 100);
    assert.doesNotMatch(await data(page), /country=(&|$)/, 'an empty search box sent an empty text');
  },

  async 'form: an empty required select stops the form and gets the focus'(page) {
    await button(page, 'Send').click();
    await eventually(() => focused(page), 'Form status');
    assert.deepEqual(await reported(page), []);
    await page.keyboard.press('Escape');
    await page.locator('label[for=form-status]').click();
    // Safari opens the list from its label, with the focus on the first option.
    await eventually(async () => (await focused(page)) === 'Form status' || (await list(page).count()) === 1, true, 'the label does not reach it');
    if (!(await list(page).count())) await box(page, 'Form status').click();
    await option(page, 'Done').click();
    await isClosed(page);
    await button(page, 'Send').click();
    await reports(page, ['submit status=done&country=kr&labels=todo&labels=done&people=ines&outside=done']);
  },

  async 'form: a reset puts the first values back'(page) {
    await open(page, 'Form status');
    await option(page, 'Done').click();
    await isClosed(page);
    await search(page, 'Form country', '');
    await box(page, 'Form country').fill('jap');
    await option(page, 'Japan').waitFor();
    await page.keyboard.press('Enter');
    await eventually(() => value(page, 'Form country'), 'Japan');
    await button(page.locator('#form'), 'Remove Ines Moreau').click();
    await page.keyboard.press('Escape');
    await button(page, 'Reset').click();
    await eventually(() => text(page, 'Form status'), 'Select');
    await eventually(() => value(page, 'Form country'), 'South Korea');
    await eventually(() => data(page), 'country=kr&labels=todo&labels=done&people=ines&outside=done');
  },

  async 'combobox: typing narrows the list, marks the match and Enter takes it'(page) {
    await open(page, 'Country');
    assert.equal((await options(page)).length, 6);
    await page.keyboard.type('ja');
    await eventually(() => options(page).then((all) => all.length), 1);
    assert.equal(await list(page).getByRole('group').filter({ visible: true }).count(), 1, 'an empty group still shows');
    assert.equal((await list(page).locator('mark').textContent()).trim(), 'Ja');
    await page.keyboard.press('Enter');
    await reports(page, ['Country=jp']);
    await eventually(() => value(page, 'Country'), 'Japan');
    await isClosed(page);
    assert.equal(await focused(page), 'Country');
  },

  async 'combobox: opened again by key or by press, the list is on the chosen option'(page) {
    const inSight = () =>
      option(page, 'Item 150').evaluate((el) => {
        const at = el.getBoundingClientRect();
        const list = el.closest('.fs-pop').getBoundingClientRect();
        return el.getAttribute('aria-selected') === 'true' && el.classList.contains('is-active') && at.top >= list.top && at.bottom <= list.bottom;
      });
    await search(page, 'Long search', 'Item 150');
    await page.keyboard.press('Enter');
    await isClosed(page);
    for (const by of [() => page.keyboard.press('ArrowDown'), () => page.keyboard.press('ArrowUp'), () => box(page, 'Long search').click()]) {
      await by();
      await list(page).waitFor();
      await eventually(inSight, true, 'the chosen option is out of sight');
      await page.keyboard.press('Escape');
      await isClosed(page);
    }
    // The next key goes on from there, and typing starts at the first match.
    await page.keyboard.press('ArrowDown');
    await eventually(inSight, true);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await eventually(() => value(page, 'Long search'), 'Item 151');
    await box(page, 'Long search').fill('Item 7');
    await eventually(() => option(page, /^Item 7$/).evaluate((el) => el.classList.contains('is-active')), true, 'the first match is not marked');
  },

  async 'combobox: no match says so, Escape puts the chosen label back'(page) {
    await box(page, 'Own country').fill('zzz');
    await page.getByRole('status').filter({ hasText: 'No results' }).first().waitFor();
    await page.keyboard.press('Escape');
    await isClosed(page);
    await eventually(() => value(page, 'Own country'), 'Japan');
    assert.deepEqual(await reported(page), []);
  },

  async 'combobox: clear gives null, empties the text and keeps the focus'(page) {
    await button(around(page, 'Own country'), 'Clear').click();
    await reports(page, ['Own country=-']);
    await eventually(() => value(page, 'Own country'), '');
    assert.equal(await focused(page), 'Own country');
  },

  async 'combobox: a value the app refuses goes back to the old label'(page) {
    await open(page, 'Frozen search');
    await option(page, 'Kofi Mensah').click();
    await reports(page, ['Frozen search=kofi']);
    await eventually(() => value(page, 'Frozen search'), 'Ines Moreau');
  },

  async 'combobox: read only shows its value and opens nothing'(page) {
    await box(page, 'Read only search').click();
    await page.keyboard.type('i');
    await page.keyboard.press('ArrowDown');
    await pause(page, 150);
    assert.equal(await list(page).count(), 0);
    assert.equal(await value(page, 'Read only search'), 'Kofi Mensah');
    assert.deepEqual(await reported(page), []);
  },

  async 'combobox: the Enter that ends a composed word chooses nothing'(page, { browserName }) {
    await search(page, 'Country', 'fr');
    await option(page, 'France').waitFor();
    // A composed word ends with an Enter that Chrome marks as composing and Safari with key code 229 alone.
    await box(page, 'Country').evaluate((el) => {
      for (const [keyCode, isComposing] of [[13, true], [229, false]]) el.dispatchEvent(Object.defineProperty(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing }), 'keyCode', { get: () => keyCode }));
    });
    await pause(page, 100);
    assert.deepEqual(await reported(page), []);
    assert.equal(await value(page, 'Country'), 'fr');
    if (browserName !== 'chromium') return;
    await box(page, 'Country').fill('');
    const input = await page.context().newCDPSession(page);
    await input.send('Input.imeSetComposition', { text: '한구', selectionStart: 2, selectionEnd: 2 });
    await input.send('Input.insertText', { text: '한국' });
    await eventually(() => value(page, 'Country'), '한국', 'the composed text was changed');
    await eventually(() => options(page).then((all) => all.map((one) => one.includes('South Korea'))), [true], 'the search word of the option');
  },

  async 'combobox: chips are added, limited and removed by keyboard'(page) {
    const at = around(page, 'People');
    assert.deepEqual(await chips(at), ['Ines Moreau', 'Kofi Mensah']);
    await search(page, 'People', 'wr');
    await option(page, 'Wren Takahashi').waitFor();
    await page.keyboard.press('Enter');
    await reports(page, ['People=ines+kofi+wren']);
    await eventually(() => value(page, 'People'), '');
    assert.equal(await option(page, 'Hollis Grant').getAttribute('aria-disabled'), 'true', 'a fourth can be chosen');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Backspace');
    await reports(page, ['People=ines+kofi']);
    await page.keyboard.press('ArrowLeft');
    await eventually(() => focused(page).then((name) => name.includes('Kofi Mensah')), true, 'the left key does not reach the chips');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Delete');
    await reports(page, ['People=kofi']);
    assert.notEqual(await focused(page), 'body', 'removing a chip lost the focus');
    await button(at, 'Remove Kofi Mensah').click();
    await reports(page, ['People=']);
    assert.notEqual(await focused(page), 'body');
  },

  async 'combobox: free text becomes the value by Enter and by leaving'(page) {
    await search(page, 'Job title', 'Chef');
    await page.keyboard.press('Enter');
    await reports(page, ['Job title=Chef']);
    await box(page, 'Job title').fill('Cook');
    await page.keyboard.press('Tab');
    await reports(page, ['Job title=Cook']);
    assert.equal(await value(page, 'Job title'), 'Cook');
    await search(page, 'Free tags', 'x1');
    await page.keyboard.press('Enter');
    await reports(page, ['Free tags=x1']);
    await page.keyboard.type('eng');
    await option(page, 'Engineer').waitFor();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await reports(page, ['Free tags=x1+Engineer']);
    assert.deepEqual(await chips(around(page, 'Free tags')), ['x1', 'Engineer']);
  },

  async 'combobox: the app can choose how text is matched'(page) {
    await search(page, 'Starts with', 'k');
    await eventually(() => options(page), ['Kofi Mensah']);
    await page.keyboard.press('Escape');
    await isClosed(page);
    await search(page, 'Own filter', 'i');
    await eventually(() => options(page), ['Wren Takahashi']);
  },

  async 'combobox: a kept search takes several of its matches'(page) {
    await search(page, 'Kept search', 'o');
    await eventually(() => options(page).then((all) => all.length), 4);
    await page.keyboard.press('Enter');
    await reports(page, ['Kept search=wren+hollis']);
    assert.equal(await value(page, 'Kept search'), 'o');
  },

  async 'combobox: a server search says loading, keeps the last answer and names an error'(page) {
    const status = (words) => page.getByRole('status').filter({ hasText: words, visible: true }).first();
    // Watched from before the click: the answer comes after 250 ms, and a slow machine is not back from the click by then.
    await Promise.all([status('Loading').waitFor(), box(page, 'City').click()]);
    await eventually(() => options(page).then((all) => all.length), 6);
    await page.keyboard.type('p', { delay: 0 });
    await page.keyboard.type('a', { delay: 0 });
    await eventually(() => options(page), ['Paris']);
    await page.keyboard.press('Enter');
    await reports(page, ['search=', 'search=p', 'search=pa', 'City=paris', 'search=']);
    await pause(page, 350);
    assert.equal(await value(page, 'City'), 'Paris', 'the next answer took the label');
    await box(page, 'City').fill('fail');
    await status('Could not load options').waitFor();
    await page.keyboard.press('Escape');
    await eventually(() => value(page, 'City'), 'Paris');
  },

  async 'combobox: a new option is created once, a refused one says so'(page) {
    await search(page, 'Tags', 'Urgent');
    await option(page, 'Create "Urgent"').waitFor();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await eventually(() => page.getByRole('toolbar', { name: 'Tags' }).getByRole('group').count(), 1);
    assert.equal(await value(page, 'Tags'), '');
    await page.keyboard.type('Much too long name');
    await option(page, 'Create "Much too long name"').waitFor();
    await page.keyboard.press('Enter');
    await option(page, 'Could not create "Much too long name". Try again').waitFor();
    assert.equal(await value(page, 'Tags'), 'Much too long name', 'the typed text is gone');
    assert.deepEqual(await chips(page.getByRole('toolbar', { name: 'Tags' })), ['Urgent']);
  },

  async 'combobox: other texts leave no English behind'(page) {
    const at = around(page, 'French search');
    assert.deepEqual(await at.getByRole('button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label'))), ['Retirer Ines Moreau', 'Vider', 'Ouvrir']);
    await search(page, 'French search', 'zzz');
    await page.getByRole('status').filter({ hasText: 'Aucun résultat' }).waitFor();
  },

  async 'combobox: in a dialog the list scrolls and Escape closes it first'(page) {
    await button(page, 'Open dialog').click();
    const dialog = page.getByRole('dialog', { name: 'Assign' });
    await open(page, 'Dialog search');
    await list(page).hover();
    await page.mouse.wheel(0, 400);
    await eventually(() => option(page, /^Item 1$/).evaluate((el) => el.getBoundingClientRect().bottom < el.closest('[role=listbox]').parentElement.getBoundingClientRect().top + 8), true, 'the wheel does not scroll the list');
    await page.keyboard.press('Escape');
    await isClosed(page);
    assert.ok(await dialog.isVisible(), 'one Escape closed both');
    await box(page, 'Dialog search').fill('Item 77');
    await option(page, 'Item 77').click();
    await reports(page, ['Dialog search=item-77']);
    assert.ok(await dialog.isVisible(), 'choosing closed the dialog');
    await page.keyboard.press('Escape');
    await eventually(() => dialog.count(), 0);
    await eventually(() => focused(page), 'Open dialog');
  },

  async 'select and combobox: work after the browser translated the page'(page) {
    // A translation puts every text into <font> elements of its own.
    await page.evaluate(() => {
      const walk = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT);
      const all = [];
      while (walk.nextNode()) if (walk.currentNode.data.trim()) all.push(walk.currentNode);
      for (const node of all) {
        const font = document.createElement('font');
        node.replaceWith(font);
        font.textContent = node.data;
      }
    });
    await open(page, 'Own status');
    await option(page, 'Done').click();
    await reports(page, ['Own status=done']);
    await button(around(page, 'People'), 'Remove Ines Moreau').click();
    await reports(page, ['People=kofi']);
  },
};
