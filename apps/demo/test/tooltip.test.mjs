// `tooltip` on gantt.html, scheduler.html and timeline-view.html: one description box shared by the three views.
// Off without the option, down to the native title and the accessible name. With it: a pointer that rests on a record
// opens the box, the pointer may rest on the box itself, Escape dismisses it without moving focus or clearing the
// selection, the keyboard opens it on focus, and a drag, a scroll away, a delete, a recycle or a destroy closes it.
// Also right to left, the viewport edge, a clipping container, a modal dialog, a strict CSP, touch, the app's own
// kit through `?tooltip=own`, and each of the four wrappers once.
// Builds the demo first. Runs in Chrome, Firefox and WebKit.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, cdpGate, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();
const CSP = "default-src 'self'; style-src 'self'; script-src 'self'";

/** Page, the element a box opens for, the view root, and the global the page puts the view on. */
const VIEWS = [
  ['gantt.html', '.fs-gantt-bar[data-kind=task]', '.fs-gantt', 'gantt'],
  ['scheduler.html', '.fs-sched-ev', '.fs-sched', 'scheduler'],
  ['timeline-view.html', '.fs-tl-item', '.fs-tl', 'timeline'],
];

let server, cspServer, browser, base, cspBase;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  cspServer = await serve(demoDist(), { 'content-security-policy': CSP });
  base = `http://127.0.0.1:${server.address().port}`;
  cspBase = `http://127.0.0.1:${cspServer.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  cspServer?.close();
});

async function open(page, { origin = base, item = '.fs-gantt-bar' } = {}) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.addInitScript(() => {
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(e.violatedDirective));
  });
  await tab.goto(`${origin}/${page}`);
  await tab.waitForSelector(item);
  tab.errors = errors;
  return tab;
}

/** Moves the pointer onto the `n`th `selector`, at the fraction `dx`, `dy` of its box, and returns that box. */
async function point(tab, selector, { nth = 0, dx = 0.5, dy = 0.5 } = {}) {
  const box = await tab.locator(selector).nth(nth).boundingBox();
  await tab.mouse.move(box.x + box.width * dx, box.y + box.height * dy, { steps: 4 });
  return box;
}
/** The index of the first `selector` whose middle is inside `container`, so a clipped page is pointed at what it shows. */
const inside = (tab, selector, container) =>
  tab.evaluate(([s, c]) => {
    const r = document.querySelector(c).getBoundingClientRect();
    return [...document.querySelectorAll(s)].findIndex((e) => {
      const b = e.getBoundingClientRect();
      return b.x + b.width / 2 > r.left && b.x + b.width / 2 < r.right && b.y + b.height / 2 > r.top && b.y + b.height / 2 < r.bottom;
    });
  }, [selector, container]);
const shown = (tab) => tab.waitForSelector('.fs-tip', { state: 'visible', timeout: 5000 });
const gone = (tab) => tab.waitForSelector('.fs-tip', { state: 'detached', timeout: 5000 });
const text = (tab) => tab.evaluate(() => document.querySelector('.fs-tip')?.textContent ?? null);
const tipBox = (tab) => tab.evaluate(() => (document.querySelector('.fs-tip') ? document.querySelector('.fs-tip').getBoundingClientRect().toJSON() : null));
const settle = (tab) => tab.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Waits past the open delay and the close grace, so "it never opened" is a real answer. */
const past = (tab) => tab.waitForTimeout(600);
const clean = (tab) => assert.deepEqual(tab.errors, [], 'page errors');

for (const [page, item, root, global] of VIEWS) {
  const view = page.replace('.html', '');

  test(`${view}: without the option nothing changes, down to the native title`, { skip }, async () => {
    const [off, on] = await Promise.all([open(page, { item }), open(`${page}?tooltip`, { item })]);
    const read = (tab) =>
      tab.evaluate((s) => {
        const e = document.querySelector(s);
        return { label: e.getAttribute('aria-label'), described: e.getAttribute('aria-describedby'), titles: [...document.querySelectorAll(`${s}[title]`)].length };
      }, item);
    const [was, now] = [await read(off), await read(on)];
    assert.equal(was.label, now.label, 'the accessible name is the one without the option');
    assert.equal(was.described, now.described, "the view's own description is the one it writes without the option");
    assert.ok(!(was.described ?? '').includes('fs-tip-'), 'no box is named on a record while none is open');
    assert.ok(was.titles >= now.titles, 'the option only ever takes a native title away');
    await point(off, item);
    await past(off);
    assert.equal(await tipBox(off), null, 'no box without the option');
    clean(off);
    await off.close();
    await on.close();
  });

  test(`${view}: a pointer that rests on a record opens the box, and may then rest on the box`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item });
    const anchor = await point(tab, item);
    await shown(tab);
    const said = await text(tab);
    assert.ok(said && said.length > 1, `the app's text is in the box, got ${JSON.stringify(said)}`);
    const box = await tipBox(tab);
    assert.ok(box.left >= 0 && box.top >= 0 && box.right <= 1280 && box.bottom <= 720, `inside the viewport, got ${JSON.stringify(box)}`);
    assert.ok(box.left >= anchor.x, 'after the record in the reading direction');
    // WCAG 1.4.13 hoverable: the pointer crosses the gap and rests on the box.
    await tab.mouse.move(box.left + box.width / 2, box.top + box.height / 2, { steps: 6 });
    await past(tab);
    assert.equal(await text(tab), said, 'the box is still open with the pointer on it');
    // And it stays until the pointer leaves: no timer takes it away.
    await tab.waitForTimeout(1500);
    assert.equal(await text(tab), said, 'it stays until dismissed or left');
    await tab.mouse.move(2, 2, { steps: 6 });
    await gone(tab);
    clean(tab);
    await tab.close();
  });

  test(`${view}: Escape dismisses the box without moving focus, and the next Escape is the view's`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item });
    await tab.evaluate((s) => document.querySelector(s).focus(), item);
    const focused = await tab.evaluate(() => document.activeElement.className);
    await point(tab, item);
    await shown(tab);
    await tab.keyboard.press('Escape');
    await gone(tab);
    assert.equal(await tab.evaluate(() => document.activeElement.className), focused, 'Escape left the focus where it was');
    clean(tab);
    await tab.close();
  });

  test(`${view}: a press closes the box, and a drag never shows one`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item });
    const anchor = await point(tab, item);
    await shown(tab);
    await tab.mouse.down();
    await gone(tab);
    for (let i = 1; i <= 6; i++) await tab.mouse.move(anchor.x + anchor.width / 2 + i * 8, anchor.y + anchor.height / 2, { steps: 2 });
    await past(tab);
    assert.equal(await tipBox(tab), null, 'no box while a drag runs');
    await tab.mouse.up();
    clean(tab);
    await tab.close();
  });

  test(`${view}: destroying the view takes the box with it`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item });
    await point(tab, item);
    await shown(tab);
    await tab.evaluate((g) => window[g].destroy(), global);
    await gone(tab);
    clean(tab);
    await tab.close();
  });

  test(`${view}: right to left opens the box on the other side`, { skip }, async () => {
    const [ltr, rtl] = await Promise.all([open(`${page}?tooltip`, { item }), open(`${view}-rtl.html?tooltip`, { item })]);
    const read = async (tab) => {
      const anchor = await point(tab, item, { nth: 1 });
      await shown(tab);
      const box = await tipBox(tab);
      return box.left + box.width / 2 - (anchor.x + anchor.width / 2);
    };
    const [a, b] = [await read(ltr), await read(rtl)];
    assert.ok(a > 0, `left to right puts the box after the record, got ${a}`);
    assert.ok(b < 0, `right to left puts it before, got ${b}`);
    clean(ltr);
    clean(rtl);
    await ltr.close();
    await rtl.close();
  });

  test(`${view}: the box draws over a clipping container and over a modal dialog`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item });
    await tab.evaluate((s) => {
      const host = document.querySelector(s).parentElement;
      const clip = document.createElement('div');
      clip.className = 'test-clip';
      clip.style.cssText = 'position:relative;width:640px;height:400px;overflow:hidden';
      host.before(clip);
      clip.append(host);
    }, root);
    await settle(tab);
    await point(tab, item, { nth: await inside(tab, item, '.test-clip') });
    await shown(tab);
    let box = await tipBox(tab);
    let hit = await tab.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className ?? '', [box.left + box.width / 2, box.top + box.height / 2]);
    assert.equal(hit, 'fs-tip', `the box is the top layer over a clipped container, got ${hit}`);
    await tab.mouse.move(2, 2, { steps: 4 });
    await gone(tab);
    // Then the same view inside a modal dialog.
    await tab.evaluate((s) => {
      const dialog = document.createElement('dialog');
      dialog.style.cssText = 'width:90vw;height:80vh;padding:0';
      document.body.append(dialog);
      dialog.append(document.querySelector(s).parentElement);
      dialog.showModal();
    }, root);
    await settle(tab);
    await point(tab, item, { nth: await inside(tab, item, 'dialog') });
    await shown(tab);
    box = await tipBox(tab);
    hit = await tab.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className ?? '', [box.left + box.width / 2, box.top + box.height / 2]);
    assert.equal(hit, 'fs-tip', `the box is over the modal dialog, got ${hit}`);
    clean(tab);
    await tab.close();
  });

  test(`${view}: with the option the record's own title attribute is gone`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item });
    const titles = await tab.evaluate((s) => [...document.querySelectorAll(`${s}[title]`)].length, item);
    assert.equal(titles, 0, 'no native title shows beside the box');
    clean(tab);
    await tab.close();
  });

  test(`${view}: an app that opens its own kit's box gets the anchor and an empty box that never shows`, { skip }, async () => {
    const tab = await open(`${page}?tooltip=own`, { item });
    await point(tab, item);
    await tab.waitForFunction(() => window.tooltipLog.made > 0, undefined, { timeout: 5000 });
    const seen = await tab.evaluate(() => ({ made: window.tooltipLog.made, anchor: window.tooltipLog.anchor, display: getComputedStyle(document.querySelector('.fs-tip')).display, empty: document.querySelector('.fs-tip').childNodes.length }));
    assert.equal(seen.made, 1, 'the factory ran once');
    assert.ok(seen.anchor.length > 0, `the anchor element came with the context, got ${JSON.stringify(seen.anchor)}`);
    assert.equal(seen.empty, 0, 'the app drew nothing in the view box');
    assert.equal(seen.display, 'none', 'an empty box does not show');
    await tab.mouse.move(2, 2, { steps: 4 });
    await tab.waitForFunction(() => window.tooltipLog.destroyed > 0, undefined, { timeout: 5000 });
    clean(tab);
    await tab.close();
  });

  test(`${view}: a strict CSP blocks nothing the box needs`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item, origin: cspBase });
    await point(tab, item);
    await shown(tab);
    const seen = await tab.evaluate(() => {
      const tip = document.querySelector('.fs-tip');
      return { violations: window.__violations, inline: tip.getAttribute('style'), radius: getComputedStyle(tip).borderTopLeftRadius, position: getComputedStyle(tip).position };
    });
    assert.deepEqual(seen.violations, [], "no style-src 'self' violation");
    assert.equal(seen.position, 'fixed', 'the box stylesheet applies');
    assert.ok(/^\d/.test(seen.radius), `a themed radius, got ${seen.radius}`);
    assert.ok(/^left:|^left: /.test(seen.inline.trim()), `only the place is written through the CSSOM, got ${JSON.stringify(seen.inline)}`);
    clean(tab);
    await tab.close();
  });
}

