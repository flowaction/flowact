// TileLayout: cards on a grid that a person moves and sizes, by pointer, by key and from a menu. The frameworks draw the
// cards in the order of the layout and hold it; this shows a change while it is made and hands over the new layout.
// The places are grid lines in custom properties, so a page from a server stands right before any script runs.
import { activeIn } from '@flowact/dom/internal';
import { edgeScroll } from './edge-scroll.ts';
import { INNER_BUTTON } from './input.ts';
import type { MenuEntry } from './menu.ts';
import { adoptWith } from './style.ts';
import { STORE_CSS } from './submit.ts';
import { moveTile, placeTiles, sameTiles, stepTile, type TileItem, type TilePlace, type TileStep } from './tile-places.ts';
import type { Attrs } from './types.ts';

/** A place as a person counts it: `column` and `row` from 1. */
export interface TileSpot {
  readonly column: number;
  readonly row: number;
  readonly width: number;
  readonly height: number;
  /** How many columns the layout has. */
  readonly columns: number;
}
export interface TileLayoutMessages {
  /** The name of the handle of a card. */
  move: (label: string) => string;
  /** Tells how to use a handle. */
  hint: string;
  /** The name of the button that opens the menu of a card. */
  arrange: (label: string) => string;
  moveLeft: string;
  moveRight: string;
  moveUp: string;
  moveDown: string;
  wider: string;
  narrower: string;
  taller: string;
  shorter: string;
  /** Read out while a card moves. */
  lifted: (label: string, at: TileSpot) => string;
  moved: (label: string, at: TileSpot) => string;
  resized: (label: string, at: TileSpot) => string;
  dropped: (label: string, at: TileSpot) => string;
  canceled: (label: string) => string;
  /** A step that leads nowhere, such as left in the first column. */
  blocked: (label: string) => string;
}
export const TILE_LAYOUT_MESSAGES: TileLayoutMessages = {
  move: (label) => `Move ${label}`,
  hint: 'Press Enter to pick up, the arrow keys to move, Shift and the arrow keys to resize, Enter to drop and Escape to cancel.',
  arrange: (label) => `Arrange ${label}`,
  moveLeft: 'Move left',
  moveRight: 'Move right',
  moveUp: 'Move up',
  moveDown: 'Move down',
  wider: 'Make wider',
  narrower: 'Make narrower',
  taller: 'Make taller',
  shorter: 'Make shorter',
  lifted: (label, { row, column, columns }) => `${label} picked up, row ${row}, column ${column} of ${columns}`,
  moved: (label, { row, column, columns }) => `${label}, row ${row}, column ${column} of ${columns}`,
  resized: (label, { width, height }) => `${label}, ${width} columns by ${height} rows`,
  dropped: (label, { row, column, columns }) => `${label} dropped at row ${row}, column ${column} of ${columns}`,
  canceled: (label) => `${label} is back where it was`,
  blocked: (label) => `${label} cannot go further`,
};
export interface TileLayoutProps<T extends TileItem = TileItem> {
  /** The cards. Their order does not matter: the layout has the order. */
  items: readonly T[];
  /** The accessible name of the layout. */
  label: string;
  /** Where each card stands. A card without a place goes where there is room, and what cannot be read is repaired. */
  layout?: readonly TilePlace[];
  defaultLayout?: readonly TilePlace[];
  /** Once a card is dropped and after each step of its menu, with every card in reading order, for saving. */
  onLayoutChange?: (layout: TilePlace[]) => void;
  /** 12 unless said. */
  columns?: number;
  /** The height of a row in px. 80 unless said. */
  rowHeight?: number;
  /** The cards stay, without handles and menus. */
  readOnly?: boolean;
  messages?: Partial<TileLayoutMessages>;
}
/** What a framework package hands over on every render. `layout` is what `tilesOf` gave. */
export interface TileLayoutState {
  readonly items: readonly TileItem[];
  readonly layout: readonly TilePlace[];
  readonly columns?: number | undefined;
  readonly readOnly?: boolean | undefined;
  readonly messages?: Partial<TileLayoutMessages> | undefined;
  readonly onChange: (layout: TilePlace[]) => void;
}
export interface TileLayoutHandle {
  update(state: TileLayoutState): void;
  /** One step from the menu of a card. */
  step(id: string, step: TileStep): void;
  destroy(): void;
}

