'use client';
import { useSyncExternalStore } from 'react';

const KEY = 'framework';
const readers = new Set<() => void>();
let chosen: string | undefined;
const now = () => {
  try {
    return (chosen ??= localStorage.getItem(KEY) ?? 'React');
  } catch {
    return (chosen ??= 'React');
  }
};
const read = (draw: () => void) => {
  readers.add(draw);
  return () => void readers.delete(draw);
};
const choose = (next: string) => {
  chosen = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // The browser keeps nothing: the choice lasts as long as the page.
  }
  for (const draw of readers) draw();
};

/** The framework a reader chose, for all code of the site and for the next visit. `names` is what there is here. */
export function useFramework(names: readonly string[]): [string, (next: string) => void] {
  const one = useSyncExternalStore(read, now, () => 'React');
  return [names.includes(one) ? one : names[0]!, choose];
}
