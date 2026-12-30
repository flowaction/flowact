// Scenarios of ui-fields-<framework>.html.
import assert from 'node:assert/strict';
import { settle } from '../ui-basics-page.mjs';
import { announced, becomes, described, focused, reported, translate } from '../ui-kit-page.mjs';

const fields = (page) => page.locator('#fields');
const signUp = (page) => page.getByRole('form', { name: 'Sign up' });
const plain = (page) => page.getByRole('form', { name: 'Plain' });
const field = (scope, name) => scope.getByLabel(name, { exact: true }).first();
const press = (scope, name) => scope.getByRole('button', { name, exact: true }).click();
/** The error a field shows, as the control tells it to a screen reader. '' while it is fine. */
const wrong = async (control) => ((await control.getAttribute('aria-invalid')) === 'true' ? (await described(control)).join(' | ') : '');
/** What a field gets when the window loses focus: it is told it was left, and stays the active element. */
const leaveWindow = (control) => control.evaluate((el) => el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
const height = (control) => control.evaluate((el) => el.offsetHeight);
const saved = async (page) => (await page.evaluate(() => window.log)).filter((one) => one.startsWith('saved='));

async function fillSignUp(page, { email = 'a@b.co', city = 'Oslo' } = {}) {
  const form = signUp(page);
  await field(form, 'Email').fill(email);
  await field(form, 'Password').fill('abcdefgh1');
  await field(form, 'City').fill(city);
}

export const SCENARIOS = {
  async 'field: the label names the control, and description and count describe it'(page) {
    const bio = page.getByRole('textbox', { name: 'Bio', exact: true });
    assert.deepEqual(await described(bio), ['Shown on your page.', '19 / 80']);
    assert.equal(await bio.getAttribute('name'), 'bio');
    await fields(page).getByText('Bio', { exact: true }).click();
    assert.equal(await focused(bio), true, 'a press on the label focuses the control');
    assert.equal(await page.getByRole('combobox', { name: 'Place' }).count(), 1, 'a native select');
    assert.equal(await page.getByRole('combobox', { name: 'Status' }).count(), 1, 'a select of the kit');
  },

  async 'field: every id a control points at is on the page, and none is used twice'(page) {
    const lost = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
      const missing = [...document.querySelectorAll('[aria-describedby],[aria-labelledby],label[for]')].flatMap((el) => [el.getAttribute('aria-describedby'), el.getAttribute('aria-labelledby'), el.getAttribute('for')].flatMap((list) => (list ? list.split(' ') : [])).filter((id) => id && !document.getElementById(id)));
      return { missing, twice: ids.filter((id, i) => ids.indexOf(id) !== i) };
    });
    assert.deepEqual(lost, { missing: [], twice: [] });
  },

  async 'field: its error marks the control wrong and describes it, one or several'(page) {
    const status = page.getByRole('combobox', { name: 'Status' });
    assert.equal(await wrong(status), 'Choose a status.');
    assert.equal(await wrong(field(fields(page), 'New password')), 'Use at least 8 characters. Add a number.');
    assert.equal(await page.getByLabel('Invalid', { exact: true }).getAttribute('aria-invalid'), 'true');
    assert.equal(await wrong(field(fields(page), 'Bio')), '');
  },

  async 'field: required reaches the control, and the mark is not part of the name'(page) {
    const place = page.getByRole('combobox', { name: 'Place', exact: true });
    assert.equal(await place.evaluate((el) => el.required), true);
    assert.equal(await page.getByRole('combobox', { name: 'Status', exact: true }).getAttribute('aria-required'), 'true');
    assert.equal(await page.getByRole('textbox', { name: 'Label alone', exact: true }).evaluate((el) => el.required), true, 'a Label outside a Field');
  },

  async 'field: the count follows the text'(page) {
    const bio = field(fields(page), 'Bio');
    await bio.fill('ab');
    await becomes(() => described(bio), ['Shown on your page.', '2 / 80']);
    await bio.fill('');
    await becomes(() => described(bio), ['Shown on your page.', '0 / 80']);
  },

  async 'field: disabled reaches the control, also through a field set'(page) {
    for (const name of ['Off field', 'Street']) {
      assert.equal(await field(fields(page), name).isDisabled(), true, name);
      // Playwright waits for the control behind a label to be enabled; a person does not.
      await fields(page).getByText(name, { exact: true }).click({ force: true });
      assert.equal(await focused(field(fields(page), name)), false, name);
    }
    assert.equal(await page.getByRole('group', { name: 'Billing address' }).count(), 1);
  },

  async 'field: a switch takes the name and description of the field'(page) {
    const control = page.getByRole('switch', { name: 'Alerts', exact: true });
    assert.deepEqual(await described(control), ['By email.']);
    await fields(page).getByText('Alerts', { exact: true }).click();
    await becomes(() => control.getAttribute('aria-checked'), 'true', 'a press on the label turns it on');
  },

  async 'field: a switch or a checkbox with a label of its own keeps it'(page) {
    for (const [role, name, own, outer] of [
      ['switch', 'Every day', 'At two', 'Runs at night.'],
      ['checkbox', 'I accept', 'All of them', 'Ask us first.'],
    ]) {
      const control = page.getByRole(role, { name, exact: true });
      assert.equal(await control.count(), 1, `${role} is not named ${name}`);
      assert.deepEqual((await described(control)).sort(), [own, outer].sort());
      await fields(page).getByText(name, { exact: true }).click();
      await becomes(() => control.getAttribute('aria-checked'), 'true', `a press on ${name}`);
      await control.click();
      await becomes(() => control.getAttribute('aria-checked'), 'false', `a press on the ${role}`);
    }
  },

  async 'field: names a radio group and a checkbox group, whose items keep their names'(page) {
    const radios = page.getByRole('radiogroup', { name: 'Progress', exact: true });
    assert.equal(await radios.getByRole('radio', { name: 'Done', exact: true }).count(), 1);
    const boxes = page.getByRole('group', { name: 'Include', exact: true });
    assert.deepEqual(await described(boxes), ['At least one.']);
    await boxes.getByText('Done', { exact: true }).click();
    assert.deepEqual(await boxes.getByRole('checkbox').evaluateAll((all) => all.map((el) => el.getAttribute('aria-checked'))), ['false', 'true']);
  },

  async 'form: a refused submit shows every error, focuses the first wrong field and sends nothing'(page) {
    const form = signUp(page);
    await press(form, 'Sign up');
    await becomes(() => focused(field(form, 'Email')), true);
    assert.deepEqual([await wrong(field(form, 'Email')), await wrong(field(form, 'Password')), await wrong(field(form, 'City'))], ['Enter your work email.', 'Use at least 8 characters. Add a number.', 'Name a city.']);
    assert.deepEqual(await reported(page), []);
    await field(form, 'Email').fill('a@b.co');
    await becomes(() => wrong(field(form, 'Email')), '', 'the error goes once the value is right');
    await press(form, 'Sign up');
    await becomes(() => focused(field(form, 'Password')), true, 'the next wrong field');
  },

  async 'form: a field is checked when it is left, and the error is announced'(page) {
    const form = signUp(page);
    await field(form, 'Email').focus();
    assert.equal(await wrong(field(form, 'Email')), '');
    await field(form, 'City').focus();
    await becomes(() => wrong(field(form, 'Email')), 'Enter your work email.');
    assert.equal(await wrong(field(form, 'City')), '', 'a field nobody left stays quiet');
    await becomes(async () => (await announced(page)).includes('Enter your work email.'), true, 'the error was not announced');
  },

  async 'form: Reset works although leaving a field would push it away'(page) {
    const form = signUp(page);
    await field(form, 'City').focus();
    await form.getByRole('button', { name: 'Reset' }).hover();
    await page.mouse.down();
    await settle(page);
    assert.equal(await wrong(field(form, 'City')), '', 'an error between press and release moves the button');
    await page.mouse.up();
    await settle(page);
  },

  async 'form: busy while it is sent, refuses a second submit, then reports once'(page) {
    const form = signUp(page);
    await fillSignUp(page);
    await press(form, 'Sign up');
    await becomes(() => form.getAttribute('aria-busy'), 'true');
    await becomes(() => form.getByRole('button', { name: 'Sign up' }).getAttribute('aria-busy'), 'true');
    await field(form, 'City').press('Enter');
    await becomes(() => form.getAttribute('aria-busy'), null);
    assert.deepEqual(await reported(page), ['save={"email":"a@b.co","password":"abcdefgh1","address":{"city":"Oslo"}}', 'saved=a@b.co']);
  },

  async 'form: an error the server returns goes to its field, takes focus and leaves on edit'(page) {
    const form = signUp(page);
    await fillSignUp(page, { email: 'taken@example.com' });
    await press(form, 'Sign up');
    await becomes(() => wrong(field(form, 'Email')), 'This email is already in use.');
    await becomes(() => focused(field(form, 'Email')), true);
    await field(form, 'Email').fill('a@b.co');
    await becomes(() => wrong(field(form, 'Email')), '');
  },

  async 'form: an error no field has is an alert above them, and takes focus'(page) {
    const form = signUp(page);
    await fillSignUp(page, { city: 'nowhere' });
    await field(form, 'City').press('Enter');
    await becomes(() => form.getByRole('alert').allInnerTexts(), ['The server does not serve this city.']);
    await becomes(() => focused(form.getByRole('alert')), true);
    await field(form, 'City').fill('Oslo');
    await becomes(() => form.getByRole('alert').count(), 0);
  },

  async 'form: errors the app hands in later show and take focus'(page) {
    await press(page, 'Send errors');
    const email = field(signUp(page), 'Email');
    await becomes(() => wrong(email), 'Blocked by the server.');
    await becomes(() => focused(email), true);
  },

  async 'form: a check that takes its time does not lose the submit'(page) {
    const form = page.getByRole('form', { name: 'Late' });
    // The press on the button leaves the field, and leaving it checks the form once more.
    await field(form, 'Team name').fill('ada');
    await press(form, 'Send late');
    await becomes(() => reported(page), ['late=ada']);
    await becomes(() => form.getAttribute('aria-busy'), null);
    assert.equal(await form.getByRole('button', { name: 'Not allowed' }).getAttribute('aria-disabled'), 'true', 'the form turned on a button the app had turned off');
    assert.equal(await form.getByRole('button', { name: 'Send late' }).getAttribute('aria-disabled'), null);
  },

  async 'form: a wrong field nobody can see does not keep the focus from the next'(page) {
    const form = page.getByRole('form', { name: 'Late' });
    await field(form, 'Team name').fill('bad');
    await press(form, 'Send late');
    await becomes(() => focused(field(form, 'Team name')), true);
    assert.equal(await wrong(field(form, 'Team name')), 'This name is taken.');
  },

  async 'form: another window in front does not count as leaving a field'(page) {
    const email = field(signUp(page), 'Email');
    await email.focus();
    await leaveWindow(email);
    await settle(page);
    assert.equal(await wrong(email), '');
    await field(signUp(page), 'City').focus();
    await becomes(() => wrong(email), 'Enter your work email.', 'leaving it for another field does');
  },

  async 'form: a reset the app stops takes nothing away'(page) {
    const form = signUp(page);
    await form.evaluate((el) => el.addEventListener('reset', (event) => event.preventDefault(), { once: true }));
    await field(form, 'City').fill('Oslo');
    await press(form, 'Sign up');
    await becomes(() => wrong(field(form, 'Email')), 'Enter your work email.');
    await press(form, 'Reset');
    await settle(page);
    assert.deepEqual([await field(form, 'City').inputValue(), await wrong(field(form, 'Email'))], ['Oslo', 'Enter your work email.']);
    await press(form, 'Reset');
    await becomes(async () => [await field(form, 'City').inputValue(), await wrong(field(form, 'Email'))], ['', ''], 'the next one goes through');
  },

  async 'form: reset empties the fields and takes the errors away'(page) {
    const form = signUp(page);
    await field(form, 'City').fill('Oslo');
    await press(form, 'Sign up');
    await becomes(() => wrong(field(form, 'Email')), 'Enter your work email.');
    await press(form, 'Reset');
    await becomes(async () => [await field(form, 'City').inputValue(), await wrong(field(form, 'Email')), await wrong(field(form, 'Password'))], ['', '', '']);
  },

  async 'form: without a schema the checks of the browser speak in the words of the kit'(page) {
    const form = plain(page);
    await press(form, 'Save');
    await becomes(() => focused(field(form, 'Nickname')), true);
    assert.deepEqual([await wrong(field(form, 'Nickname')), await wrong(field(form, 'Where'))], ['This field is required.', 'This field is required.']);
    assert.equal(await form.getByRole('alert').innerText(), 'Code: This field is required.', 'a control outside every field');
    await field(form, 'Nickname').pressSequentially('ab');
    await becomes(() => wrong(field(form, 'Nickname')), 'Use at least 3 characters.');
    await field(form, 'Nickname').pressSequentially('c');
    await becomes(() => wrong(field(form, 'Nickname')), '');
  },

  async 'form: hands over what every control holds, and reset goes back to the start'(page) {
    const form = plain(page);
    await field(form, 'Nickname').fill('abc');
    await field(form, 'Where').selectOption('oslo');
    await field(form, 'Code').fill('9');
    await form.getByRole('combobox', { name: 'State' }).click();
    await page.locator('[role=option]', { hasText: 'Done' }).click();
    await press(form, 'Save');
    await becomes(() => reported(page), ['plain={"nick":"abc","where":"oslo","state":"done","code":"9"}']);
    await press(form, 'Start over');
    await becomes(async () => [await field(form, 'Nickname').inputValue(), await field(form, 'Code').inputValue(), await field(form, 'Where').evaluate((el) => el.selectedOptions[0]?.text), await wrong(field(form, 'Where'))], ['', '', 'Choose', '']);
  },

  async 'form: still works after the browser translated the page'(page) {
    const form = signUp(page);
    assert.ok((await translate(page)) > 20);
    await press(form, 'Sign up');
    await becomes(() => wrong(field(form, 'City')), 'Name a city.');
    await fillSignUp(page);
    await becomes(() => wrong(field(form, 'City')), '');
    await field(form, 'City').press('Enter');
    await becomes(() => form.getAttribute('aria-busy'), 'true');
    await becomes(() => saved(page), ['saved=a@b.co']);
  },

  async 'input clear: a press empties the input, reports it once and gives focus back'(page) {
    const search = page.getByLabel('Search people');
    const clear = page.locator('#groups').getByRole('button', { name: 'Clear' });
    await clear.click();
    await becomes(() => search.inputValue(), '');
    assert.equal(await focused(search), true);
    assert.deepEqual(await reported(page), ['search=']);
    await becomes(() => clear.count(), 0, 'it leaves an empty input');
    await search.fill('x');
    await becomes(() => clear.count(), 1);
  },

  async 'input clear: Escape empties the input, but not while a word is composed'(page) {
    const search = page.getByLabel('Search people');
    await search.focus();
    await search.evaluate((el) => {
      el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, keyCode: 229, bubbles: true, cancelable: true }));
      el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    });
    await settle(page);
    assert.equal(await search.inputValue(), 'Hollis', 'Escape belongs to the input method');
    await page.keyboard.press('Escape');
    await becomes(() => search.inputValue(), '');
    assert.equal(await focused(search), true);
  },

  async 'input clear: in a dialog the first Escape clears and the second closes'(page) {
    await press(page, 'Open window');
    const dialog = page.getByRole('dialog', { name: 'Find' });
    const input = dialog.getByLabel('Find people');
    await becomes(() => focused(input), true);
    await input.fill('Ada');
    await page.keyboard.press('Escape');
    await becomes(() => input.inputValue(), '');
    await settle(page);
    assert.equal(await dialog.isVisible(), true);
    await page.keyboard.press('Escape');
    await becomes(() => dialog.count(), 0);
    if (page.context().browser().browserType().name() !== 'webkit') await becomes(() => focused(page.getByRole('button', { name: 'Open window' })), true);
  },

  async 'input group: a press on the text beside the input focuses it'(page) {
    await page.locator('#groups').getByText('$', { exact: true }).click();
    await becomes(() => focused(page.getByLabel('Price in dollars')), true);
  },

  async 'textarea: grows with its text up to the most rows, and shrinks again'(page) {
    const bio = field(fields(page), 'Bio');
    const heights = [];
    for (const text of ['a', 'a\nb\nc', 'a\nb\nc\nd\ne\nf\ng\nh']) {
      await bio.fill(text);
      await settle(page);
      heights.push(await height(bio));
    }
    const [two, three, most] = heights;
    assert.ok(two < three && three < most, `heights ${heights}`);
    assert.ok(Math.abs(most - three - (three - two)) <= 1, `four rows are the most: ${heights}`);
    await bio.fill('a');
    await becomes(() => height(bio), two);
  },

  async 'password: showing it keeps the value, the focus and the caret'(page) {
    const input = field(fields(page), 'New password');
    await input.fill('secret');
    await input.evaluate((el) => el.setSelectionRange(2, 2));
    const toggle = fields(page).getByRole('button', { name: 'Show password' });
    await toggle.click();
    await becomes(() => input.getAttribute('type'), 'text');
    assert.deepEqual([await input.inputValue(), await focused(input), await input.evaluate((el) => el.selectionStart), await toggle.getAttribute('aria-pressed')], ['secret', true, 2, 'true']);
    assert.deepEqual(await reported(page), ['visible=true']);
    assert.equal(await input.getAttribute('autocomplete'), 'new-password');
    await toggle.click();
    await becomes(() => input.getAttribute('type'), 'password');
    assert.equal(await input.inputValue(), 'secret');
  },

  async 'native select: groups, a disabled option, a placeholder and the change'(page) {
    const place = field(fields(page), 'Place');
    assert.deepEqual(await place.evaluate((el) => [...el.querySelectorAll('optgroup')].map((group) => [group.label, [...group.children].map((one) => one.text.trim())])), [['Europe', ['Lisbon', 'Oslo']], ['Asia', ['Seoul', 'Tokyo']]]);
    assert.equal(await place.evaluate((el) => [...el.options].find((one) => one.value === 'tokyo').disabled), true);
    assert.equal(await place.inputValue(), 'oslo');
    await place.selectOption('seoul');
    assert.deepEqual(await reported(page), ['place=seoul']);
    assert.equal(await place.inputValue(), 'seoul');
    assert.equal(await field(fields(page), 'Office').evaluate((el) => `${el.value}|${el.selectedOptions[0].text.trim()}`), '|Choose a place');
  },

  async 'input: the app can hold the value, a read only one keeps it'(page) {
    const title = page.getByLabel('Label alone');
    await title.fill('Next pla');
    await reported(page);
    // By a key: Firefox takes `fill` as a composition and tells of it twice in one task, before the app can draw.
    await title.press('End');
    await page.keyboard.type('n');
    assert.deepEqual(await reported(page), ['title=Next plan']);
    assert.equal(await title.inputValue(), 'Next plan');
    const fixed = page.getByLabel('Read only', { exact: true });
    await fixed.focus();
    await page.keyboard.type('x');
    assert.equal(await fixed.inputValue(), 'Read only');
  },

  async 'input and textarea: keep their own text when another of their props changes'(page) {
    const [site, comment] = [page.getByLabel('Site', { exact: true }), page.getByLabel('Comment', { exact: true })];
    await site.fill('flow');
    await comment.fill('Looks good');
    await fields(page).getByRole('button', { name: 'Show password' }).click();
    await becomes(async () => [await site.getAttribute('placeholder'), await comment.getAttribute('placeholder')], ['example or sample', 'Say more']);
    assert.deepEqual([await site.inputValue(), await comment.inputValue()], ['flow', 'Looks good']);
  },

  async 'sizes: input, native select and button of one size are equally high'(page) {
    const rows = await page.evaluate(() => [...document.querySelectorAll('#sizes .ui-row')].map((row) => [...row.querySelectorAll('input,select,button')].map((el) => Math.round((el.localName === 'select' ? el.parentElement : el).getBoundingClientRect().height))));
    for (const row of rows) assert.equal(new Set(row).size, 1, `${row}`);
    assert.equal(new Set(rows.map((row) => row[0])).size, 3, 'three sizes');
  },

  async 'narrow: every control is as wide as its field, and nothing leaves the column'(page) {
    const section = page.locator('#narrow');
    await section.evaluate((el) => (el.style.width = '300px'));
    await settle(page);
    const width = (selector) => section.locator(selector).evaluate((el) => Math.round(el.getBoundingClientRect().width));
    // The two dates may take two lines. The buttons stay beside them, in the middle of the field.
    const beside = await section.locator('.fs-time-range-field').evaluate((el) => {
      const middle = (one) => (one.getBoundingClientRect().top + one.getBoundingClientRect().bottom) / 2;
      return [...el.querySelectorAll(':scope > .fs-btn')].filter((one) => one.checkVisibility()).every((one) => Math.abs(middle(one) - middle(el)) < 2);
    });
    assert.deepEqual({ combobox: await width('.fs-combo'), month: await width('.fs-month-field'), empty: await width('.fs-empty'), beside }, { combobox: 300, month: 300, empty: 300, beside: true });
  },
};