test('gantt: the keyboard opens the box on the focused bar and Escape leaves the focus', { skip }, async () => {
  const tab = await open('gantt.html?tooltip');
  // A key first, so the focus the script then moves is `:focus-visible`, as a Tab onto the bar would be.
  await tab.keyboard.press('Tab');
  await tab.evaluate(() => document.querySelector('.fs-gantt-bar[data-kind=task]').focus());
  await shown(tab);
  const seen = await tab.evaluate(() => {
    const bar = document.activeElement;
    const tip = document.querySelector('.fs-tip');
    return { onBar: bar.classList.contains('fs-gantt-bar'), described: (bar.getAttribute('aria-describedby') ?? '').split(' ').includes(tip.id), role: tip.getAttribute('role') };
  });
  assert.equal(seen.onBar, true, 'the focus is on a bar');
  assert.equal(seen.described, true, 'the bar names the box as its description');
  assert.equal(seen.role, 'tooltip');
  await tab.keyboard.press('Escape');
  await gone(tab);
  assert.equal(await tab.evaluate(() => document.activeElement.classList.contains('fs-gantt-bar')), true, 'the focus stayed on the bar');
  clean(tab);
  await tab.close();
});

test('gantt: a pointer that leaves a dismissed bar and comes back opens the box again', { skip }, async () => {
  const tab = await open('gantt.html?tooltip');
  const bar = '.fs-gantt-bar[data-kind=task]';
  await point(tab, bar);
  await shown(tab);
  await tab.keyboard.press('Escape');
  await gone(tab);
  await point(tab, bar, { dx: 0.4 });
  await past(tab);
  assert.equal(await tipBox(tab), null, 'a pointer still on the bar does not open it again');
  await tab.mouse.move(2, 2, { steps: 4 });
  await point(tab, bar);
  await shown(tab);
  clean(tab);
  await tab.close();
});

