/**
 * Theme editor. Every theme axis, the interface style included, is a control on top of a
 * base preset; a color input sets a seed accent, and a hex field under it reaches the same seed by keys (WebKit leaves
 * the color input out of the Tab order). Each change builds the preset with `definePreset`, applies it to this page and to the preview panes,
 * shows the `checkPreset` result, and writes the preset code, `presetCss` text, and `definePreset` code. A pasted preset
 * code loads back into the controls.
 */
import { applyPreset, checkPreset, presetCss } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { CHOICES, codeOf, make, readCode, sourceOf, type Made } from './theme-make.ts';
import { samplePane, SAMPLES } from './theme-panes.ts';

const DEFAULT = '';
const form = document.getElementById('form') as HTMLFormElement;
const preview = document.getElementById('preview')!;
const selects = new Map<string, HTMLSelectElement>();

function row(label: string, control: HTMLElement): void {
  const wrap = document.createElement('label');
  wrap.append(label, control);
  form.append(wrap);
}

const base = document.createElement('select');
for (const p of PRESETS) base.add(new Option(p.name, p.name));
row('Base preset', base);
const seed = document.createElement('input');
seed.type = 'color';
seed.value = '#2563eb';
const hex = document.createElement('input');
hex.value = seed.value;
hex.maxLength = 7;
hex.spellcheck = false;
hex.autocomplete = 'off';
hex.setAttribute('aria-invalid', 'false');
// A malformed hex is marked and left out: the seed keeps its last valid value.
hex.addEventListener('input', () => {
  const ok = /^#[0-9a-f]{6}$/i.test(hex.value);
  hex.setAttribute('aria-invalid', String(!ok));
  if (ok) seed.value = hex.value.toLowerCase();
});
const syncHex = (): void => {
  hex.value = seed.value;
  hex.setAttribute('aria-invalid', 'false');
};
seed.addEventListener('input', syncHex);
const useSeed = document.createElement('input');
useSeed.type = 'checkbox';
row('Seed accent', seed);
row('Seed hex', hex);
row('Use seed', useSeed);
for (const choice of CHOICES) {
  const select = document.createElement('select');
  select.name = choice.key;
  select.add(new Option(choice.group === 'display' ? '(default)' : '(from base)', DEFAULT));
  for (const value of choice.values) select.add(new Option(value, value));
  selects.set(choice.key, select);
  row(choice.label, select);
}
const report = document.createElement('div');
report.className = 'report';
report.setAttribute('aria-live', 'polite');
const code = document.createElement('output');
const pasted = document.createElement('textarea');
pasted.rows = 2;
pasted.setAttribute('aria-label', 'Preset code to load');
const load = document.createElement('button');
load.type = 'button';
load.textContent = 'Load code';
const css = document.createElement('textarea');
css.rows = 6;
css.readOnly = true;
css.setAttribute('aria-label', 'Preset CSS');
const source = document.createElement('textarea');
source.rows = 4;
source.readOnly = true;
source.setAttribute('aria-label', 'definePreset code');
form.append(report, 'Preset code', code, pasted, load, 'CSS', css, 'Code', source);

// The interface style page in single view: its controls read the tokens on the frame root, so they follow each change.
const panes = ['Gantt', 'Controls in context', 'Kanban', 'Bars'].map((title) => {
  const sample = SAMPLES.find((s) => s.title === title)!;
  const pane = samplePane(sample, title, sample.page, false, () => update());
  preview.append(pane.pane);
  return pane;
});

const current = (): Made => make({
  base: base.value,
  picked: Object.fromEntries([...selects].map(([key, select]) => [key, select.value])),
  seed: useSeed.checked ? seed.value : undefined,
});

/** After a choice: a new density or text size changes what a sample needs to show whole. */
function change(): void {
  update();
  for (const { refit } of panes) void refit();
}

function update(): void {
  const made = current();
  const { preset, display } = made;
  applyPreset(document.documentElement, preset, display);
  for (const { frame } of panes) {
    const root = frame.contentDocument?.documentElement;
    if (root) applyPreset(root, preset, display);
  }
  const result = checkPreset(preset, display);
  report.textContent = result.ok
    ? `Contrast and color vision: ${result.checked} pairs pass.`
    : [...result.failures.map((f) => `${f.fg} on ${f.bg}: ${f.ratio} < ${f.min}`), ...result.vision.map((v) => `${v.a} ~ ${v.b} (${v.deficiency}): ${v.distance}`)].join('\n');
  code.textContent = codeOf(made);
  css.value = presetCss(preset, display, '.app');
  source.value = sourceOf(made);
}

load.addEventListener('click', () => {
  try {
    const read = readCode(pasted.value);
    base.value = read.base;
    for (const [key, select] of selects) if (CHOICES.find((c) => c.key === key)!.group !== 'display') select.value = read.picked[key] ?? DEFAULT;
    useSeed.checked = read.seed !== undefined;
    if (read.seed) seed.value = read.seed;
    syncHex();
    change();
  } catch (error) {
    report.textContent = (error as Error).message;
  }
});
form.addEventListener('input', change);
update();
