// The basic UI kit scenarios, one set for the four frameworks. Each gets a page already on its framework's demo and,
// for the ones that need a browser of their own, the browser, the base URL and the framework's name.
// A scenario that cannot run in the browser in hand returns a reason; ui-basics.test.mjs skips it with that reason.
import assert from 'node:assert/strict';
import { axe, changes, chosen, closed, drawn, focusName, label, onTrigger, openDialog, opened, option, optionTexts, press, quietPress, settle, trigger, uncovered, withNonce } from './ui-basics-page.mjs';

const NONCE = 'fs-basics';
/** No 'unsafe-inline' and no 'unsafe-eval': a style element or a style attribute is blocked unless it carries the nonce. */
const CSP = `default-src 'self'; style-src 'self' 'nonce-${NONCE}'; script-src 'self' 'nonce-${NONCE}'`;

export const SCENARIOS = {
  async 'button: a busy button keeps focus and stops pressing'(page) {
    await page.click(`#controls ${press('Save all')}`);
    await page.waitForFunction(() => document.querySelector('#controls [aria-busy=true]'), null, { timeout: 2000 });
    assert.match(await focusName(page), /Save all/, 'the busy button lost focus');
    await page.click('#controls [aria-busy=true]', { force: true });
    assert.equal(await page.locator('#controls [aria-busy=true]').count(), 1, 'the second press went through');
  },

  async 'button: a link drawn as a button is as high as a button'(page) {
    const heights = await page.evaluate(() => {
      const row = document.querySelector('#controls').appendChild(document.createElement('div'));
      row.innerHTML = '<button class="fs-btn">Open</button><a class="fs-btn" href="#open">Open</a>';
      return [...row.children].map((el) => el.getBoundingClientRect().height);
    });
    assert.equal(heights[1], heights[0]);
  },

  async 'select: pick by mouse, focus stays on the trigger'(page) {
    await page.click(trigger('Page status'));
    await opened(page);
    await settle(page);
    assert.deepEqual(await uncovered(page), []);
    await page.click(option('In review'));
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Page status'), 'In review');
    await onTrigger(page, 'Page status');
  },

  async 'select: pick by keyboard, disabled skipped, typeahead, Escape keeps the value'(page) {
    await page.focus(trigger('Page status'));
    await page.keyboard.press('ArrowDown');
    await opened(page);
    await settle(page);
    await page.keyboard.press('Home');
    await settle(page);
    for (const key of ['ArrowDown', 'ArrowDown']) {
      await page.keyboard.press(key);
      await settle(page);
    }
    await page.keyboard.press('Enter');
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Page status'), 'In review', 'Home and two downs skip Blocked');
    await onTrigger(page, 'Page status');
    await page.keyboard.press('Space');
    await opened(page);
    await settle(page);
    await page.keyboard.press('d');
    await settle(page);
    await page.keyboard.press('Enter');
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Page status'), 'Done', 'typeahead');
    await page.keyboard.press('ArrowDown');
    await opened(page);
    await settle(page);
    await page.keyboard.press('Home');
    await settle(page);
    await page.keyboard.press('Escape');
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Page status'), 'Done', 'Escape keeps the value');
    await onTrigger(page, 'Page status');
  },

  async 'select: an outside press closes it'(page) {
    await page.click(trigger('Page status'));
    await opened(page);
    await settle(page);
    await page.mouse.click(5, 5);
    await closed(page);
  },

  async 'select: open, type, choose, reopen shows the choice'(page) {
    await page.click(trigger('Page status'));
    await opened(page);
    await settle(page);
    await page.keyboard.press('d');
    await settle(page);
    await page.keyboard.press('Enter');
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Page status'), 'Done');
    await page.click(trigger('Page status'));
    await opened(page);
    await settle(page);
    assert.equal(await chosen(page), 'Done', 'the reopened list does not show the choice');
    assert.deepEqual(await changes(page), ['page=done']);
  },

  async 'select: options that change while the list is open'(page) {
    await page.click(trigger('Live status'));
    await opened(page);
    await settle(page);
    await quietPress(page, '#live', 'Change options');
    await settle(page);
    await settle(page);
    assert.deepEqual(await optionTexts(page), ['Alpha', 'Beta', 'Gamma']);
    await page.click(option('Beta'));
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Live status'), 'Beta');
  },

  async 'select: disabled while the list is open stops taking keys'(page) {
    await page.click(trigger('Live status'));
    await opened(page);
    await settle(page);
    await quietPress(page, '#live', 'Disable');
    await settle(page);
    await settle(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await settle(page);
    assert.deepEqual(await changes(page), [], 'a disabled select still changed the value');
    assert.equal(await page.locator(trigger('Live status')).isDisabled(), true);
  },

  async 'select: unmounted while the list is open leaves nothing behind'(page) {
    await page.click(trigger('Live status'));
    await opened(page);
    await settle(page);
    await quietPress(page, '#live', 'Unmount');
    await settle(page);
    await settle(page);
    assert.equal(await page.locator(trigger('Live status')).count(), 0, 'the select is still there');
    await closed(page);
    assert.ok(await page.evaluate(() => document.activeElement === document.body || document.body.contains(document.activeElement)), 'focus is on an element that left the page');
    await page.click(trigger('Page status'));
    await opened(page);
  },

  async 'select: a new but equal options array every render keeps the list usable'(page) {
    for (const [first, second] of [['To do', 'page=todo'], ['Done', 'page=done']]) {
      await page.click(trigger('Page status'));
      await opened(page);
      await settle(page);
      await page.click(option(first));
      await closed(page);
      await settle(page);
      assert.deepEqual((await changes(page)).at(-1), second);
    }
    await page.click(trigger('Fresh status'));
    await opened(page);
    await settle(page);
    assert.deepEqual(await optionTexts(page), ['To do', 'In progress', 'Blocked', 'In review', 'Done']);
    await page.click(option('In review'));
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Fresh status'), 'In review');
  },

  async 'select: a value the app refuses to change stays as it was'(page) {
    await page.click(trigger('Frozen status'));
    await opened(page);
    await settle(page);
    await page.click(option('Done'));
    await closed(page);
    await settle(page);
    assert.deepEqual(await changes(page), ['frozen=done'], 'the app did not hear the pick');
    assert.equal(await label(page, 'Frozen status'), 'To do', 'the select moved on its own');
    await page.click(trigger('Frozen status'));
    await opened(page);
    await settle(page);
    assert.equal(await chosen(page), 'To do');
  },

  async 'select: Tab in the open list picks the active option'(page) {
    await page.focus(trigger('Page status'));
    await page.keyboard.press('ArrowDown');
    await opened(page);
    await settle(page);
    await page.keyboard.press('End');
    await settle(page);
    await page.keyboard.press('Tab');
    await settle(page);
    assert.deepEqual(await changes(page), ['page=done']);
  },

  async 'select: the list is at least as wide as its trigger'(page) {
    for (const name of ['Page status', 'Narrow status']) {
      await page.click(trigger(name));
      await opened(page);
      await settle(page);
      const [list, control] = await page.evaluate((selector) => {
        const open = [...document.querySelectorAll('[role=listbox]')].find((element) => element.checkVisibility());
        return [open.getBoundingClientRect().width, document.querySelector(selector).getBoundingClientRect().width];
      }, trigger(name));
      assert.ok(list >= control - 1, `${name}: the list is ${list}px, narrower than its ${control}px trigger`);
      await page.keyboard.press('Escape');
      await closed(page);
      await settle(page);
    }
  },

  async 'select: a double click does not select the list text'(page) {
    await page.dblclick(trigger('Page status'));
    await settle(page);
    const open = await page.locator('[role=listbox]:visible').count();
    if (open === 1) await page.dblclick(`[role=listbox]:visible [role=option] >> nth=0`);
    await settle(page);
    assert.equal(await page.evaluate(() => (window.getSelection()?.toString() ?? '').trim()), '', 'a double click selected the text');
  },

  async 'select: controls keep one height and stay inside a narrow box'(page) {
    const sizes = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      return {
        button: box('#controls .fs-btn').height,
        select: box('#controls .fs-select').height,
        narrow: box('#narrow').width,
        narrowSelect: box('#narrow .fs-select').width,
      };
    });
    assert.equal(Math.round(sizes.button), Math.round(sizes.select), `button ${sizes.button}px, select ${sizes.select}px`);
    assert.ok(sizes.narrowSelect <= sizes.narrow + 0.5, `the select is ${sizes.narrowSelect}px in a ${sizes.narrow}px box`);
  },

  async 'place: every option is reachable in a clipped, transformed box'(page) {
    await page.click(trigger('Clipped status'));
    await opened(page);
    await settle(page);
    assert.deepEqual(await uncovered(page), [], 'options are clipped or covered');
  },

  async 'place: on a short screen the list scrolls to its last option'(page) {
    await page.setViewportSize({ width: 1280, height: 220 });
    await settle(page);
    await page.focus(trigger('Page status'));
    await page.keyboard.press('ArrowDown');
    await opened(page);
    await settle(page);
    await page.keyboard.press('End');
    await settle(page);
    const seen = await page.evaluate(() => {
      const list = [...document.querySelectorAll('[role=listbox]')].find((element) => element.checkVisibility());
      const box = list.getBoundingClientRect();
      const item = list.querySelector('.is-active').getBoundingClientRect();
      return { screen: innerHeight, top: box.top, bottom: box.bottom, scrolls: list.scrollHeight > list.clientHeight, inside: item.top >= box.top - 1 && item.bottom <= box.bottom + 1 };
    });
    assert.ok(seen.top >= 0 && seen.bottom <= seen.screen && seen.scrolls && seen.inside, `the last option is out of reach: ${JSON.stringify(seen)}`);
  },

  async 'place: opens above when there is no room below and follows its trigger'(page) {
    const gap = () =>
      page.evaluate(() => {
        const list = [...document.querySelectorAll('[role=listbox]')].find((element) => element.checkVisibility()).getBoundingClientRect();
        const control = document.querySelector('[aria-label="Page status"]').getBoundingClientRect();
        return { above: Math.round(control.top - list.bottom), below: Math.round(list.top - control.bottom), top: Math.round(control.top) };
      });
    await page.evaluate(() => {
      const section = document.querySelector('#controls');
      section.style.setProperty('margin-top', '1200px');
      section.style.setProperty('margin-bottom', '1200px');
      scrollTo(0, section.getBoundingClientRect().bottom + scrollY - innerHeight + 10);
    });
    await settle(page);
    await page.focus(trigger('Page status'));
    await page.keyboard.press('ArrowDown');
    await opened(page);
    await settle(page);
    const first = await gap();
    assert.ok(first.above >= 0 && first.above <= 12, `not above: ${JSON.stringify(first)}`);
    await page.evaluate(() => scrollBy(0, 30));
    await settle(page);
    await settle(page);
    const second = await gap();
    assert.ok(second.top !== first.top && ((second.above >= 0 && second.above <= 12) || (second.below >= 0 && second.below <= 12)), `did not follow: ${JSON.stringify(second)}`);
  },

  async 'dialog: opens with focus inside, Escape closes the list then the dialog, focus returns'(page) {
    await openDialog(page);
    assert.ok(await page.evaluate(() => document.activeElement.closest('[role=dialog], dialog')), `focus is on ${await focusName(page)}, not in the dialog`);
    await page.click(trigger('Dialog status'));
    await opened(page);
    await settle(page);
    assert.deepEqual(await uncovered(page), [], 'options are covered');
    await page.keyboard.press('ArrowDown');
    await settle(page);
    await page.keyboard.press('Escape');
    await closed(page);
    await settle(page);
    assert.ok(await page.locator(trigger('Dialog status')).isVisible(), 'the dialog closed with the list');
    await onTrigger(page, 'Dialog status');
    await page.click(trigger('Dialog status'));
    await opened(page);
    await settle(page);
    await page.click(option('Done'));
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Dialog status'), 'Done');
    await page.keyboard.press('Escape');
    await page.locator(trigger('Dialog status')).waitFor({ state: 'hidden', timeout: 2000 });
    await settle(page);
    await settle(page);
    assert.match(await focusName(page), /Open dialog/);
  },

  async 'dialog: as tall as its content, in the middle, and never past the screen'(page) {
    const box = () => page.evaluate(() => {
      const { top, bottom, height } = document.querySelector('.fs-dialog').getBoundingClientRect();
      return { top, below: innerHeight - bottom, height, screen: innerHeight };
    });
    await page.click(press('Open dialog'));
    await page.locator(trigger('Dialog status')).waitFor();
    await settle(page);
    const roomy = await box();
    assert.ok(roomy.height < roomy.screen / 2, `the dialog is ${roomy.height} px tall on a ${roomy.screen} px screen`);
    assert.ok(Math.abs(roomy.top - roomy.below) <= 1, `${roomy.top} px above, ${roomy.below} px below`);
    await page.setViewportSize({ width: 1280, height: 160 });
    await settle(page);
    const tight = await box();
    assert.ok(tight.top >= 0 && tight.below >= 0, `the dialog leaves a short screen: ${JSON.stringify(tight)}`);
  },
  async 'dialog: Tab never reaches the page behind'(page) {
    await openDialog(page);
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press('Tab');
      await settle(page);
      const inside = await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('[role=dialog], dialog'));
      assert.ok(inside, `Tab ${step + 1} went to ${await focusName(page)}`);
    }
  },

  async 'dialog: a dialog inside a dialog closes one at a time'(page) {
    await openDialog(page);
    await page.click(press('Open inner'));
    await page.locator(trigger('Inner status')).waitFor({ timeout: 2000 });
    await settle(page);
    await page.click(trigger('Inner status'));
    await opened(page);
    await settle(page);
    await page.click(option('Done'));
    await closed(page);
    await settle(page);
    assert.equal(await label(page, 'Inner status'), 'Done');
    await page.keyboard.press('Escape');
    await page.locator(trigger('Inner status')).waitFor({ state: 'hidden', timeout: 2000 });
    await settle(page);
    assert.ok(await page.locator(trigger('Dialog status')).isVisible(), 'the outer dialog closed too');
    await page.keyboard.press('Escape');
    await page.locator(trigger('Dialog status')).waitFor({ state: 'hidden', timeout: 2000 });
    await settle(page);
    assert.match(await focusName(page), /Open dialog/);
  },

  async 'dialog: focus returns to the body when the opener is gone'(page) {
    await page.click(`#gone ${press('Open and vanish')}`);
    await page.locator(trigger('Dialog status')).waitFor({ timeout: 2000 });
    await settle(page);
    assert.equal(await page.locator(`#gone ${press('Open and vanish')}`).count(), 0, 'the opener is still there');
    await page.keyboard.press('Escape');
    await page.locator(trigger('Dialog status')).waitFor({ state: 'hidden', timeout: 2000 });
    await settle(page);
    await settle(page);
    assert.ok(await page.evaluate(() => document.body.contains(document.activeElement)), `focus went to ${await focusName(page)}`);
    await page.click(trigger('Page status'));
    await opened(page);
  },

  async 'rtl: the list lines up with the start side'(page) {
    await page.goto(`${page.url()}?dir=rtl`);
    await page.waitForFunction(drawn, null, { timeout: 8000 });
    await settle(page);
    const aligned = (selector) =>
      page.evaluate((target) => {
        const list = [...document.querySelectorAll('[role=listbox]')].find((element) => element.checkVisibility()).getBoundingClientRect();
        const control = document.querySelector(target).getBoundingClientRect();
        return [Math.abs(list.right - control.right) < 1.5, list.left >= 0];
      }, selector);
    await page.click(trigger('Page status'));
    await opened(page);
    await settle(page);
    assert.deepEqual(await aligned(trigger('Page status')), [true, true], 'page');
    await page.keyboard.press('Escape');
    await closed(page);
    await openDialog(page);
    await page.click(trigger('Dialog status'));
    await opened(page);
    await settle(page);
    assert.deepEqual(await aligned(trigger('Dialog status')), [true, true], 'dialog');
  },

  async 'axe: page, open list, dialog with an open list, dialog in dialog'(page) {
    await axe(page, 'the page');
    await page.click(trigger('Page status'));
    await opened(page);
    await settle(page);
    await axe(page, 'an open list');
    await page.keyboard.press('Escape');
    await closed(page);
    await openDialog(page);
    await page.click(trigger('Dialog status'));
    await opened(page);
    await settle(page);
    await axe(page, 'a dialog with an open list');
    await page.keyboard.press('Escape');
    await closed(page);
    await settle(page);
    await page.click(press('Open inner'));
    await page.locator(trigger('Inner status')).waitFor({ timeout: 2000 });
    await settle(page);
    await axe(page, 'a dialog in a dialog');
  },

  async 'presets: each preset changes button, select and list together'(page) {
    await page.click(trigger('Page status'));
    await opened(page);
    const look = () =>
      page.evaluate(() =>
        ['.fs-btn:not([data-variant])', '.fs-select', '.fs-menu'].map((selector) => {
          const element = [...document.querySelectorAll(selector)].find((candidate) => candidate.checkVisibility());
          const style = getComputedStyle(element);
          return [style.backgroundColor, style.borderRadius, style.boxShadow, style.height, style.borderTopWidth, style.color].join(';');
        }),
      );
    const seen = [];
    for (const name of ['default', 'terminal', 'soft', 'plum']) {
      await page.evaluate((preset) => window.setPreset(preset), name);
      await page.waitForTimeout(350);
      seen.push(await look());
    }
    for (let part = 0; part < 3; part++) assert.equal(new Set(seen.map((look) => look[part])).size, 4, `part ${part} looks the same in two presets`);
  },

  async 'messages: another placeholder leaves no English behind'(page) {
    assert.equal(await label(page, 'Frozen status'), 'To do');
    await page.click(trigger('Narrow status'));
    await opened(page);
    await settle(page);
    await page.keyboard.press('Escape');
    await closed(page);
    assert.equal(await label(page, 'Narrow status'), 'Choisir', 'the default English placeholder is still there');
  },

  async 'touch: a tap opens and picks'(page, { browser, browserName }) {
    if (browserName !== 'chromium') return 'Playwright emulates this only in Chrome';
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
    const small = await context.newPage();
    await small.goto(page.url());
    await small.waitForFunction(drawn, null, { timeout: 8000 });
    await settle(small);
    await small.tap(trigger('Page status'));
    await opened(small);
    await settle(small);
    const tall = await small.evaluate(() => Math.min(...[...document.querySelectorAll('[role=listbox]:not([hidden]) [role=option]')].map((item) => item.getBoundingClientRect().height)));
    assert.ok(tall >= 24, `the smallest option is ${tall}px, under the 24px target size`);
    await small.tap(option('In review'));
    await closed(small);
    await settle(small);
    assert.equal(await label(small, 'Page status'), 'In review');
    await context.close();
  },

  async 'forced colours: the active option and the focus ring stay visible'(page, { browser, browserName }) {
    if (browserName !== 'chromium') return 'Playwright emulates this only in Chrome';
    const context = await browser.newContext({ forcedColors: 'active', viewport: { width: 1280, height: 900 } });
    const forced = await context.newPage();
    await forced.goto(page.url());
    await forced.waitForFunction(drawn, null, { timeout: 8000 });
    await settle(forced);
    await forced.focus(trigger('Page status'));
    await forced.keyboard.press('ArrowDown');
    await opened(forced);
    await settle(forced);
    await forced.keyboard.press('ArrowDown');
    await settle(forced);
    const seen = await forced.evaluate(() => {
      const active = [...document.querySelectorAll('[role=listbox] [role=option]')].find((item) => item.classList.contains('is-active'));
      const control = document.querySelector('[aria-label="Page status"]');
      const ring = getComputedStyle(control);
      const mark = active === undefined ? null : getComputedStyle(active);
      return { mark: mark && [mark.outlineStyle, mark.outlineWidth], ring: [ring.outlineStyle, ring.outlineWidth] };
    });
    assert.ok(seen.mark !== null, 'no option is marked active');
    assert.notEqual(seen.mark[0], 'none', `the active option has no outline: ${JSON.stringify(seen.mark)}`);
    assert.notEqual(seen.ring[0], 'none', `the trigger has no focus outline: ${JSON.stringify(seen.ring)}`);
    await context.close();
  },

  async 'csp: a strict policy with a nonce raises no violation'(page, { browser, base, dist, fw }) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const strict = await context.newPage();
    const broken = [];
    await strict.addInitScript(() => {
      window.cspViolations = [];
      document.addEventListener('securitypolicyviolation', (event) => window.cspViolations.push(`${event.effectiveDirective} ${event.blockedURI}`));
    });
    strict.on('pageerror', (error) => broken.push(error.message));
    // The page's `csp-nonce` meta is empty in the build; the server that would fill it in per response is this route.
    const html = `ui-basics-${fw}.html`;
    await strict.route(`**/${html}`, (route) =>
      route.fulfill({ contentType: 'text/html', headers: { 'content-security-policy': CSP }, body: withNonce(`${dist}/${html}`, NONCE) }),
    );
    await strict.goto(`${base}/${html}`);
    await strict.waitForFunction(drawn, null, { timeout: 8000 });
    await settle(strict);
    await strict.click(trigger('Page status'));
    await opened(strict);
    await settle(strict);
    await strict.click(option('Done'));
    await closed(strict);
    await settle(strict);
    assert.equal(await label(strict, 'Page status'), 'Done');
    assert.deepEqual(await strict.evaluate(() => window.cspViolations), [], 'the strict policy was broken');
    assert.deepEqual(broken, []);
    await context.close();
  },
};