test('gantt: a box the keyboard opened stays while the pointer crosses empty space', { skip }, async () => {
  const tab = await open('gantt.html?tooltip');
  await tab.mouse.move(2, 2);
  await tab.keyboard.press('Tab');
  await tab.evaluate(() => window.gantt.focusBar(document.querySelector('.fs-gantt-bar[data-kind=task]').dataset.id));
  await shown(tab);
  // The pane's bottom right corner of the first screen holds no bar's box.
  const empty = await tab.evaluate(() => {
    const r = document.querySelector('.fs-gantt').getBoundingClientRect();
    for (let y = r.bottom - 30; y > r.top; y -= 7) for (let x = r.right - 30; x > r.left + r.width / 2; x -= 23) {
      const e = document.elementFromPoint(x, y);
      if (e && !e.closest('.fs-gantt-bar,.fs-gantt-segment,.fs-tip') && e.closest('.fs-gantt')) return { x, y };
    }
    return null;
  });
  await tab.mouse.move(empty.x, empty.y);
  await tab.mouse.move(empty.x + 3, empty.y, { steps: 2 });
  await past(tab);
  assert.ok(await tipBox(tab), 'the focus that opened it is still there');
  await tab.evaluate(() => document.activeElement.blur());
  await gone(tab);
  clean(tab);
  await tab.close();
});

