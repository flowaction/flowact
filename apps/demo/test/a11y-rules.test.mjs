// Rules of WCAG 2.2 that hold for a whole page, asked of every view and of every page of the basic UI kit: 1.3.2 (page
// order), 1.3.4 (orientation), 1.4.1 (color), 2.2.2 (a view left alone), 2.4.11 (covered focus), 2.5.2 (a press let go elsewhere),
// 3.2.1 (focus) and 3.2.2 (a new value). What a test lets through by name is a fault or a limit that
// docs/accessibility-conformance.md states. The wrappers of a view draw the same elements, so a view runs on its plain
// page. The kit has code of its own in each framework, so what a person does there runs in all four, and what is only
// drawn runs in React, because the four share one stylesheet. Needs Chrome (CHROME_PATH or the macOS default).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserName, browserSkip, launch, relaunching } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { resolvePreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { demoDist } from './demo-dist.mjs';
import { settle } from './ui-basics-page.mjs';

// One browser answers these: they ask what the code does, and the other files run the same controls in all three.
const skip = browserSkip() || (browserName() !== 'chromium' && 'asked in Chrome only');
const VIEWS = ['grid', 'grid-range', 'grid-pivot-panel', 'grid-filter-panel', 'grid-column-panel?plain', 'gantt', 'scheduler', 'scheduler?view=month', 'scheduler?view=agenda', 'scheduler?view=resource-week&resources=12', 'kanban', 'timeline-view', 'graph', 'chart', 'chart-plot', 'chart-plot-zoom', 'time-editor', 'work-calendar'];
const KIT = ['ui-basics', 'ui-parts', 'ui-choices', 'ui-inputs', 'ui-fields', 'ui-select', 'ui-overlays', 'ui-display', 'ui-feedback', 'ui-links', 'ui-shell', 'ui-times', 'ui-chat', 'ui-entry'];
const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular'];
const WIDE = { width: 1280, height: 800 };
const SMALL = { width: 640, height: 400 };
const PHONE = { width: 390, height: 844 };

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await relaunching(launch);
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(name, viewport = WIDE) {
  const page = await browser.newPage({ viewport, locale: 'en-US', timezoneId: 'UTC' });
  await page.addInitScript(inPage);
  const [file, query] = name.split('?');
  page.windows = 0;
  page.context().on('page', () => page.windows++);
  await page.goto(`${base}/${file}.html${query ? `?${query}` : ''}`);
  await page.waitForFunction(() => document.querySelector('[class*="fs-"]')?.checkVisibility());
  await settle(page);
  return page;
}
/** Runs `run` on the page in each framework, and names the framework in what it finds. */
async function everywhere(name, run) {
  const all = FRAMEWORKS.map(async (fw) => {
    const page = await open(`${name}-${fw}`);
    const found = await run(page);
    await page.close();
    return found.map((one) => `${fw}: ${one}`);
  });
  return (await Promise.all(all)).flat();
}