/** Pages of their own, React only: both ask about bundling and the document, not about a framework. */
export const EXTRA = [
  {
    name: 'two kits: two copies on one page work on their own',
    fixture: 'ui-two-fixture',
    async run(page) {
      await page.waitForFunction(() => window.first && window.second, null, { timeout: 8000 });
      await settle(page);
      await page.click(trigger('first status'));
      await opened(page);
      await settle(page);
      assert.equal(await page.locator('[role=listbox]:visible').count(), 1, 'the other copy opened too');
      await page.click(option('Done'));
      await closed(page);
      await settle(page);
      assert.equal(await label(page, 'first status'), 'Done');
      assert.equal(await label(page, 'second status'), 'Choose status', 'the second copy followed the first');
      await page.click(trigger('second status'));
      await opened(page);
      await settle(page);
      await page.click(option('In review'));
      await closed(page);
      await settle(page);
      assert.equal(await label(page, 'second status'), 'In review');
      assert.deepEqual(await changes(page), ['first=done', 'second=review']);
    },
  },
  {
    name: 'a page with no font of its own takes the one of its preset, and a font the page sets stays',
    fixture: 'ui-two-fixture',
    async run(page) {
      await page.waitForFunction(() => window.first && window.second, null, { timeout: 8000 });
      const font = () => page.locator(trigger('first status')).evaluate((el) => getComputedStyle(el).fontFamily);
      // A CSS reset in a cascade layer sets the page font, and there is no preset.
      await page.addStyleTag({ content: '@layer base{html{font-family:Courier}}' });
      const sheets = await page.evaluateHandle(() => document.adoptedStyleSheets.splice(0));
      const root = () => page.evaluate(() => getComputedStyle(document.documentElement).fontFamily);
      assert.equal(await root(), 'Courier', 'before a control has put its rules on the page');
      await page.evaluate((all) => void document.adoptedStyleSheets.push(...all), sheets);
      assert.equal(await root(), 'Courier', 'after');
      const own = await font();
      assert.equal(own, 'Courier');
      await page.evaluate(() => document.documentElement.style.setProperty('--fs-font', 'Verdana, sans-serif'));
      assert.equal(await font(), 'Verdana, sans-serif', `the control stayed in ${own}`);
      await page.addStyleTag({ content: 'body{font-family:Georgia}' });
      assert.equal(await font(), 'Georgia');
    },
  },
  {
    name: 'shadow root: mouse, Tab, the active mark and the list width work inside one',
    fixture: 'ui-shadow-fixture',
    async run(page) {
      await page.click(trigger('Shadow status'));
      await opened(page);
      await settle(page);
      const where = await page.evaluate(() => {
        const list = [...window.shadow.querySelectorAll('[role=listbox]'), ...document.querySelectorAll('[role=listbox]')].find((element) => element.checkVisibility());
        return { inShadow: window.shadow.contains(list), inDocument: document.body.contains(list) };
      });
      await page.click(option('Done'));
      await closed(page);
      await settle(page);
      assert.deepEqual(await changes(page), ['shadow=done'], `the list lived ${JSON.stringify(where)}`);
      assert.equal(await label(page, 'Shadow status'), 'Done');
      // Focus inside a shadow root is read from the root, not from the document.
      assert.equal(await page.evaluate(() => window.shadow.activeElement?.getAttribute('aria-label')), 'Shadow status', 'focus did not come back to the trigger');
      assert.equal(where.inShadow, true, `the open list left the shadow root: ${JSON.stringify(where)}`);
      await page.keyboard.press('ArrowDown');
      await opened(page);
      await settle(page);
      await page.keyboard.press('Home');
      await settle(page);
      const seen = await page.evaluate(() => {
        const list = [...window.shadow.querySelectorAll('[role=listbox]')].find((element) => element.checkVisibility());
        return { active: list.querySelector('.is-active')?.textContent.trim(), minWidth: parseFloat(list.style.minWidth), trigger: window.shadow.querySelector('[role=combobox]').getBoundingClientRect().width };
      });
      assert.equal(seen.active, 'To do', 'the active option is not marked');
      assert.ok(Math.abs(seen.minWidth - seen.trigger) < 0.1, `the list does not follow the trigger width: ${JSON.stringify(seen)}`);
      await page.keyboard.press('Tab');
      await settle(page);
      assert.deepEqual(await changes(page), ['shadow=done', 'shadow=todo'], 'Tab did not pick the active option');
    },
  },
  {
    name: 'shadow root: closing a fold and removing a tag keep focus inside one',
    fixture: 'ui-shadow-fixture',
    async run(page) {
      const at = () => page.evaluate(() => window.shadow.activeElement?.closest('summary, .fs-tag')?.textContent.trim());
      await page.locator('summary', { hasText: 'Product' }).click();
      await page.getByRole('link', { name: 'Features' }).focus();
      await page.keyboard.press('Enter');
      await settle(page);
      assert.equal(await at(), 'Product', 'focus did not go back to the button of the fold');
      // An app moves the focus on its own when the page turns, here to a button outside the shadow root.
      await page.keyboard.press('Enter');
      await page.getByRole('link', { name: 'Elsewhere' }).focus();
      await page.keyboard.press('Enter');
      await settle(page);
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Outside', 'the fold took the focus back from the app');
      await page.locator('.fs-tag', { hasText: 'one' }).getByRole('button').focus();
      await page.keyboard.press('Enter');
      await settle(page);
      assert.equal(await at(), 'two', 'focus did not go on to the next tag');
    },
  },
];
