/**
 * The preset gallery, in three views of one page (`?view=`):
 * - no view: the 30 built-in presets as cards with the axes each bundles and its light and dark colors.
 * - `samples`: every component, chart, graph, and control in one preset (`?theme=`), or one group of them (`?group=`).
 * - `sample`: one sample (`?sample=<page title>`) in all 30 presets.
 * The other keys are the display keys of `theme-query.ts`. The address always holds the current choice. Picking another
 * preset or display setting restyles the drawn samples in place, so the page keeps its scroll position.
 */
import { applyPreset, resolvePreset, UI_STYLES } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { paneUrl, samplePane, SAMPLES, swatchStrip } from './theme-panes.ts';
import { themeOf } from './theme-query.ts';

const VIEWS = [['', 'Preset colors'], ['samples', 'All samples in one preset'], ['sample', 'One sample in every preset']] as const;
const HIGHLIGHTS = 'highlights';
const query = new URLSearchParams(location.search);
// Display keys without a control here. A value the theme does not take would stop the page, so it leaves the address.
for (const key of ['size', 'textSize', 'motion', 'output', 'a11y']) {
  const value = query.get(key);
  if (value === null) continue;
  try {
    resolvePreset(PRESETS[0]!, themeOf(new URLSearchParams({ theme: PRESETS[0]!.name, [key]: value }))!.display);
  } catch {
    query.delete(key);
  }
}
const view = VIEWS.find(([v]) => v === query.get('view'))?.[0] ?? '';
const bar = document.getElementById('bar') as HTMLFormElement;
const cards = document.getElementById('cards')!;
const about = document.getElementById('about')!;
const select = (name: string) => bar.elements.namedItem(name) as HTMLSelectElement;

const groups = [...new Set(SAMPLES.map((s) => s.group))];
select('theme').append(...PRESETS.map((p) => new Option(p.name)));
select('group').append(new Option('everything', ''), new Option(HIGHLIGHTS), ...groups.map((g) => new Option(g)));
select('sample').append(...groups.map((group) => {
  const list = document.createElement('optgroup');
  list.label = group;
  list.append(...SAMPLES.filter((s) => s.group === group).map((s) => new Option(s.title)));
  return list;
}));
select('ui').append(...UI_STYLES.map((ui) => new Option(ui)));
select('density').append(...['compact', 'standard', 'comfortable', 'spacious'].map((d) => new Option(d)));
for (const el of bar.querySelectorAll<HTMLSelectElement>('select')) {
  const value = query.get(el.name);
  if (value !== null && [...el.options].some((o) => o.value === value)) el.value = value;
}
for (const label of bar.querySelectorAll<HTMLElement>('label[data-for]')) label.hidden = !label.dataset.for!.split(' ').includes(view);

/** The address query of the current choice in `view`, with the choices made in the other views so a way back finds them. */
function choice(v: string = view): URLSearchParams {
  const q = new URLSearchParams(query), now = new URLSearchParams(location.search);
  q.delete('view');
  if (v) q.set('view', v);
  for (const el of bar.querySelectorAll<HTMLSelectElement>('select')) {
    q.delete(el.name);
    const used = (el.parentElement!.dataset.for ?? v).split(' ').includes(v);
    if (el.value && (used || now.has(el.name))) q.set(el.name, el.value);
  }
  return q;
}

function links(): void {
  document.getElementById('views')!.replaceChildren(...VIEWS.map(([v, text]) => {
    const link = document.createElement('a');
    link.href = `?${choice(v)}`;
    link.textContent = text;
    if (v === view) link.setAttribute('aria-current', 'page');
    return link;
  }));
}