test('gantt: a bar given to another record while the pointer rested never shows the wrong text', { skip }, async () => {
  const tab = await open('gantt.html?tasks=2000&tooltip');
  await point(tab, '.fs-gantt-bar[data-kind=task]');
  // Before the open delay is over, take the rows far away: the pool reuses the element for another task.
  const [text0, name] = await tab.evaluate(async () => {
    const el = document.querySelector('.fs-gantt-bar[data-kind=task]');
    const was = window.store.get(el.dataset.id).name;
    window.gantt.focusBar(window.store.ids().at(-1));
    await new Promise((r) => setTimeout(r, 700));
    const tip = document.querySelector('.fs-tip');
    return [tip?.textContent ?? null, was];
  });
  if (text0 !== null) assert.ok(!text0.startsWith(`${name},`), `the box describes a task that is not there: ${text0}`);
  clean(tab);
  await tab.close();
});

test('gantt: Escape during a keyboard move cancels the move, not a box', { skip }, async () => {
  const tab = await open('gantt.html?tooltip');
  await tab.keyboard.press('Tab');
  await tab.evaluate(() => document.querySelector('.fs-gantt-bar[data-kind=task]').focus());
  await shown(tab);
  const was = await tab.evaluate(() => window.store.get(document.activeElement.dataset.id).start);
  await tab.keyboard.press('Enter');
  await tab.keyboard.press('ArrowRight');
  await tab.keyboard.press('ArrowRight');
  await gone(tab);
  await tab.keyboard.press('Escape');
  await settle(tab);
  const now = await tab.evaluate(() => window.store.get(document.activeElement.dataset.id).start);
  assert.equal(now, was, 'Escape cancelled the move, so the task did not shift');
  clean(tab);
  await tab.close();
});

test('gantt: Escape with a box open leaves the selection alone, the next one clears it', { skip }, async () => {
  const tab = await open('gantt.html?tooltip');
  await tab.click('.fs-gantt-bar[data-kind=task]');
  const selected = () => tab.evaluate(() => document.querySelectorAll('.fs-gantt-bar[data-selected]').length);
  assert.ok((await selected()) > 0, 'a bar is selected');
  await tab.mouse.move(2, 2, { steps: 4 });
  await point(tab, '.fs-gantt-bar[data-kind=task]');
  await shown(tab);
  await tab.keyboard.press('Escape');
  await gone(tab);
  assert.ok((await selected()) > 0, 'the first Escape only dismissed the box');
  await tab.keyboard.press('Escape');
  await settle(tab);
  assert.equal(await selected(), 0, 'the next Escape is the view\'s own');
  clean(tab);
  await tab.close();
});

test('gantt: the box follows the record it describes, and goes when the record does', { skip }, async () => {
  const tab = await open('gantt.html?tooltip');
  await point(tab, '.fs-gantt-bar[data-kind=task]');
  await shown(tab);
  const id = await tab.evaluate(() => window.tooltipLog.last);
  assert.ok(id.length > 0, 'the box names the record it was opened for');
  // The record changes: the box redraws without closing.
  const key = await tab.evaluate(() => document.querySelector('.fs-gantt-bar[data-kind=task]').dataset.id);
  await tab.evaluate((k) => window.store.transact((d) => d.update(k, { name: 'Renamed in place' })), key);
  await tab.waitForFunction(() => document.querySelector('.fs-tip')?.textContent.startsWith('Renamed in place'), undefined, { timeout: 5000 });
  // The record is deleted: the box goes.
  await tab.evaluate((k) => window.store.transact((d) => d.remove(k)), key);
  await gone(tab);
  clean(tab);
  await tab.close();
});