export const TILE_LAYOUT_CLASS = {
  root: 'fs-tiles-box',
  list: 'fs-tiles',
  tile: 'fs-card fs-tile',
  head: 'fs-tile-head',
  handle: 'fs-btn fs-tile-handle',
  title: 'fs-tile-title',
  menu: 'fs-tile-menu',
  body: 'fs-tile-body',
  corner: 'fs-tile-size',
} as const;
export const TILE_LAYOUT_CSS =
  STORE_CSS +
  '.fs-tiles-box{position:relative;min-width:0;container-type:inline-size}.fs-tiles{position:relative;display:grid;grid-template-columns:repeat(var(--tile-columns),minmax(0,1fr));grid-auto-rows:var(--tile-row);gap:16px;margin:0;padding:0;list-style:none}' +
  '.fs-tile,.fs-tile-landing{box-sizing:border-box;min-width:0;min-height:0;grid-column:calc(var(--tile-x) + 1)/span var(--tile-width);grid-row:calc(var(--tile-y) + 1)/span var(--tile-height)}' +
  '.fs-tile{position:relative;display:flex;flex-direction:column;overflow:clip}.fs-tile-head{display:flex;align-items:center;gap:4px;flex:none;min-height:40px;padding:4px 8px 0 12px;user-select:none}.fs-tile-head:dir(rtl){padding:4px 12px 0 8px}.fs-tile-head:has(> .fs-tile-handle){padding-inline-start:6px;cursor:grab}' +
  '.fs-tile-title{flex:1;min-width:0;overflow:hidden;font-size:14px;font-weight:600;line-height:1.4;text-overflow:ellipsis;white-space:nowrap}.fs-tile-body{flex:1;min-height:0;padding:8px 12px 12px;overflow:auto}' +
  '.fs-btn.fs-tile-handle{--_fg:var(--fs-muted-fg);cursor:grab;touch-action:none}.fs-tile-size{position:absolute;inset-block-end:0;inset-inline-end:0;width:24px;height:24px;cursor:nwse-resize;touch-action:none}.fs-tile-size:dir(rtl){cursor:nesw-resize}' +
  '.fs-tile-size::after{content:"";position:absolute;inset-block-end:5px;inset-inline-end:5px;width:8px;height:8px;border:solid var(--fs-muted-fg);border-width:0 2px 2px 0}.fs-tile-size:dir(rtl)::after{border-width:0 0 2px 2px}' +
  '.fs-tile.is-lifted{z-index:2;border-color:var(--fs-primary);box-shadow:var(--fs-elev-popover)}.fs-tiles.is-dragging{user-select:none}.fs-tiles.is-dragging :is(.fs-tile-head,.fs-tile-handle){cursor:grabbing}.fs-tiles.is-dragging .fs-tile-body{pointer-events:none}' +
  '.fs-tile-landing{z-index:1;border:2px dashed var(--fs-primary);border-radius:var(--fs-radius-card);background:var(--fs-primary-subtle)}' +
  // Too narrow for columns: the cards stand in the order of the page, and a card is arranged from its menu.
  '@container (width < 640px){.fs-tiles{grid-template-columns:minmax(0,1fr)}.fs-tile{grid-column:1;grid-row:auto/span var(--tile-height)}.fs-tile-handle,.fs-tile-size{display:none}.fs-tile-head:has(> .fs-tile-handle){padding-inline-start:12px;cursor:auto}}' +
  '@media (forced-colors:active){.fs-tile.is-lifted{outline:2px solid Highlight}.fs-tile-landing{border-color:Highlight}.fs-tile-size::after{border-color:ButtonText}}';
const adopt = adoptWith(TILE_LAYOUT_CSS);

/** 12 columns unless the app says a number. */
const gridOf = ({ items, columns = 12 }: Pick<TileLayoutState, 'items' | 'columns'>) => ({ items, columns: columns >= 1 ? Math.round(columns) : 12 });
/** The cards to draw, in the order of the page, each with its item. */
export function tilesOf<T extends TileItem>(items: readonly T[], layout: readonly TilePlace[] | undefined, columns: number | undefined): { layout: TilePlace[]; cards: { item: T; place: TilePlace }[] } {
  const placed = placeTiles(gridOf({ items, columns }), layout);
  const byId = new Map(items.map((item) => [item.id, item]));
  return { layout: placed, cards: placed.map((place) => ({ item: byId.get(place.id) as T, place })) };
}
/** The custom properties of the list and of a card. */
export const tileListStyle = (columns: number | undefined, rowHeight: number | undefined): Record<string, string> => ({ '--tile-columns': `${gridOf({ items: [], columns }).columns}`, '--tile-row': `${rowHeight ?? 80}px` });
export const tileStyle = ({ x, y, width, height }: TilePlace): Record<string, string> => ({ '--tile-x': `${x}`, '--tile-y': `${y}`, '--tile-width': `${width}`, '--tile-height': `${height}` });
export const tileHandleAttrs = (item: TileItem, messages: Partial<TileLayoutMessages> | undefined): Attrs => ({
  ...INNER_BUTTON,
  'data-size': 'sm',
  'data-handle': '',
  'aria-label': (messages?.move ?? TILE_LAYOUT_MESSAGES.move)(item.label),
});
/** Every step in single presses. The menu stays open, so a card goes several steps without opening it again. */
export function tileMenu(messages: Partial<TileLayoutMessages> | undefined, run: (step: TileStep) => void): MenuEntry[] {
  const say = { ...TILE_LAYOUT_MESSAGES, ...messages };
  const entry = (label: string, step: TileStep): MenuEntry => ({ label, value: step, closeOnSelect: false, onSelect: () => run(step) });
  return [entry(say.moveLeft, 'left'), entry(say.moveRight, 'right'), entry(say.moveUp, 'up'), entry(say.moveDown, 'down'), { type: 'separator' }, entry(say.wider, 'wider'), entry(say.narrower, 'narrower'), entry(say.taller, 'taller'), entry(say.shorter, 'shorter')];
}

