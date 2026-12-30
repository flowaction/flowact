import { untrack } from 'svelte';

/** Leaves out what nobody set. The library tells an app that owns a value from one that does not by whether the prop is there. */
export const given = (props: object): object => Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));

/**
 * For a control the kit draws itself, which keeps its value until the app gives one. With `bind:` what the control wrote
 * comes back through the prop, and that is not the app taking the value over.
 */
export function ownValue<T>(read: () => T | undefined) {
  let taken = untrack(read) !== undefined;
  let last: string | undefined;
  return {
    wrote: (value: T) => void (last = JSON.stringify(value)),
    /** What the app says the value is. Undefined while the control holds its own. */
    now(): T | undefined {
      const value = read();
      if (!taken && value !== undefined && JSON.stringify(value) !== last) taken = true;
      return taken ? value : undefined;
    },
  };
}
