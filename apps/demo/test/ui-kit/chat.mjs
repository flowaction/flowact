// Scenarios of ui-chat-<framework>.html.
import assert from 'node:assert/strict';
import { composedEnter, drop, file, heard, lastTold, listen, paste, soon, told, translate } from '../ui-kit-inputs-page.mjs';
import { focusName, settle } from '../ui-basics-page.mjs';

const button = (where, name) => where.getByRole('button', { name, exact: true });
const box = (page, name) => page.getByRole('textbox', { name, exact: true });
const has = async (locator, count, what) => soon(() => locator.count(), count, what);

// ---- The conversation
const view = (page) => page.getByRole('region', { name: 'Messages', exact: true });
/** How far the view is from its end. */
const gap = (page) => view(page).evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop));
const atEnd = (page, what) => soon(async () => (await gap(page)) <= 2, true, what);
const scrollTo = async (page, top) => {
  await view(page).evaluate((el, to) => (el.scrollTop = to), top);
  await settle(page);
};
/** How far below the top of the view a message stands. */
const place = (page, text) =>
  view(page).evaluate((el, text) => {
    const row = [...el.querySelectorAll('article')].find((one) => [...one.querySelectorAll('*')].some((part) => part.childElementCount === 0 && part.textContent.trim() === text));
    return Math.round(row.getBoundingClientRect().top - el.getBoundingClientRect().top);
  }, text);
const toEnd = (page) => page.getByRole('button', { name: /^Jump to latest/, includeHidden: true });

// ---- The prompts
const message = (page) => box(page, 'Message');
/** The box of a prompt: the closest group of a text field and its buttons. */
const around = (page, label) => box(page, label).locator('xpath=ancestor::*[descendant::button][1]/..');
const say = async (page, text) => {
  await message(page).fill(text);
  await message(page).press('Enter');
};
const attached = (page) => page.locator('#prompts').getByRole('button', { name: /^Remove / }).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label').slice(7)));

// ---- The questions
const quiz = (page, name) => page.getByRole('form', { name, exact: true });
const next = (form) => form.locator('button[type=submit]');
const checked = (form) => form.locator('input:checked').evaluateAll((all) => all.map((one) => one.value));
const focusIn = (page) => page.evaluate(() => `${document.activeElement.name || document.activeElement.dataset.question}:${document.activeElement.value ?? ''}`);
const answers = async (page, name) => JSON.parse((await lastTold(page, name)) ?? 'null');

const code = (page, name) => page.getByRole('group', { name, exact: true });
/** No scenario touches the clipboard of the machine it runs on. */
const clipboard = (page, works) =>
  page.evaluate((works) => {
    window.copied = [];
    const writeText = async (text) => {
      if (!works) throw new DOMException('no', 'NotAllowedError');
      window.copied.push(text);
    };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  }, works);
const copied = (page) => page.evaluate(() => window.copied);
const copyRow = (page) => page.locator('#code .ui-row');

const sentFile = (page) => (name) => page.getByRole('group', { name: 'Sent files', exact: true }).locator('> *').filter({ hasText: name });