/** Helpers the pages use. Runs in the page. */
function inPage() {
  const ids = new WeakMap();
  let last = 0;
  const shown = (el) => el.checkVisibility({ visibilityProperty: true });
  const name = (el) => `${el.getAttribute('role') ?? el.localName} "${(el.getAttribute('aria-label') ?? el.textContent).trim().replace(/\s+/g, ' ').slice(0, 50)}"`;
  const active = () => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  };
  /** The modal windows and the address: with the focus, what a change of context can be. */
  const context = () => `${location.href} ${[...document.querySelectorAll('dialog:modal,[aria-modal=true]')].filter(shown).length} modal`;
  const CONTROLS = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=combobox],[role=checkbox],[role=switch],[role=radio],[role=tab],[role=menuitem],[role=gridcell],[role=listitem],[role=treeitem]';
  window.rules = {
    shown,
    name,
    active,
    context,
    CONTROLS,
    /** What has the focus now, and what lies over every part of it that could be seen. */
    focus() {
      const el = active();
      if (!ids.has(el)) ids.set(el, ++last);
      const drawn = document.getElementById(el.getAttribute('aria-activedescendant')) ?? el;
      const box = drawn.getBoundingClientRect();
      // A part that lets presses through is still drawn on top, so it takes them while it is looked for.
      const style = drawn.getAttribute('style');
      if (getComputedStyle(drawn).pointerEvents === 'none') drawn.style.pointerEvents = 'auto';
      let seen = false;
      let over = null;
      for (let i = 0; i < 49; i++) {
        const hit = document.elementFromPoint(box.left + (box.width * ((i % 7) + 0.5)) / 7, box.top + (box.height * (Math.floor(i / 7) + 0.5)) / 7);
        if (!hit) continue;
        if (drawn.contains(hit) || hit.contains(drawn) || [...(drawn.labels ?? [])].some((label) => label.contains(hit))) seen = true;
        else over ??= name(hit);
      }
      if (drawn.getAttribute('style') !== style) style === null ? drawn.removeAttribute('style') : drawn.setAttribute('style', style);
      return { id: `${ids.get(el)} ${name(el)}`, el: ids.get(el), none: el === document.body, name: name(drawn), kind: `${el.getAttribute('role')} ${el.className}`, context: context(), covered: seen ? null : over };
    },
    /** Every value and state the page shows, without what a pointer over a list only marks. */
    values() {
      const out = [context()];
      for (const el of document.querySelectorAll('*')) {
        if (!shown(el)) continue;
        if (el.matches('input,select,textarea')) out.push(`${name(el)} is ${el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value}`);
        for (const key of ['aria-checked', 'aria-pressed', 'aria-valuenow', 'aria-expanded', 'aria-current', 'aria-sort', 'aria-selected']) if (el.hasAttribute(key) && !el.matches('[role=option]')) out.push(`${name(el)} ${key} ${el.getAttribute(key)}`);
      }
      return out;
    },
  };
}

/** Presses keys and looks at where the focus lands: it must be seen, stay there, and change no context. */
async function watcher(page) {
  const found = new Set();
  // An arrow the view leaves to the browser scrolls for a while, so this waits for three frames that look the same.
  const frames = () =>
    page.evaluate(async () => {
      for (let same = 0, was = '', i = 0; same < 3 && i < 90; i++) {
        await new Promise(requestAnimationFrame);
        const { x, y } = rules.active().getBoundingClientRect();
        same = was === `${x} ${y}` ? same + 1 : 0;
        was = `${x} ${y}`;
      }
    });
  const start = await page.evaluate(() => rules.context());
  let at = await page.evaluate(() => rules.focus());
  const look = async (key) => {
    await page.keyboard.press(key);
    const landed = await page.evaluate(() => rules.focus());
    await frames();
    const now = await page.evaluate(() => rules.focus());
    // A row that stands in for one on its way gives its place to that row, and the grid keeps the focus of a row that a
    // scroll takes out of the page.
    if (landed.el !== now.el && !landed.name.includes('"Loading…') && !/^(tree)?grid /.test(now.kind)) found.add(`${landed.name} gives the focus to ${now.name}`);
    if (now.context !== start) found.add(`${now.name} changes ${start} to ${now.context}`);
    if (now.id !== at.id && !now.none && now.covered) found.add(`${now.name} is under ${now.covered} after ${key}`);
    const moved = now.el !== at.el;
    at = now;
    return moved;
  };
  return { look, found, at: () => at };
}

