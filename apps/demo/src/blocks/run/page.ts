/** What every page of a framework does before it draws the block the address names. */
import { applyPreset } from '@flowact/theme';
import { frost } from '@flowact/theme/presets/frost';

applyPreset(document.documentElement, frost, { mode: 'light' });
export const root = document.querySelector<HTMLElement>('#root')!;
/** The module of the block, from the ones `import.meta.glob` found. */
export function block<M>(all: Record<string, () => Promise<unknown>>): Promise<M> {
  const name = new URLSearchParams(location.search).get('name');
  return Object.entries(all).find(([path]) => new RegExp(`/${name}\\.\\w+$`).test(path))![1]() as Promise<M>;
}