export const SCENARIOS = {
  async 'conversation: opens at the end and follows new messages there'(page) {
    await atEnd(page, 'it did not open at the end');
    await button(page, 'Receive one').click();
    await page.getByText('News 101', { exact: true }).waitFor();
    await atEnd(page, 'it did not follow');
    assert.doesNotMatch(await toEnd(page).textContent(), /new/, 'a message in view counted as unread');
  },

  async 'conversation: older messages above do not move what is being read'(page) {
    await scrollTo(page, 200);
    const before = await place(page, 'Message 3');
    for (const oldest of ['Message -3', 'Message -9']) {
      await button(page, 'Load older').click();
      await page.getByText(oldest, { exact: true }).waitFor({ state: 'attached' });
      await soon(async () => Math.abs((await place(page, 'Message 3')) - before) <= 1, true, `moved from ${before}`);
    }
  },

  async 'conversation: new messages do not move the reader, are counted, and the button goes to them'(page) {
    await scrollTo(page, 200);
    const before = await place(page, 'Message 3');
    await button(page, 'Receive one').click();
    await soon(() => toEnd(page).textContent(), 'Jump to latest (1 new)');
    await button(page, 'Receive one').click();
    await soon(() => toEnd(page).textContent(), 'Jump to latest (2 new)');
    assert.ok(Math.abs((await place(page, 'Message 3')) - before) <= 1, 'the reader was moved');
    await toEnd(page).click();
    await atEnd(page, 'the button did not go to the end');
    await soon(() => toEnd(page).textContent(), 'Jump to latest', 'the count stayed');
    await button(page, 'Receive one').click();
    await page.getByText('News 103', { exact: true }).waitFor();
    await atEnd(page, 'it does not follow again');
  },

  async 'conversation: reaching the start is told once each time'(page) {
    await scrollTo(page, 300);
    assert.deepEqual(await told(page, 'start'), []);
    await scrollTo(page, 20);
    await soon(async () => (await told(page, 'start')).length, 1);
    await scrollTo(page, 0);
    await scrollTo(page, 30);
    assert.equal((await told(page, 'start')).length, 1, 'told again while still there');
    await scrollTo(page, 300);
    await scrollTo(page, 0);
    await soon(async () => (await told(page, 'start')).length, 2);
  },

  async 'conversation: a question goes near the top and its answer grows under it'(page) {
    await say(page, 'Where is it?');
    const near = async () => {
      const top = await place(page, 'Where is it?');
      return top >= 0 && top <= 100;
    };
    await soon(near, true, 'the question is not near the top');
    await page.getByText(/^The report is ready\. It covers the last/).waitFor();
    assert.ok(await near(), 'the answer pushed the question away');
  },

  async 'conversation: a reader who scrolls up during an answer stays there'(page) {
    await say(page, 'Where is it?');
    await page.getByText(/^The report is/).waitFor();
    await soon(async () => (await place(page, 'Where is it?')) <= 100, true);
    await settle(page);
    await view(page).hover();
    await page.mouse.wheel(0, -600);
    await soon(async () => (await place(page, 'Where is it?')) > 300, true, 'the wheel did not scroll');
    await page.waitForTimeout(400); // the end of a smooth scroll
    const before = await place(page, 'Where is it?');
    await page.getByText(/^The report is ready\. It covers the last four weeks and lists/).waitFor({ state: 'attached' });
    assert.ok(Math.abs((await place(page, 'Where is it?')) - before) <= 1, 'the answer pulled the reader back');
  },

  async 'conversation: a streamed answer is read out once, when it is done'(page) {
    await listen(page);
    await say(page, 'Where is it?');
    await page.getByText(/^The report is ready\. It covers/).waitFor();
    assert.deepEqual((await heard(page)).filter((one) => /report/.test(one)), [], 'read out word by word');
    await button(page, 'Stop').first().click();
    await soon(async () => (await heard(page)).filter((one) => /The report is ready\. It covers/.test(one)).length, 1);
    await page.waitForTimeout(400); // longer than the kit waits before it reads out
    const all = await heard(page);
    assert.equal(all.filter((one) => /The report/.test(one)).length, 1, all.join(' / '));
    assert.ok(all.every((one) => !/Copy/.test(one)), 'the buttons were read out too');
  },

  async 'conversation: one that does not fill its box asks for older messages, once'(page) {
    await soon(() => told(page, 'short'), ['']);
    await button(page, 'Say more').click();
    await page.getByText('Word 2', { exact: true }).first().waitFor();
    await page.waitForTimeout(200);
    assert.deepEqual(await told(page, 'short'), [''], 'asked again though nothing older came');
  },

  async 'conversation: a message added to a group is counted and read out'(page) {
    const short = page.getByRole('region', { name: 'Short talk', exact: true });
    await listen(page);
    for (let n = 2; n <= 8; n++) {
      await button(page, 'Say more').click();
      await page.getByText(`Word ${n}`, { exact: true }).first().waitFor();
    }
    await soon(async () => (await heard(page)).some((one) => /Word 8/.test(one)), true, 'not read out');
    await soon(() => short.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop <= 2), true, 'it did not follow the group');
    await short.evaluate((el) => (el.scrollTop = 0));
    await settle(page);
    await button(page, 'Say more').click();
    await soon(() => page.getByRole('button', { name: /^To the end/, includeHidden: true }).textContent(), 'To the end (1 new)');
  },

  async 'conversation: an answer that is written again is read out again'(page) {
    await listen(page);
    await button(page, 'Say it better').click();
    await soon(async () => (await heard(page)).filter((one) => /A better word/.test(one)).length, 1);
  },

  // ---- PromptInput
  async 'prompt: a message waits for the server, and a failed one is kept'(page, { errors }) {
    // Asked in the page: WebKit does not pass such a failure on to the test, and Firefox does even when it is handled.
    await page.evaluate(() => addEventListener('unhandledrejection', (event) => (event.preventDefault(), (window.unheard = event.reason.message))));
    const slow = box(page, 'Slow');
    const send = button(around(page, 'Slow'), 'Send');
    await drop(slow, [file('plan.txt', 'text/plain')]);
    await slow.fill('hello');
    await slow.press('Enter');
    await soon(() => told(page, 'slow'), ['hello|plan.txt']);
    await soon(() => send.getAttribute('aria-disabled'), 'true');
    await slow.press('Enter');
    await settle(page);
    assert.deepEqual(await told(page, 'slow'), ['hello|plan.txt'], 'sent twice');
    await button(page, 'It failed').click();
    await soon(() => send.getAttribute('aria-disabled'), null);
    // An app that forgets the failure hears of it.
    await soon(() => page.evaluate(() => window.unheard), 'No network');
    assert.deepEqual(errors.splice(0).filter((one) => one !== 'No network'), []);
    assert.equal(await slow.inputValue(), 'hello', 'the text of a failed message is gone');
    await has(button(page, 'Remove plan.txt'), 1, 'its file is gone');
    await send.click();
    await soon(async () => (await told(page, 'slow')).length, 2);
    await slow.press('End');
    await page.keyboard.type(' again');
    await button(page, 'It went').click();
    await soon(() => slow.inputValue(), ' again', 'what was typed meanwhile');
    await has(button(page, 'Remove plan.txt'), 0, 'the file stayed after sending');
    await soon(() => send.getAttribute('aria-disabled'), null);
  },

  async 'prompt: a file still on its way holds the message back'(page) {
    const files = box(page, 'With files');
    const send = button(around(page, 'With files'), 'Send');
    assert.equal(await send.getAttribute('aria-disabled'), 'true');
    await files.fill('here');
    await files.press('Enter');
    await settle(page);
    assert.deepEqual(await told(page, 'files'), [], 'sent with half a file');
    await button(page.locator('#prompts'), 'Remove orders.csv').click();
    await soon(() => send.getAttribute('aria-disabled'), null);
    await files.press('Enter');
    await soon(() => told(page, 'files'), ['1']);
  },

  async 'prompt: Enter sends and empties, Shift+Enter breaks the line, focus stays'(page) {
    await message(page).click();
    await page.keyboard.type('one');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('two');
    assert.deepEqual(await told(page, 'send'), []);
    await page.keyboard.press('Enter');
    await soon(() => told(page, 'send'), ['one\ntwo|']);
    await soon(() => message(page).inputValue(), '');
    assert.match(await focusName(page), /:Message$/);
  },

  async 'prompt: the Enter that ends a composition does not send'(page, { browserName }) {
    await message(page).click();
    await page.keyboard.type('ka');
    await composedEnter(message(page));
    await settle(page);
    assert.deepEqual(await told(page, 'send'), []);
    if (browserName === 'chromium') {
      await message(page).fill('');
      const input = await page.context().newCDPSession(page);
      await input.send('Input.imeSetComposition', { text: '한', selectionStart: 1, selectionEnd: 1 });
      await input.send('Input.dispatchKeyEvent', { type: 'keyDown', windowsVirtualKeyCode: 229, key: 'Enter' });
      await input.send('Input.insertText', { text: '한' });
      assert.deepEqual(await told(page, 'send'), []);
      assert.equal(await message(page).inputValue(), '한');
    }
    await page.keyboard.press('Enter');
    await soon(async () => (await told(page, 'send')).length, 1, 'the next Enter did not send');
  },

  async 'prompt: nothing to send stays unsent'(page) {
    const send = button(page.locator('#talk'), 'Send');
    assert.equal(await send.getAttribute('aria-disabled'), 'true');
    await message(page).fill('   ');
    await message(page).press('Enter');
    await send.click({ force: true });
    await settle(page);
    assert.deepEqual(await told(page, 'send'), []);
    await message(page).fill('hi');
    await soon(() => send.getAttribute('aria-disabled'), null);
  },

  async 'prompt: send becomes stop, and typing goes on meanwhile'(page) {
    await say(page, 'first');
    const stop = button(page.locator('#talk'), 'Stop');
    await stop.waitFor();
    await message(page).fill('second');
    await message(page).press('Enter');
    await settle(page);
    assert.deepEqual(await told(page, 'send'), ['first|'], 'sent while busy');
    assert.equal(await message(page).inputValue(), 'second');
    await stop.click();
    await button(page.locator('#talk'), 'Send').waitFor();
    assert.equal((await told(page, 'stop')).length, 1);
    assert.equal(await message(page).inputValue(), 'second');
  },

  async 'prompt: the second press of a double click does not stop the answer'(page) {
    await message(page).click();
    await page.keyboard.type('hello');
    await button(page.locator('#talk'), 'Send').dblclick();
    await button(page.locator('#talk'), 'Stop').waitFor();
    assert.deepEqual(await told(page, 'send'), ['hello|']);
    assert.deepEqual(await told(page, 'stop'), []);
    assert.match(await focusName(page), /:Message$/, 'the press took the focus');
  },

  async 'prompt: with mod+enter a plain Enter breaks the line, and a controlled text empties too'(page) {
    const note = box(page, 'Note');
    await button(page, 'Use a draft').click();
    await soon(() => note.inputValue(), 'A draft');
    await note.press('End');
    await note.press('Enter');
    assert.equal(await note.inputValue(), 'A draft\n');
    assert.deepEqual([...(await told(page, 'note')), ...(await told(page, 'form'))], []);
    await button(page, 'Save').click();
    await soon(() => told(page, 'form'), ['A draft\n'], 'the form around it did not get the text');
    await note.press('ControlOrMeta+Enter');
    await soon(() => told(page, 'note'), ['A draft\n']);
    await soon(() => note.inputValue(), '');
    assert.equal((await told(page, 'form')).length, 1, 'the form around it was sent');
    await button(around(page, 'Note'), 'Envoyer').waitFor();
  },

  async 'prompt: picked files are listed, refused with a reason, removed and sent'(page) {
    const input = page.locator('#prompts input[type=file]').first();
    assert.deepEqual(await attached(page), ['orders.csv', 'map.svg']);
    await input.setInputFiles([file('tool.exe', 'application/x-msdownload'), file('big.csv', 'text/csv', 6000)]);
    await soon(() => told(page, 'reject'), ['file-type,file-too-large']);
    await input.setInputFiles([file('c.csv', 'text/csv'), file('d.csv', 'text/csv')]);
    await soon(() => lastTold(page, 'reject'), 'too-many-files');
    await soon(() => attached(page), ['orders.csv', 'map.svg', 'c.csv']);
    await button(page.locator('#prompts'), 'Remove orders.csv').click();
    await soon(() => attached(page), ['map.svg', 'c.csv']);
    await button(around(page, 'With files'), 'Send').click();
    await soon(() => told(page, 'files'), ['2'], 'files alone were not sent');
    await soon(() => attached(page), []);
  },

  async 'prompt: files come by drop and by paste, a pasted text stays a text'(page) {
    await listen(page);
    await drop(message(page), [file('dropped.txt', 'text/plain')]);
    await button(page, 'Remove dropped.txt').waitFor();
    await soon(async () => (await heard(page)).at(-1), 'Added dropped.txt.');
    assert.equal(await paste(message(page), { files: [file('pasted.png', 'image/png')] }), true);
    await button(page, 'Remove pasted.png').waitFor();
    await soon(async () => (await heard(page)).at(-1), 'Added pasted.png.');
    assert.equal(await paste(message(page), { text: 'words' }), false, 'the text did not reach the field');
    await message(page).press('Enter');
    await soon(() => told(page, 'send'), ['|dropped.txt+pasted.png']);
    await has(button(page, 'Remove dropped.txt'), 0, 'the files stayed after sending');
  },

  async 'prompt: a disabled one takes no text, no file and no press'(page) {
    const prompt = around(page, 'Disabled');
    assert.ok(await box(page, 'Disabled').isDisabled());
    assert.ok(await button(prompt, 'Attach files').isDisabled());
    assert.ok(await button(prompt, 'Send').isDisabled());
    await drop(box(page, 'Disabled'), [file('late.txt', 'text/plain')]);
    await settle(page);
    assert.equal(await button(page, 'Remove late.txt').count(), 0);
  },

  // ---- Questionnaire
  async 'questions: a missing answer is said and focused, and answering clears it'(page) {
    const form = quiz(page, 'Shipping');
    await next(form).click();
    await form.getByText('Answer this question.').waitFor();
    await soon(() => focusIn(page), 'speed:standard');
    const group = form.getByRole('group', { name: 'How fast should it ship?' });
    assert.match(await group.evaluate((el) => el.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' ')), /It changes the price\. Answer this question\./);
    await form.getByRole('radio', { name: /Express/ }).check();
    await has(form.getByText('Answer this question.'), 0);
    assert.deepEqual(await told(page, 'step'), []);
  },

  async 'questions: Next, Skip and Back keep the answers, and only given ones are sent'(page) {
    const form = quiz(page, 'Shipping');
    await form.getByRole('radio', { name: /Standard/ }).check();
    await next(form).click();
    await form.getByText('Question 2 of 3').waitFor();
    await soon(() => focusIn(page), 'days:', 'focus did not go to the new question');
    assert.equal((await next(form).textContent()).trim(), 'Skip');
    await form.getByRole('checkbox', { name: 'Tuesday' }).check();
    await form.getByRole('checkbox', { name: 'Monday' }).check();
    await box(form, 'Another day').fill('Sunday');
    await soon(async () => (await next(form).textContent()).trim(), 'Next');
    await button(form, 'Back').click();
    await form.getByText('Question 1 of 3').waitFor();
    assert.deepEqual(await form.getByRole('radio', { checked: true }).evaluateAll((all) => all.map((one) => one.value)), ['standard']);
    assert.equal(await button(form, 'Back').count(), 0, 'Back on the first question');
    await next(form).click();
    await form.getByText('Question 2 of 3').waitFor();
    assert.equal(await box(form, 'Another day').inputValue(), 'Sunday');
    await next(form).click();
    await form.getByText('Question 3 of 3').waitFor();
    assert.equal((await next(form).textContent()).trim(), 'Submit');
    await next(form).click();
    await soon(() => answers(page, 'submit'), { speed: { choices: ['standard'], text: '' }, days: { choices: ['mon', 'tue'], text: 'Sunday' } });
    assert.deepEqual(await told(page, 'step'), ['days', 'speed', 'days', 'note']);
  },

  async 'questions: own words and a single choice take each other away'(page) {
    const form = quiz(page, 'Order');
    const size = form.getByRole('group', { name: 'Size' });
    assert.deepEqual(await checked(form), ['l']);
    await box(size, 'Other').fill('XL');
    await soon(() => checked(form), []);
    await size.getByRole('radio', { name: /Small/ }).check();
    await soon(() => box(size, 'Other').inputValue(), '');
    await box(form, 'Email').fill('a@b.c');
    await box(form, 'Email').press('Enter');
    await soon(() => answers(page, 'order'), { size: { choices: ['s'], text: '' }, email: { choices: [], text: 'a@b.c' } });
  },

  async 'questions: a key picks its choice, but not a disabled one and not while typing'(page) {
    const form = quiz(page, 'Shipping');
    await next(form).focus();
    await page.keyboard.press('c');
    await settle(page);
    assert.deepEqual(await checked(form), [], 'a disabled choice was picked');
    await page.keyboard.press('b');
    await soon(() => checked(form), ['express']);
    await page.keyboard.press('Enter');
    await form.getByText('Question 2 of 3').waitFor();
    await soon(() => focusIn(page), 'days:');
    await page.keyboard.press('a');
    await soon(() => checked(form), ['express', 'mon']);
    await box(form, 'Another day').click();
    await page.keyboard.type('ab');
    assert.equal(await box(form, 'Another day').inputValue(), 'ab');
    assert.deepEqual(await checked(form), ['express', 'mon']);
    const order = quiz(page, 'Order');
    await order.getByRole('radio', { name: /Large/ }).focus();
    await page.keyboard.press('1');
    await soon(() => checked(order), ['s'], 'a number did not pick');
  },

  async 'questions: a reset the app stops keeps the answers'(page) {
    const order = quiz(page, 'Order');
    await order.getByRole('radio', { name: /Small/ }).check();
    await soon(() => checked(order), ['s'], 'the choice');
    await page.evaluate(() => {
      document.addEventListener('reset', (event) => event.preventDefault());
      for (const form of document.querySelectorAll('form')) form.reset();
    });
    await page.waitForTimeout(100);
    assert.deepEqual(await checked(order), ['s'], 'the answers went');
  },

  async 'questions: an app that holds the answers decides what shows'(page) {
    const form = quiz(page, 'Held by the app');
    await form.getByRole('radio', { name: 'Small' }).check();
    await soon(() => answers(page, 'held'), { size: { choices: ['s'], text: '' } });
    await box(form, 'Other').click();
    await page.keyboard.type('M');
    await soon(() => answers(page, 'held'), { size: { choices: [], text: 'M' } });
    await soon(() => box(form, 'Other').inputValue(), '', 'the refused words stayed');
    await soon(() => checked(form), ['s'], 'the kept choice went');
  },

  async 'questions: a form reset brings the first answers back, twice in a row'(page) {
    const form = quiz(page, 'Order');
    for (const round of [1, 2]) {
      await box(form, 'Other').fill('XL');
      await box(form, 'Email').fill('a@b.c');
      await soon(() => checked(form), []);
      await form.evaluate((el) => el.reset());
      await soon(async () => [await checked(form), await box(form, 'Other').inputValue(), await box(form, 'Email').inputValue()], [['l'], '', ''], `round ${round}`);
      await settle(page);
      assert.deepEqual(await checked(form), ['l'], `round ${round}, a moment later`);
    }
  },

  async 'questions: what the server found wrong stands at its question'(page) {
    const email = box(quiz(page, 'Order'), 'Email');
    assert.equal(await email.getAttribute('aria-invalid'), 'true');
    assert.match(await email.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby')).textContent), /Already used\./);
    assert.equal(await box(quiz(page, 'Order'), 'Other').getAttribute('aria-invalid'), null);
  },

  async 'questions: nothing can be changed or sent while the answers are on their way'(page) {
    const form = quiz(page, 'Sending');
    assert.ok(await form.getByRole('radio', { name: 'Small' }).isDisabled());
    assert.ok(await box(form, 'Other').isDisabled());
    assert.equal(await next(form).getAttribute('aria-busy'), 'true');
  },

  // ---- CodeBlock and CopyButton
  async 'code: selecting it gives the code, with its blank lines and without numbers or signs'(page) {
    for (const name of ['total.ts', 'Change'])
      assert.equal(
        (await code(page, name).evaluate((el) => {
          const selection = getSelection();
          selection.selectAllChildren(el);
          return selection.toString();
        })).trimEnd(),
        'export function total(orders: Order[]) {\n  // Late orders count too.\n  const sum = orders.reduce((all, one) => all + one.price, 0);\n\n  return round(sum);\n}',
        name,
      );
  },

  async 'code: called out lines look different, and lines of a diff carry a sign'(page) {
    const looks = (name, pick) => code(page, name).locator('code > *').evaluateAll((all, pick) => all.map((line) => (pick === 'sign' ? getComputedStyle(line, '::before').content + getComputedStyle(line, '::after').content : getComputedStyle(line).backgroundColor)), pick);
    const back = await looks('total.ts', 'back');
    assert.equal(back.length, 6);
    assert.deepEqual(back.map((one) => one !== back[0]), [false, false, true, false, true, false]);
    const signs = await looks('Change', 'sign');
    assert.deepEqual(signs.map((one) => (/"\+"/.test(one) ? '+' : /"[-−]"/.test(one) ? '-' : '')), ['', '-', '+', '', '', '']);
  },

  async 'code: a long block shows its rows and scrolls by keyboard'(page) {
    const log = code(page, 'Log');
    const shown = () => log.evaluate((el) => [...el.querySelectorAll('code')][0].getBoundingClientRect().height / el.clientHeight);
    assert.ok((await shown()) > 3, 'all 30 lines show');
    await log.focus();
    await page.keyboard.press('End');
    await soon(() => log.evaluate((el) => el.scrollTop > 100), true, 'End did not scroll');
  },

  async 'copy: the text goes to the clipboard, and it is said without renaming the button'(page) {
    await clipboard(page, true);
    await listen(page);
    const copy = button(copyRow(page), 'Copy').first();
    await copy.click();
    await soon(() => told(page, 'copy'), ['true']);
    assert.deepEqual(await copied(page), ['copied text']);
    await soon(async () => (await heard(page)).at(-1), 'Copied');
    assert.equal(await copy.getAttribute('aria-label'), 'Copy');
    await button(copyRow(page), 'Copy').nth(1).click();
    await button(copyRow(page), 'Copied').waitFor();
    assert.deepEqual(await copied(page), ['copied text', 'late text'], 'a function as value');
    await has(button(copyRow(page), 'Copied'), 0, 'the word did not go back');
    await button(page.locator('#code'), 'Copy').first().click();
    await soon(async () => (await copied(page)).length, 3);
    assert.match((await copied(page))[2], /^export function total[^]*price, 0\);\n\n {2}return round\(sum\);\n\}\n?$/);
    assert.ok(await button(copyRow(page), 'Copier').isDisabled());
  },

  async 'copy: works on a page without https, and keeps the focus'(page) {
    await page.evaluate(() => {
      window.copied = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      document.execCommand = (command) => command === 'copy' && window.copied.push(document.activeElement.value.slice(document.activeElement.selectionStart, document.activeElement.selectionEnd)) > 0;
    });
    const copy = button(copyRow(page), 'Copy').first();
    const fields = await page.locator('textarea').count();
    await copy.click();
    await soon(() => told(page, 'copy'), ['true']);
    assert.deepEqual(await copied(page), ['copied text']);
    assert.equal(await page.locator('textarea').count(), fields, 'the helper field stayed');
    assert.ok(await copy.evaluate((el) => el === document.activeElement), 'the focus was lost');
  },

  async 'copy: a refused clipboard is reported and said'(page) {
    await clipboard(page, false);
    await page.evaluate(() => (document.execCommand = () => false));
    await listen(page);
    await button(copyRow(page), 'Copy').first().click();
    await soon(() => told(page, 'copy'), ['false']);
    await soon(async () => (await heard(page)).at(-1), 'Copy failed');
    await button(copyRow(page), 'Copy').nth(1).click();
    await button(copyRow(page), 'Copy failed').waitFor();
  },

  // ---- Trace
  async 'trace: a step is open while it runs, until the reader decides'(page) {
    const step = page.locator('#trace').getByRole('button', { name: /^Compare delivery dates/ });
    const detail = page.locator('#trace').getByText('Looking at week 32.');
    const flip = button(page, 'Finish or run again');
    const open = () => step.getAttribute('aria-expanded');
    assert.equal(await open(), 'true');
    assert.match(await step.textContent(), /Running/);
    await flip.click();
    await soon(open, 'false', 'it did not close when done');
    assert.match(await step.textContent(), /Done/);
    await detail.waitFor({ state: 'hidden' });
    await flip.click();
    await soon(open, 'true');
    await step.click();
    await soon(open, 'false');
    await flip.click();
    await flip.click();
    await settle(page);
    assert.equal(await open(), 'false', 'it opened again over the reader');
    await step.click();
    await flip.click();
    await settle(page);
    assert.equal(await open(), 'true', 'it closed over the reader');
  },

  async 'trace: a trace inside a step opens and closes with it, and every state is a word'(page) {
    const trace = page.locator('#trace');
    const outer = trace.getByRole('button', { name: /^Check the sources/ });
    const inner = trace.getByRole('button', { name: /^Run the query/ });
    await inner.click();
    await code(page, 'Code').filter({ hasText: 'select 1' }).waitFor();
    assert.equal(await outer.getAttribute('aria-expanded'), 'true', 'the outer step closed too');
    await outer.click();
    await soon(() => told(page, 'sources'), ['false']);
    await inner.waitFor({ state: 'hidden' });
    await outer.focus();
    await page.keyboard.press('Enter');
    await inner.waitFor();
    assert.equal(await trace.getByRole('link', { name: 'Order handbook' }).getAttribute('href'), '#handbook');
    const words = (await trace.getByRole('listitem').allTextContents()).join(' ').replace(/\s+,/g, ',');
    for (const word of [/Fetch the holidays, Failed/, /Write the summary, Not started/]) assert.match(words, word);
  },

  // ---- Attachment
  async 'attachment: the whole card opens it, its own buttons do only their part'(page) {
    const card = sentFile(page);
    const press = async (item, text) => {
      const spot = await item.getByText(text, { exact: true }).boundingBox();
      await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    };
    const report = card('report.pdf');
    await report.scrollIntoViewIfNeeded();
    await press(report, 'PDF, 1.2 MB');
    await soon(() => told(page, 'open'), ['report']);
    await button(report, 'Remove report.pdf').click();
    await soon(() => told(page, 'remove'), ['report']);
    assert.equal((await told(page, 'open')).length, 1, 'removing opened it too');
    await button(report, 'report.pdf').focus();
    await page.keyboard.press('Enter');
    await soon(async () => (await told(page, 'open')).length, 2);
    const map = card('map.png');
    await map.scrollIntoViewIfNeeded();
    await press(map, 'PNG');
    await soon(() => page.evaluate(() => location.hash), '#map');
  },

  async 'attachment: how the upload stands is a text'(page) {
    const says = async (name, text) => assert.ok((await sentFile(page)(name).textContent()).includes(text), `${name}: ${text}`);
    await says('orders.csv', 'Uploading, 40%');
    await says('film.mp4', 'Uploading');
    await says('scan.tiff', 'Processing');
    await says('huge.zip', 'Larger than 20 MB');
  },

  async 'a page the browser translated goes on working'(page) {
    await clipboard(page, true);
    await translate(page);
    await say(page, 'Where is it?');
    await soon(() => told(page, 'send'), ['Where is it?|']);
    await page.getByText(/^The report is/).waitFor();
    await button(page.locator('#talk'), 'Stop').click();
    await button(page.locator('#talk'), 'Send').waitFor();
    await copyRow(page).getByRole('button').nth(1).click();
    await soon(() => copied(page), ['late text']);
    await button(page, 'Finish or run again').click();
    const form = quiz(page, 'Shipping');
    await next(form).click();
    await form.getByText('Answer this question.').waitFor();
    await form.getByRole('radio').first().check();
    await next(form).click();
    await form.getByRole('checkbox', { name: 'Monday' }).check();
    await next(form).click();
    await form.getByRole('textbox').waitFor();
    await next(form).click();
    await soon(async () => (await told(page, 'submit')).length, 1);
  },
};