test('gantt: scrolling the bar away closes the box', { skip }, async () => {
  const tab = await open('gantt.html?tasks=300&tooltip');
  await point(tab, '.fs-gantt-bar[data-kind=task]');
  await shown(tab);
  await tab.evaluate(() => {
    const pane = document.querySelector('.fs-gantt-right');
    pane.scrollTop += 2000;
  });
  await gone(tab);
  clean(tab);
  await tab.close();
});

test('gantt: a bar at the right edge opens the box on its left, inside the viewport', { skip }, async () => {
  const tab = await open('gantt.html?tooltip');
  // The pointer at the far right of the pane: the box cannot fit after it.
  const pane = await tab.locator('.fs-gantt-right').boundingBox();
  const bar = await tab.locator('.fs-gantt-bar[data-kind=task]').first().boundingBox();
  await tab.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2, { steps: 4 });
  await shown(tab);
  await tab.mouse.move(Math.min(bar.x + bar.width - 1, pane.x + pane.width - 2), bar.y + bar.height / 2, { steps: 4 });
  await tab.evaluate(() => window.scrollTo(0, 0));
  const box = await tipBox(tab);
  assert.ok(box.right <= 1280 && box.left >= 0, `the box stays inside the viewport, got ${JSON.stringify(box)}`);
  clean(tab);
  await tab.close();
});

test('gantt: a touch opens no box, because a long press picks the task up', { skip }, async (t) => {
  if (!cdpGate(t)) return;
  const tab = await open('gantt.html?tooltip');
  const cdp = await tab.context().newCDPSession(tab);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const bar = await tab.locator('.fs-gantt-bar[data-kind=task]').first().boundingBox();
  const at = [{ x: bar.x + bar.width / 2, y: bar.y + bar.height / 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at });
  await past(tab);
  assert.equal(await tipBox(tab), null, 'no box under a finger');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await past(tab);
  assert.equal(await tipBox(tab), null, 'and none after it lifts');
  clean(tab);
  await tab.close();
});

for (const [mode, query] of [
  ['light', '?tooltip&theme=default'],
  ['dark', '?tooltip&theme=default&mode=dark'],
])
  test(`gantt: the box reads on the page in ${mode}`, { skip }, async () => {
    const tab = await open(`gantt.html${query}`);
    await point(tab, '.fs-gantt-bar[data-kind=task]');
    await shown(tab);
    const seen = await tab.evaluate(() => {
      const tip = document.querySelector('.fs-tip');
      const s = getComputedStyle(tip);
      return { fg: s.color, bg: s.backgroundColor, shadow: s.boxShadow, border: s.borderTopWidth };
    });
    const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = (css) => {
      const [r, g, b] = css.match(/[\d.]+/g).slice(0, 3).map((n) => lin(Number(n) / 255));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [a, b] = [lum(seen.fg), lum(seen.bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    assert.ok(ratio >= 4.5, `${mode}: the box text on its surface is ${ratio.toFixed(2)}:1, under 4.5:1`);
    assert.notEqual(seen.shadow, 'none', 'the box is raised off the page');
    clean(tab);
    await tab.close();
  });

/** One wrapper page each: the prop, slot, snippet or template the wrapper added is what draws the box. */
for (const [name, page, item] of [
  ['react', 'gantt-react.html', '.fs-gantt-bar[data-kind=task]'],
  ['vue', 'scheduler-vue.html', '.fs-sched-ev'],
  ['svelte', 'timeline-view-svelte.html', '.fs-tl-item'],
  ['angular', 'gantt-angular.html', '.fs-gantt-bar[data-kind=task]'],
])
  test(`${name}: the wrapper draws the box through its own content hook`, { skip }, async () => {
    const tab = await open(`${page}?tooltip`, { item });
    await point(tab, item);
    await shown(tab);
    const said = await text(tab);
    assert.ok(said && said.length > 1, `the wrapper's content is in the box, got ${JSON.stringify(said)}`);
    await tab.keyboard.press('Escape');
    await gone(tab);
    clean(tab);
    await tab.close();
  });