const MOVES: Readonly<Record<string, readonly [plain: TileStep, shift: TileStep]>> = { ArrowLeft: ['left', 'narrower'], ArrowRight: ['right', 'wider'], ArrowUp: ['up', 'shorter'], ArrowDown: ['down', 'taller'] };
const SIDES: Partial<Record<TileStep, TileStep>> = { left: 'right', right: 'left' };
let count = 0;

/** `box` holds the list, and room beside it for what is only read out. */
export function mountTiles(box: HTMLElement, first: TileLayoutState): TileLayoutHandle {
  adopt(box);
  const root = box.firstElementChild as HTMLElement;
  const doc = root.ownerDocument;
  const view = doc.defaultView as Window;
  const hint = doc.createElement('span');
  hint.id = `fs-tiles-${++count}`;
  hint.hidden = true;
  const status = doc.createElement('span');
  status.className = 'fs-unseen';
  status.setAttribute('role', 'status');
  box.append(hint, status);
  const landing = doc.createElement('li');
  landing.className = 'fs-tile-landing';
  landing.setAttribute('aria-hidden', 'true');

  let state = first;
  /** The card in hand: where it is asked to go, and the layout that gives. Every step starts from the layout of the app. */
  let lifted: { want: TilePlace; layout: readonly TilePlace[] } | undefined;
  /** The pointer that drags, and where it took hold, in px from the corner of the list. */
  let drag: { id: number; card: string; sizing: boolean; startX: number; startY: number; x: number; y: number; moved: boolean; stop: () => void } | undefined;
  /** The click that ends a drag is not a press of the handle. */
  let dragged = false;
  /** What moving a card in the page takes from it, put back once the framework drew the new order. */
  let keep: (() => void) | undefined;
  let waiting = 0;

  const say = () => ({ ...TILE_LAYOUT_MESSAGES, ...state.messages });
  const rtl = () => view.getComputedStyle(root).direction === 'rtl';
  const cards = () => [...root.querySelectorAll<HTMLElement>(':scope > [data-tile]')];
  const cardOf = (id: string) => cards().find((card) => card.dataset['tile'] === id);
  const handleOf = (card: Element | undefined) => card?.querySelector<HTMLElement>(':scope > .fs-tile-head > [data-handle]') ?? undefined;
  const itemOf = (id: string) => state.items.find((item) => item.id === id);
  const placeIn = (layout: readonly TilePlace[], id: string) => layout.find((place) => place.id === id) as TilePlace;
  const tell = (what: 'lifted' | 'moved' | 'resized' | 'dropped', id: string, layout: readonly TilePlace[]) => {
    const { x, y, width, height } = placeIn(layout, id);
    status.textContent = say()[what](itemOf(id)?.label ?? id, { column: x + 1, row: y + 1, width, height, columns: gridOf(state).columns });
  };
  const put = (el: HTMLElement, place: TilePlace) => {
    for (const [name, value] of Object.entries(tileStyle(place))) if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  };
  /** The card under a handle, a head or a corner that can be dragged. */
  const grabbed = (e: Event) => {
    const target = e.target as Element;
    const card = target.closest<HTMLElement>('[data-tile]');
    const handle = handleOf(card ?? undefined);
    // Without a handle the card is fixed, and without a box for it the cards are stacked.
    if (!card || card.parentElement !== root || !handle?.getClientRects().length) return undefined;
    const part = target.closest('[data-handle],.fs-tile-size,.fs-tile-head,button,a,input,select,textarea');
    const sizing = part?.classList.contains('fs-tile-size') === true;
    if (!part || part.closest('[data-tile]') !== card || (part !== handle && !sizing && !part.classList.contains('fs-tile-head'))) return undefined;
    return { card, handle, sizing, onHandle: part === handle };
  };

  /** Puts every card where the layout in sight says, and lets the ones that jumped slide there. */
  function draw(slide = false, layout = lifted?.layout ?? state.layout) {
    const byPointer = drag?.moved && !drag.sizing ? drag : undefined;
    const all = cards();
    const slow = slide && !view.matchMedia('(prefers-reduced-motion:reduce)').matches;
    const before = slow ? all.map((card) => card.getBoundingClientRect()) : [];
    for (const card of all) {
      const id = card.dataset['tile'] as string;
      const place = layout.find((one) => one.id === id);
      if (!place) continue;
      const own = id === lifted?.want.id;
      const loose = own && byPointer;
      put(card, loose ? placeIn(state.layout, id) : place);
      const at = root.getBoundingClientRect();
      card.style.transform = loose ? `translate(${byPointer.x - at.left - byPointer.startX}px,${byPointer.y - at.top - byPointer.startY}px)` : '';
      card.classList.toggle('is-lifted', own);
    }
    if (byPointer && lifted) {
      put(landing, placeIn(layout, lifted.want.id));
      if (landing.parentElement !== root) root.append(landing);
    } else landing.remove();
    if (slow)
      all.forEach((card, at) => {
        const from = before[at] as DOMRect;
        const to = card.getBoundingClientRect();
        if (card.classList.contains('is-lifted') || (from.left === to.left && from.top === to.top)) return;
        card.animate([{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px)` }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
      });
  }
  function dress() {
    hint.textContent = say().hint;
    for (const card of cards()) handleOf(card)?.setAttribute('aria-describedby', hint.id);
  }
  function release() {
    root.classList.remove('is-dragging');
    drag?.stop();
    drag = undefined;
    lifted = undefined;
  }

  function lift(id: string) {
    lifted = { want: placeIn(state.layout, id), layout: state.layout };
    tell('lifted', id, state.layout);
    draw();
  }
  function cancel() {
    if (!lifted) return;
    const { id } = lifted.want;
    dragged = drag?.moved === true;
    release();
    draw(true);
    status.textContent = say().canceled(itemOf(id)?.label ?? id);
  }
  /** Hands the layout over. The cards already stand there, and go back if the app keeps the old one. */
  function commit(layout: readonly TilePlace[]) {
    if (sameTiles(layout, state.layout)) return;
    // A card that moves in the page loses its focus, and what scrolls in it goes back to the start.
    const now = activeIn(root);
    const within = now && root.contains(now) ? (now as HTMLElement) : undefined;
    const scrolled = [...root.querySelectorAll('*')].filter((el) => el.scrollTop || el.scrollLeft).map((el) => [el, el.scrollTop, el.scrollLeft] as const);
    keep = () => {
      for (const [el, top, left] of scrolled) if (el.scrollTop !== top || el.scrollLeft !== left) el.scrollTo({ top, left, behavior: 'instant' });
      const at = activeIn(root);
      if (within?.isConnected && (!at || at === doc.body)) within.focus({ preventScroll: true });
    };
    state.onChange([...layout]);
    view.clearTimeout(waiting);
    waiting = view.setTimeout(() => {
      keep = undefined;
      if (!lifted) draw();
    }, 100);
  }
  function drop() {
    if (!lifted) return;
    const { want, layout } = lifted;
    release();
    draw(true, layout);
    tell('dropped', want.id, layout);
    commit(layout);
  }

  /** One step of the card in hand. Left and right are those of the screen. */
  function go(step: TileStep, held: NonNullable<typeof lifted>): boolean {
    const { id } = held.want;
    const next = stepTile(gridOf(state), state.layout, held.layout, held.want, (rtl() && SIDES[step]) || step);
    if (!next) {
      status.textContent = say().blocked(itemOf(id)?.label ?? id);
      return false;
    }
    lifted = next;
    draw(true);
    tell(/er$/.test(step) ? 'resized' : 'moved', id, next.layout);
    return true;
  }
  /** Where the pointer asks the card to go. */
  function aim() {
    if (!drag || !lifted) return;
    const at = root.getBoundingClientRect();
    const gap = Number.parseFloat(view.getComputedStyle(root).columnGap) || 0;
    const { columns } = gridOf(state);
    const dx = ((drag.x - at.left - drag.startX) * (rtl() ? -1 : 1)) / ((at.width + gap) / columns);
    const dy = (drag.y - at.top - drag.startY) / (Number.parseFloat(view.getComputedStyle(root).gridAutoRows) + gap);
    const start = placeIn(state.layout, drag.card);
    const want = drag.sizing ? { ...start, width: start.width + Math.round(dx), height: start.height + Math.round(dy) } : { ...start, x: start.x + Math.round(dx), y: start.y + Math.round(dy) };
    const layout = moveTile(gridOf(state), state.layout, want, drag.sizing);
    const same = sameTiles(layout, lifted.layout);
    lifted = { want, layout };
    draw(!same);
    if (!same) tell(drag.sizing ? 'resized' : 'moved', drag.card, layout);
  }

  const onDown = (e: PointerEvent) => {
    dragged = false;
    const hit = grabbed(e);
    // A finger on the head scrolls the page. The handle and the corner take it.
    if (!hit || e.button !== 0 || !e.isPrimary || (e.pointerType === 'touch' && !hit.onHandle && !hit.sizing)) return;
    const at = root.getBoundingClientRect();
    drag = { id: e.pointerId, card: hit.card.dataset['tile'] as string, sizing: hit.sizing, startX: e.clientX - at.left, startY: e.clientY - at.top, x: e.clientX, y: e.clientY, moved: false, stop: () => {} };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const own = drag;
    const far = Math.hypot(e.clientX - own.x, e.clientY - own.y);
    if (!own.moved) {
      if (far < 4) return;
      // A card picked up by a press before gives way to this one.
      if (lifted) cancel();
      drag = own;
      own.moved = true;
      lift(own.card);
      root.classList.add('is-dragging');
      own.stop = edgeScroll(root, () => own.y, aim);
    }
    own.x = e.clientX;
    own.y = e.clientY;
    aim();
  };
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) return void (drag = undefined);
    dragged = true;
    drop();
  };
  const onLost = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) cancel();
    else drag = undefined;
  };
  /** A press of the handle, Enter or Space: picks up, and drops. */
  const onClick = (e: MouseEvent) => {
    const hit = grabbed(e);
    // A click by key has no count, and never ends a drag.
    if ((dragged && e.detail > 0) || !hit?.onHandle) return void (dragged = false);
    if (lifted) return drop();
    lift(hit.card.dataset['tile'] as string);
    // WebKit does not focus a button that was clicked.
    hit.handle.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent) => {
    if (!lifted || e.isComposing) return;
    if (e.key === 'Tab') return cancel();
    if (e.key === 'Escape') cancel();
    else {
      const step = MOVES[e.key]?.[e.shiftKey ? 1 : 0];
      if (!step || e.ctrlKey || e.metaKey || e.altKey || drag?.moved) return;
      const mirrored = e.shiftKey && rtl() && /^Arrow(Left|Right)$/.test(e.key);
      go(mirrored ? (step === 'wider' ? 'narrower' : 'wider') : step, lifted);
      cardOf(lifted.want.id)?.scrollIntoView({ block: 'nearest' });
    }
    e.preventDefault();
    e.stopPropagation();
  };
  const onAway = (e: Event) => {
    if (lifted && !drag?.moved && !handleOf(cardOf(lifted.want.id))?.contains(e.composedPath()[0] as Node)) cancel();
  };

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onLost);
  root.addEventListener('lostpointercapture', onLost);
  root.addEventListener('click', onClick);
  // Captured on the page: during a drag focus may be elsewhere, and a dialog around must not take the Escape.
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('pointerdown', onAway, true);
  dress();

  return {
    update(next) {
      const same = sameTiles(next.layout, state.layout) && gridOf(next).columns === gridOf(state).columns;
      if (!same || next.readOnly || (lifted && next.items.find((item) => item.id === lifted?.want.id)?.fixed)) release();
      state = next;
      draw();
      dress();
      if (same) return;
      keep?.();
      keep = undefined;
    },
    step(id, step) {
      if (lifted) cancel();
      if (!state.layout.some((place) => place.id === id)) return;
      const held = { want: placeIn(state.layout, id), layout: state.layout };
      if (!go(step, held)) return;
      const { layout } = lifted as unknown as typeof held;
      lifted = undefined;
      cardOf(id)?.classList.remove('is-lifted');
      commit(layout);
    },
    destroy() {
      release();
      view.clearTimeout(waiting);
      landing.remove();
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onLost);
      root.removeEventListener('lostpointercapture', onLost);
      root.removeEventListener('click', onClick);
      doc.removeEventListener('keydown', onKey, true);
      doc.removeEventListener('pointerdown', onAway, true);
      hint.remove();
      status.remove();
    },
  };
}
