/**
 * What the four basic UI kit pages share: the options, the texts, the preset switch and the change log. The React,
 * Vue, Svelte and Angular pages draw the same sections from this file, so one test file drives all four.
 * `?dir=rtl` puts the page in right-to-left. `?theme=` and the other theme keys are read by theme-query.ts; the
 * preset buttons switch over them at runtime and keep the display settings the query asked for.
 */
import { applyPreset, type Display } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import type { Item } from '@flowact/ui';
import { queried } from './theme-query.ts';

export const ITEMS: readonly Item[] = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'blocked', label: 'Blocked', disabled: true },
  { value: 'review', label: 'In review' },
  { value: 'done', label: 'Done' },
];

/** What `Change options` swaps in, to show a list that changes under an open popup. */
export const OTHER_ITEMS: readonly Item[] = [
  { value: 'alpha', label: 'Alpha' },
  { value: 'beta', label: 'Beta' },
  { value: 'gamma', label: 'Gamma' },
];

/** One label far wider than the 120 px box of `#narrow`, for the list width and the clipping checks. */
export const LONG_ITEMS: readonly Item[] = [
  { value: 'now', label: 'Now' },
  { value: 'later', label: 'Waiting for a second review' },
];

/** A new array of equal items on every render, which a select must not treat as a change. */
export const freshItems = (): readonly Item[] => ITEMS.map((item) => ({ ...item }));

/** Another language's texts, to show that nothing English is left behind. */
export const OTHER_MESSAGES = { placeholder: 'Choisir' } as const;

/** The presets the page switches between. Four looks far enough apart to tell by their measurements. */
export const PRESET_NAMES = ['default', 'terminal', 'soft', 'plum'] as const;

const query = new URLSearchParams(location.search);
if (query.get('dir') === 'rtl') document.documentElement.dir = 'rtl';

/** Every value a select reported, as `name=value`, in order. The tests read it as `window.log`. */
export const log: string[] = [];

export function change(name: string, value: string | null): void {
  log.push(`${name}=${value}`);
}

/** Switches the whole page to another preset, keeping the display settings the query asked for. `over` changes one. */
export function setPreset(name: string, over: Partial<Display> = {}): void {
  const preset = PRESETS.find((p) => p.name === name);
  if (!preset) throw new RangeError(`unknown preset ${name}`);
  applyPreset(document.documentElement, preset, { ...queried?.display, ...over });
}

/** What a page hands the tests. `unmount` takes the whole app off the page, `gone` the section with the vanishing button. */
export interface UiBasicsDemo {
  unmount: () => void;
}

export function mountPage(demo: UiBasicsDemo): void {
  Object.assign(window, { demo, log, setPreset });
  performance.mark('fs:first-render');
}