/** Walks the page by Tab, and by the arrow keys inside what takes them. */
async function walk(page, arrows) {
  const { look, found, at } = await watcher(page);
  let first;
  const walked = new Set();
  for (let stop = 0; stop < 120; stop++) {
    const moved = await look('Tab');
    if (at().none || (moved && at().el === first)) break;
    first ??= at().el;
    if (!arrows || walked.has(at().kind) || /^(input|select|textarea|a) /.test(at().name)) continue;
    walked.add(at().kind);
    for (const [key, times] of [['ArrowDown', 20], ['ArrowRight', 10], ['ArrowUp', 25], ['ArrowLeft', 12], ['End', 1], ['Home', 1]]) for (let i = 0; i < times; i++) await look(key);
  }
  if (page.windows) found.add(`${page.windows} windows opened`);
  return [...found];
}

for (const name of VIEWS)
  test(`${name}: focus changes no context, and nothing covers what has it`, { skip }, async () => {
    for (const viewport of [WIDE, SMALL]) {
      const page = await open(name, viewport);
      assert.deepEqual(await walk(page, true), [], `at ${viewport.width} by ${viewport.height}`);
      await page.close();
    }
  });
for (const name of KIT)
  test(`${name}: focus changes no context, and nothing covers what has it`, { skip }, async () => {
    assert.deepEqual(await everywhere(name, (page) => walk(page, false)), []);
  });

/**
 * Presses each kind of control, moves off it and lets go. Nothing may have changed once Escape closed what opened.
 * A record that a drag moves gets its Escape before the release, which is how a drag is given up. Handles and sliders
 * are left out: there the way from the press to the release is the input. So are native selects, which the browser opens.
 */
const DRAGGED = '.fs-sched-ev,.fs-gantt-bar,.fs-tl-item,.fs-tl-ud,.fs-kb-card,.fs-graph-node';
async function pressAndLeave(page) {
  const found = [];
  const count = await page.evaluate(() => {
    const kinds = {};
    window.parts = [...document.querySelectorAll(rules.CONTROLS)].filter((el) => {
      const box = el.getBoundingClientRect();
      if (!rules.shown(el) || box.width < 4 || el.matches(':disabled,[aria-disabled=true]') || /^(Move|Resize) /.test(el.getAttribute('aria-label') ?? '')) return false;
      const kind = `${el.className} ${el.getAttribute('role')} ${el.type} ${el.getAttribute('data-variant')} ${/increase/i.test(el.ariaLabel)}`;
      return (kinds[kind] = (kinds[kind] ?? 0) + 1) < 2;
    });
    window.writes = 0;
    window.store?.subscribe?.((tx) => void (tx.origin !== 'load' && window.writes++));
    return window.parts.length;
  });
  for (let i = 0; i < count; i++) {
    const at = await page.evaluate(([i, dragged]) => {
      const el = window.parts[i];
      if (!el.isConnected) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const box = el.getBoundingClientRect();
      const [x, y] = [box.left + Math.min(box.width / 2, 100), box.top + box.height / 2];
      const hit = document.elementFromPoint(x, y);
      return hit && el.contains(hit) && !hit.closest('select') ? { x, y, name: rules.name(el), dragged: !!hit.closest(dragged) } : null;
    }, [i, DRAGGED]);
    if (!at) continue;
    await settle(page);
    const before = await page.evaluate(() => rules.values());
    const writes = await page.evaluate(() => window.writes);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await settle(page);
    await page.mouse.move(1, 1, { steps: 3 });
    if (at.dragged) await page.keyboard.press('Escape');
    await page.mouse.up();
    if (!at.dragged) await page.keyboard.press('Escape');
    await settle(page);
    const after = new Set(await page.evaluate(() => rules.values()));
    const gone = before.filter((one) => !after.has(one));
    if (gone.length) found.push(`${at.name}: no longer ${gone.slice(0, 2).join(', ')}`);
    if ((await page.evaluate(() => window.writes)) !== writes) found.push(`${at.name}: writes a record`);
  }
  if (page.windows) found.push(`${page.windows} windows opened`);
  return found;
}
for (const name of VIEWS)
  test(`${name}: a press that is let go elsewhere changes nothing once Escape is pressed`, { skip }, async () => {
    const page = await open(name);
    assert.deepEqual(await pressAndLeave(page), []);
    await page.close();
  });
