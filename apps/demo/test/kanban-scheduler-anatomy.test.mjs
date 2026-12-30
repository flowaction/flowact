// Kanban card and Scheduler toolbar and event anatomy of the UI kit: the default card parts, the column
// header badge tones, the edit button, the selected ring; the scheduler toolbar groups, segmented view switch, primary
// action, and event surface. Parts keep inside their boxes at density compact and on the touch preset. Builds the
// demo first. Needs Chrome.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { browserSkip, launch } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { demoDist } from './demo-dist.mjs';

const skip = browserSkip();

let server, browser, base;
before(async () => {
  if (skip) return;
  server = await serve(demoDist());
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(page, ready) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tab.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/${page}`);
  await tab.waitForSelector(ready);
  return { tab, errors };
}

/** Parts that leave their card, header, or toolbar box, and labels cut without an ellipsis. */
const outside = (tab, boxes, parts) =>
  tab.evaluate(
    ([boxes, parts]) => {
      const bad = [];
      for (const box of document.querySelectorAll(boxes)) {
        const b = box.getBoundingClientRect();
        if (b.bottom < 0 || b.top > innerHeight) continue;
        for (const p of box.querySelectorAll(parts)) {
          const r = p.getBoundingClientRect();
          if (!r.width) continue;
          if (r.left < b.left - 0.5 || r.right > b.right + 0.5 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5) bad.push(`${p.className} in ${box.className}`);
        }
      }
      return bad;
    },
    [boxes, parts],
  );

test('the default card draws its parts, the header badge takes the WIP tone, and the edit button opens the editor', { skip }, async () => {
  const { tab, errors } = await open('kanban.html?card=rich', '.fs-kb-card .fs-kb-name');
  const card = await tab.$eval('.fs-kb-card[data-id="4"]', (c) => ({
    key: c.querySelector('.fs-kb-key')?.textContent,
    flag: c.querySelector('.fs-kb-flag')?.getAttribute('aria-label') ?? null,
    title: c.querySelector('.fs-kb-name').textContent,
    titleWeight: getComputedStyle(c.querySelector('.fs-kb-name')).fontWeight,
    clamp: getComputedStyle(c.querySelector('.fs-kb-name')).webkitLineClamp,
    labels: [...c.querySelectorAll('.fs-kb-tag')].map((b) => b.textContent),
    progress: c.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow') ?? null,
    due: c.querySelector('.fs-kb-due') ? 'due' : null,
    avatars: c.querySelectorAll('.fs-avatar').length,
    edit: c.querySelector('[data-fs-edit]')?.getAttribute('aria-label'),
  }));
  assert.equal(card.key, 'FS-4');
  assert.equal(card.titleWeight, '500');
  assert.equal(card.clamp, '2');
  assert.ok(card.labels.length >= 1, 'label badges');
  assert.equal(card.progress, null, 'a backlog card has no progress, so the bar is not drawn');
  assert.equal(card.avatars, 1);
  assert.match(card.edit, /^Edit /);
  // A card with every part: a Ready card with progress.
  assert.equal(await tab.$eval('.fs-kb-card[data-id="4002"] [role=progressbar]', (p) => p.getAttribute('aria-valuenow')), '40');
  assert.equal(await tab.$eval('.fs-kb-card[data-id="4002"] .fs-kb-flag', (f) => [f.getAttribute('role'), f.getAttribute('aria-label')].join()), 'img,High priority');

  const heads = await tab.$$eval('.fs-kb-colhead', (hs) => hs.map((h) => ({ wip: h.dataset.wip, badge: h.querySelector('.fs-kb-count').classList.contains('fs-badge'), bg: getComputedStyle(h.querySelector('.fs-kb-count')).backgroundColor })));
  const tone = await tab.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.cssText = 'color:var(--fs-warning-subtle);background:var(--fs-danger-subtle)';
    const out = { warning: getComputedStyle(probe).color, danger: getComputedStyle(probe).backgroundColor };
    probe.remove();
    return out;
  });
  assert.ok(heads.every((h) => h.badge), 'every count is a badge');
  assert.equal(heads.find((h) => h.wip === 'at').bg, tone.warning, 'a column at its limit has a warning badge');
  assert.equal(heads.find((h) => h.wip === 'blocked').bg, tone.danger, 'a blocked column has a danger badge');
  assert.ok(await tab.$eval('.fs-kb-toggle', (b) => b.matches('.fs-btn[data-variant=ghost][data-icon]')), 'the collapse toggle is a ghost icon button');

  await tab.click('.fs-kb-card[data-id="2"] [data-fs-edit]');
  await tab.waitForSelector('dialog[open].fs-dialog');
  assert.deepEqual(
    await tab.$$eval('dialog[open] .fs-dialog-foot .fs-btn', (bs) => bs.map((b) => [b.textContent, b.dataset.variant ?? 'primary'])),
    [['Cancel', 'outline'], ['Save', 'primary']],
  );
  assert.ok(await tab.$eval('dialog[open] select', (s) => s.parentElement.matches('.fs-field')), 'a select sits in an input group');
  await tab.keyboard.press('Escape');
  assert.match(await tab.$eval('.fs-kb-card.fs-selected', (c) => getComputedStyle(c).boxShadow), /0px 0px 0px 2px/, 'the selected card has a 2px ring');
  assert.deepEqual(errors, []);
  await tab.close();
});

for (const query of ['theme=dense&density=compact', 'theme=touch']) {
  test(`card parts and header text stay inside their boxes under ${query}`, { skip }, async () => {
    const { tab, errors } = await open(`kanban.html?card=rich&${query}`, '.fs-kb-card .fs-kb-name');
    await tab.waitForFunction(() => document.documentElement.hasAttribute('data-fs-mode'));
    assert.deepEqual(await outside(tab, '.fs-kb-card', '.fs-kb-top, .fs-kb-labels, .fs-kb-progress, .fs-kb-meta, .fs-kb-meta > *'), []);
    const cut = await tab.$$eval('.fs-kb-colhead .fs-kb-label', (ls) => ls.filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent));
    assert.deepEqual(cut, [], 'column labels are whole');
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

for (const query of ['theme=default', 'theme=touch', 'ui=tonal', 'ui=crisp']) {
  test(`avatar initials are never covered by the next avatar or its ring under ${query}`, { skip }, async () => {
    const { tab, errors } = await open(`kanban.html?card=rich&${query}`, '.fs-kb-card .fs-avatars');
    const { bad, seen } = await tab.evaluate(() => {
      const out = [];
      let n = 0;
      for (const a of document.querySelectorAll('.fs-kb-card .fs-avatars > .fs-avatar')) {
        const r = a.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) continue;
        n++;
        const range = document.createRange();
        range.selectNodeContents(a);
        const t = range.getBoundingClientRect();
        const hit = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2);
        if (hit !== a) out.push(`${a.textContent}: the text center hits ${hit?.className}`);
        const next = a.nextElementSibling;
        // The next avatar's 2px surface ring paints over this one: it must stop before the initials.
        if (next && t.right > next.getBoundingClientRect().left - 2) out.push(`${a.textContent}: text ends at ${t.right}, ${next.textContent} ring starts at ${next.getBoundingClientRect().left - 2}`);
      }
      return { bad: out, seen: n };
    });
    assert.ok(seen >= 6, `${seen} avatars in view`);
    assert.deepEqual(bad, []);
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

test('the scheduler toolbar groups navigation, switches views with a segmented control, and holds one primary action', { skip }, async () => {
  const { tab, errors } = await open('scheduler.html?events=200', '.fs-sched-ev');
  const bar = await tab.$eval('.fs-sched-bar', (b) => ({
    role: b.getAttribute('role'),
    nav: [...b.querySelectorAll('.fs-group > .fs-btn')].map((x) => x.getAttribute('aria-label') ?? x.textContent),
    seg: b.querySelector('.fs-seg [aria-pressed=true]')?.dataset.view,
    primary: [...b.querySelectorAll('.fs-btn:not([data-variant])')].map((x) => x.textContent),
  }));
  assert.equal(bar.role, 'toolbar');
  assert.deepEqual(bar.nav, ['Previous week', 'Today', 'Next week']);
  assert.equal(bar.seg, 'week');
  assert.deepEqual(bar.primary, ['New event']);
  const ev = await tab.$eval('.fs-sched-times .fs-sched-ev', (e) => ({ bg: getComputedStyle(e).backgroundColor, shadow: getComputedStyle(e).boxShadow, title: getComputedStyle(e.querySelector('strong')).fontWeight, size: getComputedStyle(e).fontSize }));
  assert.match(ev.bg, /^color\(srgb /, 'the surface mixes the event colour into the background');
  assert.match(ev.shadow, /inset/, 'the leading bar');
  assert.deepEqual([ev.title, ev.size], ['700', '12px'], 'a bold title at 12px, as the scene draws it');

  const before = await tab.evaluate(() => window.store.ids().length);
  await tab.click('.fs-sched-new');
  await tab.waitForSelector('dialog[open].fs-sched-editor');
  assert.equal(await tab.evaluate(() => window.store.ids().length), before, 'nothing is written before Save');
  await tab.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  await tab.close();
});

for (const ui of ['clean', 'tonal', 'crisp', 'soft']) {
  test(`the scheduler view switch is one segmented container under ui=${ui}`, { skip }, async () => {
    const { tab, errors } = await open(`scheduler.html?events=0&ui=${ui}`, '.fs-sched-bar .fs-seg');
    const out = await tab.$eval('.fs-sched-bar .fs-seg', (seg) => {
      const s = seg.getBoundingClientRect();
      const items = [...seg.children];
      const attached = parseFloat(getComputedStyle(seg).paddingLeft) === 0;
      return {
        inside: items.every((i) => { const r = i.getBoundingClientRect(); return r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5 && r.left >= s.left - 0.5 && r.right <= s.right + 0.5; }),
        // Attached items (no container padding) are square so their dividers stay straight; the container rounds the ends.
        square: !attached || items.every((i) => getComputedStyle(i).borderTopLeftRadius === '0px'),
        checks: items.map((i) => getComputedStyle(i.querySelector('.fs-seg-check')).display !== 'none'),
        pressed: items.map((i) => i.getAttribute('aria-pressed') === 'true'),
        tonal: getComputedStyle(document.documentElement).getPropertyValue('--fs-seg-check').trim() !== 'none',
      };
    });
    assert.ok(out.inside, 'the items sit inside the container');
    assert.ok(out.square, 'attached items are square');
    assert.deepEqual(out.checks, out.pressed.map((p) => p && out.tonal), 'a check only on the pressed item, only where the style shows one');
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

for (const query of ['theme=dense&density=compact', 'theme=touch', 'ui=tonal']) {
  test(`scheduler toolbar parts do not overlap and the title is whole under ${query}`, { skip }, async () => {
    const { tab, errors } = await open(`scheduler.html?events=200&${query}`, '.fs-sched-ev');
    const out = await tab.evaluate(() => {
      const items = [...document.querySelector('.fs-sched-bar').children].filter((e) => e.getBoundingClientRect().width).map((e) => [e.className, e.getBoundingClientRect()]);
      const hits = [];
      for (let i = 0; i < items.length; i++)
        for (let j = i + 1; j < items.length; j++) {
          const [a, ra] = items[i];
          const [b, rb] = items[j];
          if (Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 0.5 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 0.5) hits.push(`${a} / ${b}`);
        }
      const h2 = document.querySelector('.fs-sched-bar h2');
      return { hits, cut: h2.scrollWidth > h2.clientWidth };
    });
    assert.deepEqual(out, { hits: [], cut: false });
    assert.deepEqual(errors, []);
    await tab.close();
  });
}

test('scheduler toolbar buttons follow the ui-css button size and corner with and without a theme', { skip }, async () => {
  for (const query of ['', '&theme=soft']) {
    const { tab, errors } = await open(`scheduler.html?events=200${query}`, '.fs-sched-ev');
    const out = await tab.evaluate(() => {
      const b = getComputedStyle(document.querySelector('.fs-sched-new'));
      const probe = document.querySelector('.fs-sched').appendChild(document.createElement('i'));
      probe.style.cssText = 'display:block;height:var(--fs-control-sm);border-radius:var(--fs-radius-control)';
      const p = getComputedStyle(probe);
      const want = [p.height, p.borderTopLeftRadius];
      probe.remove();
      return { got: [b.height, b.borderTopLeftRadius], want };
    });
    assert.deepEqual(out.got, out.want, query || 'no theme');
    assert.deepEqual(errors, []);
    await tab.close();
  }
});