function colors(): void {
  cards.className = 'gallery';
  about.textContent = `${PRESETS.length} built-in presets, each in light and dark. A color row opens every sample in that preset.`;
  cards.replaceChildren(...PRESETS.map((preset) => {
    const card = document.createElement('article');
    card.className = 'card';
    const title = document.createElement('h2');
    title.textContent = preset.name;
    const axes = document.createElement('p');
    axes.textContent = [preset.gray, preset.accent, preset.style, preset.font, preset.defaultMode].filter(Boolean).join(' · ');
    const modes = document.createElement('div');
    modes.className = 'modes';
    for (const mode of ['light', 'dark'] as const) {
      const link = document.createElement('a');
      const q = choice('samples');
      q.delete('group');
      q.set('theme', preset.name);
      q.set('mode', mode);
      link.href = `?${q}`;
      link.append(swatchStrip(document, preset, themeOf(q)!.display));
      link.setAttribute('aria-label', `${preset.name} ${mode} samples`);
      modes.append(link);
    }
    card.append(title, axes, modes);
    return card;
  }));
}

/** Restyles every drawn sample with the current choice. A sample still loading takes it once loaded. */
let restyle = (): void => {};

function samples(): void {
  cards.className = 'samples';
  const every = view === 'sample';
  const group = select('group').value;
  const one = SAMPLES.find((s) => s.title === select('sample').value)!;
  const shown = every
    ? PRESETS.map((p) => ({ sample: one, heading: p.name, theme: p.name }))
    : SAMPLES.filter((s) => !group || s.group === group || (group === HIGHLIGHTS && s.highlight)).map((s) => ({ sample: s, heading: s.title, theme: '' }));
  const grouped = !every && group !== HIGHLIGHTS;
  const themed = (theme: string) => {
    const q = choice();
    if (theme) q.set('theme', theme);
    return q;
  };
  const panes = shown.map(({ sample, heading, theme }) => {
    const q = themed(theme);
    let styled = String(q);
    const item = samplePane(sample, heading, paneUrl(sample.page, q), shown.length > 12, () => {
      // The page put on the theme of its address as it loaded, over a choice made meanwhile.
      styled = String(q);
      apply();
    }, grouped ? 'h3' : 'h2');
    /** True when the page took another look. */
    const apply = (): boolean => {
      const next = themed(theme);
      const root = item.frame.contentDocument?.documentElement;
      if (String(next) === styled || !root) return false;
      const t = themeOf(next)!;
      applyPreset(root, t.preset, t.display);
      styled = String(next);
      return true;
    };
    return { ...item, sample, restyle: () => {
      item.pane.querySelector('a')!.href = paneUrl(sample.page, themed(theme));
      // A page still loading puts its own theme on later, so the load handler applies the choice. Measured now, it would count as drawn.
      const { contentWindow: page, contentDocument: doc } = item.frame;
      if (page?.location.href !== 'about:blank' && doc?.readyState === 'complete' && apply()) void item.refit();
    } };
  });
  const body: HTMLElement[] = [];
  let last = '';
  for (const { pane, sample } of panes) {
    if (grouped && sample.group !== last) {
      const title = document.createElement('h2');
      title.textContent = last = sample.group;
      body.push(title);
    }
    body.push(pane);
  }
  cards.replaceChildren(...body);
  restyle = () => {
    const q = choice();
    if (every) {
      about.textContent = `${one.title} in ${PRESETS.length} presets. A title opens the sample on its own page.`;
    } else {
      const { preset, display } = themeOf(q)!;
      about.replaceChildren(`${preset.name}: ${shown.length} samples, each shown whole. A title opens the sample on its own page.`, swatchStrip(document, preset, display));
    }
    for (const p of panes) p.restyle();
  };
  restyle();
}

const render = (): void => (view ? samples() : colors());
/** Gives this page the look of the choice, as `theme-query.ts` does from the address when it loads. */
const dress = (): void => {
  const root = document.documentElement, q = choice();
  const look = themeOf(q) ?? (root.dataset.fsPreset ? themeOf(new URLSearchParams({ theme: PRESETS[0]!.name })) : undefined);
  if (look) applyPreset(root, look.preset, look.display);
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => restyle());
bar.addEventListener('change', (e) => {
  history.replaceState(null, '', `?${choice()}`);
  links();
  dress();
  const { name } = e.target as HTMLSelectElement;
  if (!view || name === 'group' || name === 'sample') render();
  else restyle();
});
bar.addEventListener('submit', (e) => e.preventDefault());
links();
dress();
render();