/** The buttons of a number field step as they are pressed, and go on while they are held. */
const STEPS_ON_PRESS = /: button "(Increase|Decrease)": no longer input /;
for (const name of KIT)
  test(`${name}: a press that is let go elsewhere changes nothing once Escape is pressed`, { skip }, async () => {
    assert.deepEqual((await everywhere(name, pressAndLeave)).filter((one) => !STEPS_ON_PRESS.test(one)), []);
  });

/** Gives each control of a form another value, as a person does, and looks for a new place, window or focus. */
async function change(page) {
  const found = [];
  const count = await page.evaluate(() => {
    window.parts = [...document.querySelectorAll('input:not([type=hidden],[type=file]),select,textarea,[role=checkbox],[role=switch],[role=radio],[role=slider],[role=combobox]')].filter((el) => rules.shown(el) && !el.matches(':disabled,[readonly],[aria-disabled=true],[tabindex="-1"]') && el.getBoundingClientRect().width > 3);
    return window.parts.length;
  });
  let changed = 0;
  for (let i = 0; i < count; i++) {
    const part = await page.evaluateHandle((i) => window.parts[i], i);
    const start = await part.evaluate((el) => {
      if (!el.isConnected) return null;
      el.focus();
      return rules.active() === el ? { kind: el.closest('.fs-command') ? 'search' : (el.getAttribute('role') ?? el.type), name: rules.name(el), context: rules.context(), value: JSON.stringify(rules.values()) } : null;
    });
    if (!start) continue;
    if (/checkbox|switch/.test(start.kind)) await page.keyboard.press('Space');
    else if (/radio|slider|range|number|select/.test(start.kind)) await page.keyboard.press('ArrowDown');
    // A command list runs what Enter is pressed on, so there the typing alone is the input.
    else if (start.kind === 'combobox') for (const key of ['ArrowDown', 'ArrowDown', 'Enter']) (await settle(page), await page.keyboard.press(key));
    else await page.keyboard.type('12');
    await settle(page);
    const end = await part.evaluate((el) => ({ here: el.contains(rules.active()) || !el.isConnected, now: rules.name(rules.active()), group: [el.closest('[role=group],[role=radiogroup],.fs-segments'), document.getElementById(el.getAttribute('aria-controls'))].some((box) => box?.contains(rules.active())) || (el.type === 'radio' && el.name === rules.active().name), context: rules.context(), value: JSON.stringify(rules.values()) }));
    if (end.value !== start.value) changed++;
    if (end.context !== start.context) found.push(`${start.name} changes ${start.context} to ${end.context}`);
    // The parts of one date, one set of radios and the list a picker opened are one control, and the focus goes on inside it.
    if (!end.here && !end.group) found.push(`${start.name} gives the focus to ${end.now}`);
    await page.keyboard.press('Escape');
  }
  if (page.windows) found.push(`${page.windows} windows opened`);
  if (count > 2 && changed < count / 3) found.push(`only ${changed} of ${count} controls took a value`);
  return found;
}
for (const name of VIEWS)
  test(`${name}: a new value in a control changes no context`, { skip }, async () => {
    const page = await open(name);
    assert.deepEqual(await change(page), []);
    await page.close();
  });
for (const name of KIT)
  test(`${name}: a new value in a control changes no context`, { skip }, async () => {
    assert.deepEqual(await everywhere(name, change), []);
  });

