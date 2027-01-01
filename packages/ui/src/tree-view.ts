// TreeView: the texts, the look and the way its value enters a form. The keys, the focus, the selection and the
// checkboxes belong to the behaviour library.
import { CHOICE_CSS } from '@flowact/ui-css';
import { IconPart, SPINNER_CSS } from './parts.ts';
import { START_BAR } from './style.ts';

/** `Icon` is SVG path data or trusted SVG markup as text, and in each framework package also what it draws with. */
export interface TreeViewItem<Icon = string> {
  /** Unique in the whole tree. */
  readonly value: string;
  readonly label: string;
  readonly icon?: Icon;
  readonly disabled?: boolean;
  /** Makes the item a link. */
  readonly href?: string;
  /** Left out for a leaf. An empty list is a branch, whose children `loadChildren` brings. */
  readonly children?: readonly TreeViewItem<Icon>[];
}

/** Every word a tree puts on screen or into the accessibility tree by itself. */
export interface TreeViewMessages {
  /** Said only where the screen reader does not say it by itself. */
  expanded: string;
  collapsed: string;
  loading: (label: string) => string;
  /** Said when the children did not come. */
  loadFailed: (label: string) => string;
  /** Shown beside the label of such a branch. */
  failed: string;
}

export const TREE_VIEW_MESSAGES: TreeViewMessages = {
  expanded: 'Expanded',
  collapsed: 'Collapsed',
  loading: (label) => `Loading ${label}`,
  loadFailed: (label) => `${label} did not load. Try again.`,
  failed: 'Could not load',
};

export interface TreeViewProps<Icon = string> {
  items: readonly TreeViewItem<Icon>[];
  /** The accessible name. */
  label: string;
  /** `none` is for a tree of links, of actions or of checkboxes alone. `single` unless said. */
  selection?: 'single' | 'multiple' | 'none';
  /** The selected values, one at most unless `multiple`. */
  value?: readonly string[];
  defaultValue?: readonly string[];
  onChange?: (value: string[]) => void;
  /** `automatic` selects as the arrow keys move, with one item selectable. */
  activation?: 'automatic' | 'manual';
  /** Gives every item a checkbox, apart from the selection. */
  checkable?: boolean;
  checked?: readonly string[];
  defaultChecked?: readonly string[];
  onCheckedChange?: (checked: string[]) => void;
  /** What `checked` lists: the leaves, the outermost whole branches, every whole branch and leaf, or each item for itself without passing it on. `leaf` unless said. */
  checkStrategy?: 'leaf' | 'trunk' | 'branch' | 'independent';
  expanded?: readonly string[];
  defaultExpanded?: readonly string[];
  onExpandedChange?: (expanded: string[]) => void;
  /** False leaves opening a branch to its arrow and the keys. */
  expandOnPress?: boolean;
  /** Runs when a branch with an empty list opens. Put its children into `items`, then let the promise end. */
  loadChildren?: (value: string, options: { signal: AbortSignal }) => void | Promise<unknown>;
  /** The page the app is on, for a tree of links. */
  current?: string | null;
  /** Runs on a press or Enter, also on a link: call `event.preventDefault()` and hand the address to a router. */
  onAction?: (value: string, event: Event | undefined) => void;
  disabled?: boolean;
  /** Keeps closed branches in the page. */
  keepMounted?: boolean;
  size?: 'sm' | 'md';
  /** Draws a line down each open branch. */
  lines?: boolean;
  /** The name the values submit under: the checked ones with `checkable`, or else the selected ones. */
  name?: string;
  messages?: Partial<TreeViewMessages>;
}

/** The library takes one value or a list by its mode. The kit always speaks of a list, as in Accordion and ToggleGroup. */
export const toTreeValue = (selection: TreeViewProps['selection'], value: readonly string[] | undefined): string | string[] | null | undefined => (value === undefined || selection === 'none' ? undefined : selection === 'multiple' ? [...value] : (value[0] ?? null));
export const fromTreeValue = (value: string | string[] | null | undefined): string[] => (value === null || value === undefined ? [] : typeof value === 'string' ? [value] : value);

export const treeAnnouncement =
  (messages: Partial<TreeViewMessages> | undefined) =>
  ({ type, label }: { type: 'expanded' | 'collapsed' | 'loading' | 'load-failed'; label: string }): string => {
    const texts = { ...TREE_VIEW_MESSAGES, ...messages };
    return type === 'loading' ? texts.loading(label) : type === 'load-failed' ? texts.loadFailed(label) : texts[type];
  };

/**
 * Lets the tree take part in the form around it: its values go in under `name` when the form is read, and a reset puts
 * the first ones back. `read` gives nothing for a tree that is disabled or has no name.
 */
