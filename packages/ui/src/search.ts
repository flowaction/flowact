// SearchInput: an Input in an InputGroup with the search icon, a clear button and a spinner, and when a search runs.
import { mountIcon } from './style.ts';
import type { InputClearMessages, InputProps } from './input.ts';

export interface SearchMessages extends InputClearMessages {
  /** Names the box when nothing else does. It is the `title`, the name that gives way to a label. */
  search: string;
  /** Names the spinner. */
  loading: string;
}
export const SEARCH_MESSAGES: SearchMessages = { search: 'Search', clear: 'Clear search', loading: 'Searching' };

export interface SearchInputProps extends InputProps {
  /** Enter, or the text emptied. With `delay` also once typing pauses. Enter still sends a form around it. */
  onSearch?: (value: string) => void;
  /** Milliseconds typing has to pause before `onSearch` runs. */
  delay?: number;
  /** Shows a spinner in place of the search icon. */
  loading?: boolean;
  /** The button that empties it. On unless `false`. Escape does the same. */
  clearable?: boolean;
  messages?: Partial<SearchMessages>;
}

export const mountSearch = /* @__PURE__ */ mountIcon('search');

/** Tells one mounted SearchInput when to search. `read` gives the props of now. */
export function searcher(read: () => { delay?: number | undefined; clearable?: boolean | undefined; onSearch?: ((value: string) => void) | undefined }) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: string | undefined;
  const run = (value: string) => {
    clearTimeout(timer);
    last = value;
    read().onSearch?.(value);
  };
  return {
    changed(value: string): void {
      clearTimeout(timer);
      const { delay } = read();
      if (value === '') run('');
      else if (delay !== undefined) timer = setTimeout(() => value !== last && run(value), delay);
    },
    key(event: KeyboardEvent): void {
      const input = event.target as HTMLInputElement;
      // An input method takes Enter and Escape for itself while it composes.
      if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
      if (event.key === 'Enter') run(input.value);
      else if (event.key === 'Escape' && input.value !== '' && !input.readOnly && read().clearable !== false) {
        // A dialog around it stays open for the first Escape.
        event.preventDefault();
        event.stopPropagation();
        // The element's own setter: React hides a write through the property from itself.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    },
    stop: (): void => clearTimeout(timer),
  };
}