/** Boxes side by side or stacked whose order on screen is not their order in the page, where both hold text. */
const swapped = () => {
  const found = new Set();
  for (const box of document.querySelectorAll('body, body *')) {
    const { display, direction } = getComputedStyle(box);
    if (!/flex|grid/.test(display)) continue;
    const kids = [...box.children].filter((el) => rules.shown(el) && el.innerText?.trim() && !el.closest('[aria-hidden=true]') && !/absolute|fixed/.test(getComputedStyle(el).position));
    for (let i = 1; i < kids.length; i++) {
      const [a, b] = [kids[i - 1].getBoundingClientRect(), kids[i].getBoundingClientRect()];
      const beside = b.top < a.bottom - 1 && a.top < b.bottom - 1;
      if (b.bottom <= a.top + 1 || (beside && (direction === 'rtl' ? b.left >= a.right - 1 : b.right <= a.left + 1))) found.add(`${box.className}: ${kids[i].className} before ${kids[i - 1].className}`);
    }
  }
  return [...found];
};
/** Drawn the other way round on purpose: the time of an event on the far side, and who wrote a chat message. Each part says the same in either order. */
const EITHER_WAY = ['fs-evt: fs-evt-body before fs-evt-side', 'fs-message: fs-message-body before fs-message-avatar'];
for (const name of [...VIEWS, ...KIT])
  test(`${name}: the page order is the order on screen`, { skip }, async () => {
    for (const viewport of [WIDE, PHONE]) {
      const page = await open(name.startsWith('ui-') ? `${name}-react` : name, viewport);
      assert.deepEqual((await page.evaluate(swapped)).filter((one) => !EITHER_WAY.includes(one)), [], `at ${viewport.width} by ${viewport.height}`);
      await page.close();
    }
  });
for (const name of KIT)
  test(`${name}: what opens over the page keeps the order on screen and shows what has the focus`, { skip }, async () => {
    for (const viewport of [WIDE, SMALL]) {
      const page = await open(`${name}-react`, viewport);
      const all = new Set();
      const triggers = page.locator('[aria-haspopup]:visible,[role=combobox]:visible');
      const count = await triggers.count();
      let [tried, opened] = [0, 0];
      for (let i = 0; i < count; i++) {
        const trigger = triggers.nth(i);
        if (!(await trigger.isEnabled()) || (await trigger.evaluate((el) => !!el.closest('.fs-command') || el.localName === 'select'))) continue;
        await trigger.focus();
        await page.keyboard.press(await trigger.evaluate((el) => (el.localName === 'input' ? 'ArrowDown' : 'Enter')));
        await settle(page);
        tried++;
        if ((await trigger.getAttribute('aria-expanded')) === 'true' || (await page.evaluate(() => !rules.context().endsWith(' 0 modal')))) opened++;
        const order = await page.evaluate(swapped);
        const { look, found } = await watcher(page);
        for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'Tab', 'Tab']) await look(key);
        // Tab out of a picker closes it, which is the one change of windows here.
        for (const one of [...found, ...order]) if (!EITHER_WAY.includes(one) && !/ 1 modal to .* 0 modal$| 2 modal to .* 1 modal$/.test(one)) all.add(one);
        for (let n = 0; n < 2; n++) (await page.keyboard.press('Escape'), await settle(page));
      }
      assert.deepEqual([...all], [], `at ${viewport.width} by ${viewport.height}`);
      assert.ok(opened >= tried / 2, `${opened} of ${tried} opened`);
      await page.close();
    }
  });
for (const name of [...VIEWS, ...KIT])
  test(`${name}: an upright and a sideways screen show the same controls`, { skip }, async () => {
    // One pixel turns the screen, so a difference can only come from the orientation and not from the room there is.
    const [upright, sideways] = [{ width: 800, height: 801 }, { width: 801, height: 800 }];
    const page = await open(name.startsWith('ui-') ? `${name}-react` : name, upright);
    const look = () => page.evaluate(() => [...document.querySelectorAll('body, body > *')].map((el) => getComputedStyle(el).transform).concat([...document.querySelectorAll(rules.CONTROLS)].filter((el) => rules.shown(el) && !el.matches('.fs-graph-node')).map(rules.name)));
    const before = await look();
    await page.setViewportSize(sideways);
    assert.ok(await page.evaluate(() => matchMedia('(orientation: landscape)').matches));
    await settle(page);
    assert.deepEqual(await look(), before);
    await page.close();
  });

