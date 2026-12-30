import { effectiveDisplay, resolvePreset, type Display, type Preset } from './preset.ts';

/** Same name as `THEME_CHANGE` in `@flowact/dom`; this package has no runtime dependency, so it repeats the string. */
const THEME_CHANGE = 'fs-themechange';

interface Applied {
  preset: Preset;
  display: Partial<Display>;
  names: string[];
  stopMedia: (() => void) | undefined;
}

const applied = new WeakMap<HTMLElement, Applied>();
/** Where components look up the preset's icon map (`Symbol.for`, so their copies need no import of this package). */
const ICONS = Symbol.for('flowact.icons');
type IconHolder = HTMLElement & { [ICONS]?: unknown };

function write(root: HTMLElement, state: Applied): void {
  const d = effectiveDisplay(state.preset, state.display);
  const media = root.ownerDocument.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
  const mode = d.mode === 'system' ? (media?.matches ? 'dark' : 'light') : d.mode;
  const tokens = resolvePreset(state.preset, { ...state.display, mode });
  for (const name of state.names) if (!(name in tokens)) root.style.removeProperty(name);
  for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
  root.style.setProperty('color-scheme', mode === 'light' ? 'light' : 'dark');
  root.dataset.fsMode = mode;
  root.dataset.fsPreset = state.preset.name;
  if (state.preset.icons) (root as IconHolder)[ICONS] = state.preset.icons.icons;
  else delete (root as IconHolder)[ICONS];
  state.names = Object.keys(tokens);
  state.stopMedia?.();
  state.stopMedia = undefined;
  if (d.mode === 'system' && media) {
    const listener = (): void => write(root, state);
    media.addEventListener('change', listener);
    state.stopMedia = () => media.removeEventListener('change', listener);
  }
  root.dispatchEvent(new CustomEvent(THEME_CHANGE, { bubbles: true }));
}

/**
 * Sets every token of `preset` under `display` on `root` through CSSOM (allowed by a strict `style-src 'self'` CSP),
 * marks `root` with `data-fs-mode`, `data-fs-preset`, and `color-scheme`, hands the preset's icon set to the components
 * under it, and sends `fs-themechange` from it. Elements
 * outside `root` keep their values. Calling it again on the same root replaces the earlier preset. `mode: 'system'`
 * follows the OS setting while applied. Returns the function that removes everything it set.
 */
export function applyPreset(root: HTMLElement, preset: Preset, display: Partial<Display> = {}): () => void {
  // A new state per call, so a remover from an earlier call cannot undo this one. It takes over the earlier names, so
  // tokens the new preset does not set are cleared.
  const previous = applied.get(root);
  previous?.stopMedia?.();
  const state: Applied = { preset, display, names: previous?.names ?? [], stopMedia: undefined };
  applied.set(root, state);
  write(root, state);
  return () => {
    if (applied.get(root) !== state) return;
    state.stopMedia?.();
    for (const name of state.names) root.style.removeProperty(name);
    root.style.removeProperty('color-scheme');
    delete root.dataset.fsMode;
    delete root.dataset.fsPreset;
    delete (root as IconHolder)[ICONS];
    applied.delete(root);
    root.dispatchEvent(new CustomEvent(THEME_CHANGE, { bubbles: true }));
  };
}

/** Changes only the display settings of the preset applied on `root`. Throws `RangeError` when none is applied there. */
export function applyDisplay(root: HTMLElement, display: Partial<Display>): void {
  const state = applied.get(root);
  if (!state) throw new RangeError('applyDisplay: no preset applied on this root');
  state.display = { ...state.display, ...display };
  write(root, state);
}