export function mountTreeForm(root: HTMLElement, read: () => { name: string | undefined; values: readonly string[]; disabled: boolean }, reset: () => void): () => void {
  const page = root.getRootNode();
  const mine = (event: Event) => event.target instanceof Element && event.target.contains(root);
  const fill = (event: Event) => {
    const { name, values, disabled } = read();
    if (!name || disabled || !mine(event) || root.closest('fieldset:disabled')) return;
    for (const value of values) (event as FormDataEvent).formData.append(name, value);
  };
  // After the event, so an app that stops the reset is heard.
  const back = (event: Event) => mine(event) && queueMicrotask(() => event.defaultPrevented || reset());
  page.addEventListener('formdata', fill);
  page.addEventListener('reset', back);
  return () => {
    page.removeEventListener('formdata', fill);
    page.removeEventListener('reset', back);
  };
}

const OWN_CSS =
  '.fs-tree{display:grid;gap:1px;min-width:0;color:var(--fs-fg);font-size:var(--fs-control-font-size)}.fs-tree-item{min-width:0;outline:none}.fs-tree-group{display:grid;gap:1px;margin-block-start:1px;padding-inline-start:20px}.fs-tree-group[hidden]{display:none}' +
  '.fs-tree-row{text-decoration:none;cursor:pointer;user-select:none}.fs-tree[data-size="sm"] .fs-tree-row{height:26px;gap:6px;font-size:13px}.fs-tree-text{min-width:0;overflow:hidden;text-overflow:ellipsis;line-height:1.3}' +
  '.fs-tree-row > .fs-tree-toggle{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:100%;color:var(--fs-muted-fg)}.fs-tree-item:not([aria-expanded]) > .fs-tree-row{padding-inline-start:32px}.fs-tree-arrow{display:inline-flex;transition:rotate var(--fs-duration) var(--fs-ease)}.fs-tree-item[aria-expanded="true"] > .fs-tree-row > .fs-tree-toggle > .fs-tree-arrow{rotate:90deg}.fs-tree-item[aria-expanded="true"] > .fs-tree-row > .fs-tree-toggle > .fs-tree-arrow:dir(rtl){rotate:-90deg}' +
  '.fs-tree-row .fs-spinner,.fs-tree-failed{display:none}.fs-tree-item[aria-busy="true"] > .fs-tree-row > .fs-tree-toggle > .fs-spinner{display:inline-block}.fs-tree-item[aria-busy="true"] > .fs-tree-row > .fs-tree-toggle > .fs-tree-arrow{display:none}' +
  // The library says that a branch did not load only through `data-failed`.
  '.fs-tree-item[data-failed] > .fs-tree-row > .fs-tree-failed{display:inline;color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg));font-size:12px}' +
  '.fs-tree-item:focus-visible > .fs-tree-row{box-shadow:var(--fs-focus-ring);z-index:1}.fs-tree-item:is([aria-selected="true"],[aria-current="page"]) > .fs-tree-row{background:var(--fs-selected-bg);color:var(--fs-selected-fg);font-weight:500}.fs-tree-item[aria-disabled="true"] > .fs-tree-row{opacity:.5;cursor:not-allowed;background:none}' +
  `.fs-tree-item:is([aria-selected="true"],[aria-current="page"]) > .fs-tree-row::after${START_BAR}` +
  '.fs-tree-row > .fs-check > span{display:none}.fs-tree-item:is([aria-checked="true"],[aria-checked="mixed"]) > .fs-tree-row > .fs-check{background:var(--fs-primary);border-color:var(--fs-primary);--_shadow:0 0 #0000}.fs-tree-item[aria-checked="true"] > .fs-tree-row > .fs-check > .is-on,.fs-tree-item[aria-checked="mixed"] > .fs-tree-row > .fs-check > .is-mixed{display:inline-flex}' +
  '.fs-tree.has-lines .fs-tree-group{margin-inline-start:15px;padding-inline-start:4px;border-inline-start:1px solid var(--fs-border)}' +
  '@media (prefers-reduced-motion:reduce){.fs-tree-arrow{transition:none}}' +
  '@media (forced-colors:active){.fs-tree-item:focus-visible > .fs-tree-row{outline:2px solid Highlight;outline-offset:-2px}.fs-tree-item:is([aria-selected="true"],[aria-current="page"]) > .fs-tree-row,.fs-tree-item:is([aria-checked="true"],[aria-checked="mixed"]) > .fs-tree-row > .fs-check{forced-color-adjust:none;background:Highlight;color:HighlightText}}';

export const TREE_VIEW_STYLE: readonly string[] = [CHOICE_CSS, SPINNER_CSS, ...IconPart.css, OWN_CSS];
export const treeClass = (lines: boolean | undefined): string => (lines ? 'fs-tree has-lines' : 'fs-tree');