test('a view left alone moves nothing and draws nothing new for six seconds', { skip }, async () => {
  const found = await Promise.all(
    VIEWS.map(async (name) => {
      const page = await open(name);
      await page.waitForTimeout(1500);
      const moved = await page.evaluate(
        () =>
          new Promise((done) => {
            const seen = new Set();
            const watch = new MutationObserver((all) => all.forEach((one) => seen.add(`${one.target.className ?? one.target.nodeName} ${one.attributeName ?? one.type}`)));
            watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
            setTimeout(() => done([...seen, ...document.getAnimations().map((one) => `animation ${one.animationName}`)]), 6000);
          }),
      );
      await page.close();
      return moved.map((one) => `${name}: ${one}`);
    }),
  );
  assert.deepEqual(found.flat(), []);
});

/**
 * Marks that only differ in color are told apart by people who do not see that color when one is at least three times as
 * light as the other. So each state is turned off and on in place, and some of its pixels must change by that much:
 * those of a mark, a line, a knob that moves, or of a fill that is dark enough.
 */
async function byColorAlone(page, themes = [['', null]], seen = []) {
  const STATES = ['aria-checked', 'aria-pressed', 'aria-selected', 'aria-current', 'aria-invalid'];
  const found = new Map();
  const names = await page.evaluate(([states, seen]) => {
    const kinds = new Set(seen);
    window.parts = [];
    for (const state of states)
      for (const el of document.querySelectorAll(`[${state}]`)) {
        const kind = `${state} ${el.className} ${el.getAttribute('role')}`;
        if (['false', ''].includes(el.getAttribute(state)) || !rules.shown(el) || el.getBoundingClientRect().width <= 3 || el.matches(':disabled,[aria-disabled=true]') || kinds.has(kind)) continue;
        kinds.add(kind);
        window.parts.push({ el, state, kind });
      }
    return window.parts.map(({ kind }) => kind);
  }, [STATES, seen]);
  seen.push(...names);
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}' });
  for (let i = 0; i < names.length; i++)
    for (const [theme, tokens] of themes) {
      const { name, clip } = await page.evaluate(async ([i, tokens]) => {
        const part = window.parts[i];
        for (const [name, value] of Object.entries(tokens ?? {})) document.documentElement.style.setProperty(name, value);
        // What measures itself draws again at the new sizes first, and a legend makes its buttons anew.
        if (tokens) for (let n = 0; n < 2; n++) await new Promise(requestAnimationFrame);
        if (!part.el.isConnected) part.el = [...document.querySelectorAll(`[${part.state}]`)].find((el) => part.kind === `${part.state} ${el.className} ${el.getAttribute('role')}` && !['false', ''].includes(el.getAttribute(part.state)));
        part.el.scrollIntoView({ block: 'center', inline: 'center' });
        const box = part.el.getBoundingClientRect();
        return { name: `${part.state} of ${rules.name(part.el)} .${part.el.className}`, clip: { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(box.width + 12, 600), height: Math.min(box.height + 12, 200) } };
      }, [i, tokens]);
      const shot = async () => (await page.screenshot({ clip })).toString('base64');
      const weights = () => page.evaluate((i) => [window.parts[i].el, ...window.parts[i].el.querySelectorAll('*')].map((el) => Number(getComputedStyle(el).fontWeight)), i);
      const before = await weights();
      const on = await shot();
      await page.evaluate((i) => {
        const { el, state } = window.parts[i];
        window.was = [el.getAttribute(state), el.getAttribute('class')];
        for (const one of [...el.classList]) if (/^(is|in)-/.test(one)) el.classList.remove(one);
        state === 'aria-current' || state === 'aria-invalid' ? el.removeAttribute(state) : el.setAttribute(state, 'false');
      }, i);
      await settle(page);
      const off = await shot();
      const heavier = BY_WEIGHT.test(name) && (await weights()).some((weight, n) => before[n] > weight);
      const { most, far } = await page.evaluate(async ([i, shots]) => {
        const { el, state } = window.parts[i];
        el.setAttribute(state, window.was[0]);
        if (window.was[1] !== null) el.setAttribute('class', window.was[1]);
        const [a, b] = await Promise.all(shots.map(async (data) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d');
          canvas.drawImage(image, 0, 0);
          return canvas.getImageData(0, 0, image.width, image.height).data;
        }));
        const light = (d, i) => [0.2126, 0.7152, 0.0722].reduce((sum, share, k) => sum + share * ((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))(d[i + k] / 255), 0.05);
        let most = 0, far = 0;
        for (let i = 0; i < a.length; i += 4) {
          const [x, y] = [light(a, i), light(b, i)];
          const ratio = Math.max(x, y) / Math.min(x, y);
          most = Math.max(most, ratio);
          if (ratio >= 3) far++;
        }
        return { most, far };
      }, [i, [on, off]]);
      if (far < 8 && !heavier) found.set(name, [...(found.get(name) ?? []), `${theme} ${far} pixels, at most ${most.toFixed(2)} to 1`.trim()]);
    }
  return [...found].map(([name, why]) => `${name}: ${why.join('; ')}`);
}
/** Told outside the element that carries the state: by the filled stars, the bold title of a step, the text of an error, and a text that is no link. */
const TOLD_BESIDE = /aria-checked of radio ".* stars?"|aria-current of button .* \.fs-step-press$|aria-invalid of fieldset |aria-current of p /;
/** Today is told by a heavier number. How many pixels that changes goes by the digits of the day, so its weight is what counts. */
const BY_WEIGHT = /^aria-current of (td|columnheader|gridcell) /;
/** Opens a page with one record of a view chosen, and the focus off it so that its ring does not count as a mark. */
async function withChoice(name) {
  const page = await open(name.startsWith('ui-') ? `${name}-react` : name);
  const at = await page.evaluate(() => {
    const box = [...document.querySelectorAll('.fs-gantt-bar,.fs-sched-ev,.fs-tl-item,.fs-kb-card,.fs-graph-node,.fs-grid-body [role=gridcell]')].filter((el) => rules.shown(el)).map((el) => [el, el.getBoundingClientRect()]).find(([el, { x, y, width, height }]) => el.contains(document.elementFromPoint(x + width / 2, y + height / 2)))?.[1];
    return box && [box.x + box.width / 2, box.y + box.height / 2];
  });
  if (at) await page.mouse.click(...at);
  await page.mouse.move(1, 1);
  await page.evaluate(() => document.activeElement.blur());
  await settle(page);
  return page;
}
const faults = (found) => found.filter((one) => !TOLD_BESIDE.test(one.split(': ')[0]));
for (const name of [...VIEWS, ...KIT])
  test(`${name}: no state is told by color alone`, { skip }, async () => {
    const page = await withChoice(name);
    assert.deepEqual(faults(await byColorAlone(page)), []);
    await page.close();
  });
test('no state is told by color alone in any built-in preset, light and dark', { skip }, async () => {
  const themes = PRESETS.flatMap((preset) => ['light', 'dark'].map((mode) => [`${preset.name} ${mode}`, resolvePreset(preset, { mode })]));
  const found = await Promise.all([0, 1, 2, 3].map(async (share) => {
    const own = themes.filter((_, i) => i % 4 === share);
    // A kind of part is looked at on the first page that has it: the pages share one set of rules.
    const [found, seen] = [[], []];
    for (const name of [...VIEWS, ...KIT]) {
      const page = await withChoice(name);
      found.push(...faults(await byColorAlone(page, own, seen)).map((one) => `${name}: ${one}`));
      await page.close();
    }
    assert.ok(seen.length > 20, `${seen.length} kinds of part`);
    return found;
  }));
  assert.deepEqual(found.flat(), []);
});
