// Browser check for adoptStyle on test/page/index.html: one constructed sheet per root node and text, in the shadow
// root of an element inside one, and its rules in effect there. Builds the package and its dependencies first.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';

const packages = new URL('../../', import.meta.url).pathname;
const skip = browserSkip();

let root, server, browser, base;
before(async () => {
  if (skip) return;
  execFileSync('pnpm', ['--filter', '@flowact/dom...', 'build'], { cwd: packages, stdio: 'ignore', timeout: 600_000, killSignal: 'SIGKILL' });
  root = mkdtempSync(join(tmpdir(), 'fs-dom-'));
  cpSync(join(packages, 'dom/test/page'), root, { recursive: true });
  for (const p of ['dom', 'virtual', 'export']) cpSync(join(packages, `${p}/dist`), join(root, `${p}/dist`), { recursive: true });
  server = await serve(root);
  base = `http://127.0.0.1:${server.address().port}/index.html?rows=0`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
  if (root) rmSync(root, { recursive: true, force: true });
});

test('adoptStyle adds one sheet per root node and text, and reaches into a shadow root', { skip }, async () => {
  const page = await browser.newPage();
  await page.goto(base);
  const got = await page.evaluate(async () => {
    const { adoptStyle } = await import('@flowact/dom/internal');
    const before = document.adoptedStyleSheets.length;
    const a = document.body.appendChild(document.createElement('p'));
    const b = document.body.appendChild(document.createElement('p'));
    adoptStyle(a, '.x{color:rgb(1, 2, 3)}');
    adoptStyle(b, '.x{color:rgb(1, 2, 3)}');
    const host = document.body.appendChild(document.createElement('div'));
    const inner = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('span'));
    inner.className = 'x';
    adoptStyle(inner, '.x{color:rgb(1, 2, 3)}');
    return { document: document.adoptedStyleSheets.length - before, shadow: host.shadowRoot.adoptedStyleSheets.length, color: getComputedStyle(inner).color };
  });
  assert.deepEqual(got, { document: 1, shadow: 1, color: 'rgb(1, 2, 3)' });
  await page.close();
});

test('readDensity reads --fs-density, and onThemeChange hears only changes from an ancestor', { skip }, async () => {
  const page = await browser.newPage();
  await page.goto(base);
  const got = await page.evaluate(async () => {
    const { readDensity, onThemeChange, THEME_CHANGE } = await import('@flowact/dom');
    const outer = document.body.appendChild(document.createElement('div'));
    const host = outer.appendChild(document.createElement('div'));
    const other = document.body.appendChild(document.createElement('div'));
    const unset = readDensity(host);
    outer.style.setProperty('--fs-density', '0.8');
    const set = readDensity(host);
    let calls = 0;
    const stop = onThemeChange(host, () => calls++);
    outer.dispatchEvent(new CustomEvent(THEME_CHANGE, { bubbles: true }));
    other.dispatchEvent(new CustomEvent(THEME_CHANGE, { bubbles: true }));
    stop();
    outer.dispatchEvent(new CustomEvent(THEME_CHANGE, { bubbles: true }));
    return { unset, set, calls };
  });
  assert.deepEqual(got, { unset: 1, set: 0.8, calls: 1 });
  await page.close();
});

test('activeIn answers the focused element of the tree a node is drawn in, the host for focus inside its own component', { skip }, async () => {
  const page = await browser.newPage();
  await page.goto(base);
  const got = await page.evaluate(async () => {
    const { activeIn } = await import('@flowact/dom/internal');
    const input = () => document.createElement('input');
    const host = document.body.appendChild(document.createElement('div'));
    const view = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
    const own = view.appendChild(input());
    const component = view.appendChild(document.createElement('div'));
    const inner = component.attachShadow({ mode: 'open' }).appendChild(input());
    own.focus();
    const first = [activeIn(view) === own, activeIn(host) === host];
    inner.focus();
    const second = [activeIn(view) === component, view.contains(activeIn(view)), activeIn(inner) === inner];
    document.body.appendChild(input()).focus();
    return { first, second, outside: activeIn(view), loose: activeIn(document.createElement('div')) };
  });
  assert.deepEqual(got, { first: [true, true], second: [true, true, true], outside: null, loose: null });
  await page.close();
});
