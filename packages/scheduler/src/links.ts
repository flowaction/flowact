/**
 * Links between events in the timeline views: lines routed as the Gantt's, drawn by pointer and keys, chosen and
 * deleted. Apart from view.ts and passed as the `links` option, so a scheduler without links does not bundle them.
 */
import type { Draft, Id, Store } from '@flowact/data';
import { arrowMarker, edgeScroll, holdPan, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX, rootOf, type EdgeScroll } from '@flowact/dom/internal';
import { writeField, type LinkType, type Predecessor } from '@flowact/scheduling';
import { dragStep, IDLE, type BarSide, type DragConfig, type DragState, type LinkHandle } from '@flowact/timeline';
import { followLinks, linkEnds, linkLines, linkProblem, linkType, longestMiddle, nextLink, readLinks, readPredecessors, type ItemLink, type LinkBox, type LinkLine, type LinkRow, type PredecessorsField } from '@flowact/timeline/internal';
import { adoptStyle } from '@flowact/ui-css';
import { itemStart } from '@flowact/virtual';
import type { Occurrence } from './events.ts';
import { DEFAULT_LINK_MESSAGES, type SchedulerLinkMessages } from './link-messages.ts';
import type { LaneNav, SchedulerOptions, Timeline } from './view.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LINE = 'var(--fs-sched-link,var(--fs-time-dependency,#57606a))';
const CHOSEN = 'var(--fs-selection-line,var(--fs-sched-ev-line))';
const HANDLE_PX = 10;
const COARSE_PX = 24;
/** Height of the "+K" line under the lanes of a row. */
const MORE_PX = 18;

const STYLE = `
.fs-sched-links{position:absolute;left:0;top:0;width:100%;overflow:hidden;pointer-events:none}
.fs-sched-links path{fill:none;stroke:${LINE};stroke-width:1.5}
.fs-sched-links path[data-hit]{stroke:transparent;stroke-width:10;pointer-events:stroke;cursor:pointer}
@media (pointer:coarse){.fs-sched-links path[data-hit]{stroke-width:${COARSE_PX}}}
.fs-sched-links path[data-selected]{stroke:${CHOSEN};stroke-width:3}
.fs-sched-unlink{position:absolute;z-index:1;width:${COARSE_PX}px;height:${COARSE_PX}px;margin:-${COARSE_PX / 2}px 0 0 -${COARSE_PX / 2}px;padding:0;border-radius:50%;border:1px solid ${CHOSEN};background:var(--fs-sched-bg,var(--fs-bg,#fff));color:var(--fs-sched-fg,var(--fs-fg,#1f2328));cursor:pointer}
.fs-sched-unlink::before,.fs-sched-unlink::after{content:'';position:absolute;left:50%;top:50%;width:10px;height:2px;margin:-1px 0 0 -5px;background:currentColor;rotate:45deg}
.fs-sched-unlink::after{rotate:-45deg}
/* Each row stacks on its own, so the one that holds the button goes over the rows the button reaches into. */
.fs-sched-lrow:has(.fs-sched-unlink){z-index:1}
.fs-sched-linkend{position:absolute;z-index:1;box-sizing:border-box;border-radius:50%;background:var(--fs-sched-bg,var(--fs-bg,#fff));border:2px solid var(--fs-sched-ev-line);cursor:crosshair}
.fs-sched-linkend[hidden]{display:none}
.fs-sched-linkdraft{position:absolute;z-index:4;overflow:hidden;pointer-events:none}
.fs-sched-linkdraft svg{width:100%;height:100%}
.fs-sched-linkdraft path{fill:none;stroke:${LINE};stroke-width:1.5;stroke-dasharray:4 3}
.fs-sched-linkdraft[data-refused] path{stroke:var(--fs-danger,#dc2626)}
@media (forced-colors:active){.fs-sched-links path[data-selected]{stroke:Highlight}.fs-sched-unlink::before,.fs-sched-unlink::after{background:ButtonText;forced-color-adjust:none}}
`;

/** What `SchedulerOptions.canLink` is asked about: the two records and the type of the link between them. */
export interface SchedulerLinkQuery<R> {
  readonly source: R;
  readonly target: R;
  readonly type: LinkType;
}

/** What the scheduler hands its links. Called by the scheduler, not by apps: it may gain and lose members in any release. */
export interface SchedulerLinksContext<R> {
  readonly root: HTMLElement;
  readonly main: HTMLElement;
  readonly store: Store<R>;
  readonly options: Pick<SchedulerOptions<R>, 'fields' | 'title' | 'messages' | 'readOnly' | 'canLink' | 'onLinkSelectionChange'>;
  readonly rtl: boolean;
  lane(): number;
  timeline(): Timeline | null;
  /** The scrolling element of the timeline. */
  grid(): HTMLElement | undefined;
  occOf(el: Element | null): Occurrence | undefined;
  /** True after saying that the record is read only. */
  locked(id: Id): boolean;
  /** Whether a move, a create, or an editor has the keys and the pointer. */
  busy(): boolean;
  /** The one selected record, for the handles a finger uses. */
  selected(): Id | undefined;
  nav(row: number): readonly LaneNav[];
  focus(row: number, nav: string): boolean;
  write(write: (d: Draft<R>) => void): boolean;
  refused(title: string): string;
  announce(text: string): void;
}

/** What the scheduler calls of its links; see `SchedulerLinksContext`. */
export interface SchedulerLinkPart {
  lines(): readonly LinkLine[];
  /** The lines that cross `row`, to go under its events. */
  row(row: number): Element | null;
  /** What the name of an event says of its links. */
  describe(id: Id): string;
  /** The scheduler was drawn again, or its selection changed. */
  drawn(): void;
  place(): void;
  /** True for a press and a key that are the links' own. */
  down(e: PointerEvent): boolean;
  key(e: KeyboardEvent): boolean;
  active(): boolean;
  help(): string;
  getSelection(): readonly string[];
  setSelection(ids: readonly string[]): void;
  destroy(): void;
}

/** The `links` option's type; `schedulerLinks` is the one there is. */
export type SchedulerLinks<R> = (context: SchedulerLinksContext<R>) => SchedulerLinkPart;

/** A drawn event: the resource or day row it is in, its lane there, and its span from the start of the time axis. */
type Drawn = LinkBox & { readonly lane: number; readonly top: number };

/**
 * The lines of `links` over the rows `tl` drew, in px from the start of the time axis and the top of the first row.
 * A record with more than one drawn event, a series, is joined at the earliest one, and one drawn in several rows, of
 * the resources it is assigned to, in the first of them. An event over several days of the day timeline is left where
 * it ends and entered where it starts.
 */
export function timelineLinks(tl: Pick<Timeline, 'rows' | 'layout' | 'axis' | 'head' | 'lanes' | 'days'>, lane: number, links: readonly ItemLink[]): LinkLine[] {
  const rows: LinkRow[] = [];
  const first = new Map<Id, { readonly start: number; readonly box: LinkBox }>();
  const last = new Map<Id, LinkBox>();
  tl.layout.forEach((r, i) => {
    const top = itemStart(tl.axis, i);
    const bottom = itemStart(tl.axis, i + 1);
    const at = rows.length;
    const held: LinkRow['boxes'][number][][] = [];
    for (const p of r.items) {
      (held[p.lane] ??= []).push(p);
      const { id, start } = p.occurrence;
      const was = first.get(id);
      const box = { row: at + p.lane, x: p.x, width: p.width };
      if (!was || start < was.start) first.set(id, { start, box });
      if (!was || start < was.start || (tl.days && start === was.start)) last.set(id, box);
    }
    const lanes = Math.max(1, held.length, r.more.length ? tl.lanes : 0);
    const boxTop = top + 2 + tl.head(i);
    for (let l = 0; l < lanes; l++) {
      const y = boxTop + l * lane;
      rows.push({ y0: l ? y - 1 : top - 0.5, y1: l < lanes - 1 || r.more.length ? y + lane - 1 : bottom - 0.5, y: y + (lane - 2) / 2, boxes: held[l] ?? [] });
    }
    if (r.more.length) rows.push({ y0: boxTop + lanes * lane - 1, y1: bottom - 0.5, y: boxTop + lanes * lane + MORE_PX / 2, boxes: r.more });
  });
  return linkLines(links, rows, (id, side) => (side === 'end' ? last.get(id) : first.get(id)?.box));
}

let instances = 0;

/**
 * The `links` option: draws the links of `EventFields.predecessors` in the resource timelines and the day timeline, and
 * lets the user make, choose, and delete them. A separate export, so a scheduler without it does not bundle it.
 */
export function schedulerLinks<R>(core: SchedulerLinksContext<R>): SchedulerLinkPart {
  const { root, main, store, options, rtl } = core;
  const doc = root.ownerDocument;
  const win = doc.defaultView as Window;
  const field = options.fields.predecessors as PredecessorsField<R> | undefined;
  if (field === undefined) throw new RangeError('links needs fields.predecessors');
  const msgs: SchedulerLinkMessages = { ...DEFAULT_LINK_MESSAGES, ...options.messages };
  adoptStyle(root, STYLE);
  const coarse: Pick<MediaQueryList, 'matches'> = win.matchMedia('(pointer:coarse)');
  const uid = `fs-sched-link-${++instances}`;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    e.className = cls;
    return e;
  };
  const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] => {
    const e = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  /** The arrow heads the lines of every row point to. */
  const heads = svgEl('svg', { 'aria-hidden': 'true', width: '0', height: '0', style: 'position:absolute' });
  heads.append(arrowMarker(doc, uid, LINE), arrowMarker(doc, `${uid}-s`, CHOSEN));
  root.append(heads);

  const titleOf = (id: Id): string => {
    const r = store.get(id);
    return r === undefined ? String(id) : options.title(r);
  };
  /** A field read by a function is only drawn. `readOnly: true` is the whole scheduler. */
  const editable = (): boolean => typeof field !== 'function' && options.readOnly !== true;

  // The links, read again when the store changed.
  let version = -1;
  let links: ItemLink[] = [];
  let into = new Map<Id, ItemLink[]>();
  let out = new Map<Id, ItemLink[]>();
  let chosen = new Map<string, ItemLink>();
  const report = (): void => options.onLinkSelectionChange?.({ ids: [...chosen.keys()] });
  const read = (): void => {
    if (store.version === version) return;
    version = store.version;
    links = readLinks(store, field);
    into = new Map();
    out = new Map();
    for (const l of links) {
      for (const [by, id] of [[into, l.target], [out, l.source]] as const) {
        const list = by.get(id);
        if (list) list.push(l);
        else by.set(id, [l]);
      }
    }
  };
  let drawnOn: Timeline | null = null;
  let lines: readonly LinkLine[] = [];
  const linesNow = (): readonly LinkLine[] => {
    const tl = core.timeline();
    read();
    if (tl !== drawnOn) {
      drawnOn = tl;
      lines = tl ? timelineLinks(tl, core.lane(), links) : [];
    }
    return lines;
  };

  const marker = (on: boolean): string => `url(#${uid}${on ? '-s' : ''})`;
  function row(i: number): Element | null {
    const tl = core.timeline() as Timeline;
    const top = itemStart(tl.axis, i);
    const bottom = itemStart(tl.axis, i + 1);
    // Limit: a scan of every line for each row that scrolls in; an interval index (`indexIntervals`) if links reach the tens of thousands.
    const crossing = linesNow().filter((l) => l.top <= bottom + 1 && l.bottom >= top - 1);
    if (!crossing.length) return null;
    const svg = svgEl('svg', { class: 'fs-sched-links', 'aria-hidden': 'true', height: String(bottom - top) });
    for (const l of crossing) {
      let d = '';
      for (let k = 0; k < l.points.length; k += 2) d += `${k ? 'L' : 'M'}${rtl ? tl.width - l.points[k]! : l.points[k]},${l.points[k + 1]! - top}`;
      const on = chosen.has(l.id);
      const line = svgEl('path', { d, 'data-link': l.id, 'marker-end': marker(on) });
      line.toggleAttribute('data-selected', on);
      svg.append(line, svgEl('path', { d, 'data-link': l.id, 'data-hit': '' }));
    }
    return svg;
  }

  const unlink = el('button', 'fs-sched-unlink');
  unlink.type = 'button';
  // Delete does the same from the event that holds the focus.
  unlink.tabIndex = -1;
  unlink.setAttribute('aria-label', msgs.unlink);
  const ends = (['start', 'end'] as const).map((side) => {
    const e = el('div', 'fs-sched-linkend');
    e.dataset.side = side;
    return e;
  });
  /** The event the pointer is over, by its `data-nav`. */
  let hovered: string | undefined;
  let handled: Spot | undefined;

  /** An event box by its `data-nav`, which holds its row. */
  interface Spot {
    readonly nav: string;
    readonly id: Id;
    readonly row: number;
  }
  const spotOf = (e: Element | null): Spot | undefined => {
    const box = e?.closest<HTMLElement>('.fs-sched-ev');
    const o = core.timeline() && box ? core.occOf(box) : undefined;
    return o && { nav: box!.dataset.nav!, id: o.id, row: Number(box!.dataset.row) };
  };
  const drawnAt = ({ nav, row }: Spot): Drawn | undefined => {
    const tl = core.timeline();
    const p = tl?.layout[row]?.items.find((p) => `${p.occurrence.id}@${p.occurrence.start}/r${row}` === nav);
    return p && { row, x: p.x, width: p.width, lane: p.lane, top: itemStart(tl!.axis, row) + 2 + tl!.head(row) + p.lane * core.lane() };
  };
  const laneAt = (row: number): HTMLElement | null => core.grid()?.querySelector<HTMLElement>(`.fs-sched-lrow:not([hidden]) > .fs-sched-lane[data-row="${row}"]`) ?? null;

  /** Puts the two handles on the event they belong to, and the delete button on the first chosen line that can go. */
  function place(): void {
    const tl = core.timeline();
    const open = tl !== null && !session && !core.busy() && editable();
    const one = open && coarse.matches ? core.selected() : undefined;
    // A finger has no hover, so its handles follow the one selected event, the focused box of it first.
    const boxes = one === undefined ? [] : [...main.querySelectorAll<HTMLElement>('.fs-sched-lrow:not([hidden]) .fs-sched-ev[data-selected]')];
    const box = coarse.matches ? (boxes.find((b) => b === (b.getRootNode() as Document).activeElement) ?? boxes[0]) : hovered === undefined ? undefined : main.querySelector(`.fs-sched-lrow:not([hidden]) [data-nav="${CSS.escape(hovered)}"]`);
    handled = open ? spotOf(box ?? null) : undefined;
    const at = handled && drawnAt(handled);
    const lane = handled && laneAt(handled.row);
    const px = coarse.matches ? COARSE_PX : HANDLE_PX;
    for (const e of ends) {
      if (!at || !lane) {
        e.remove();
        continue;
      }
      const x = e.dataset.side === 'start' ? at.x - px + 1 : at.x + at.width - 1;
      const y = at.top - itemStart(tl!.axis, at.row) + (core.lane() - 2 - px) / 2;
      e.style.cssText = `width:${px}px;height:${px}px;top:${y}px;inset-inline-start:${Math.min(Math.max(x, 0), tl!.width - px)}px`;
      if (e.parentElement !== lane) lane.append(e);
    }
    const line = open && chosen.size ? linesNow().find((l) => chosen.has(l.id)) : undefined;
    const mid = line && longestMiddle(line.points);
    const row = mid ? tl!.rows.findIndex((_, i) => itemStart(tl!.axis, i + 1) >= mid.y) : -1;
    const under = row < 0 ? null : laneAt(row);
    if (!mid || !under) return unlink.remove();
    unlink.style.left = `${rtl ? tl!.width - mid.x : mid.x}px`;
    unlink.style.top = `${mid.y - itemStart(tl!.axis, row)}px`;
    if (unlink.parentElement !== under) under.append(unlink);
  }
  const paint = (): void => {
    for (const p of main.querySelectorAll<SVGPathElement>('.fs-sched-links path:not([data-hit])')) {
      const on = chosen.has(p.dataset.link!);
      p.toggleAttribute('data-selected', on);
      p.setAttribute('marker-end', marker(on));
    }
    place();
  };

  const choose = (next: Map<string, ItemLink>): void => {
    chosen = next;
    paint();
    report();
    const l = [...next.values()].at(-1);
    if (l) core.announce(msgs.linkSelected(titleOf(l.source), titleOf(l.target), l.type));
  };
  /** Deletes the chosen links in one undo step, or says which event that waits is read only and deletes none. */
  function removeChosen(): void {
    read();
    follow();
    const picked = [...chosen.values()];
    if (!picked.length || !editable() || picked.some((l) => core.locked(l.target))) return;
    const [{ source, target, type }] = picked as [ItemLink];
    const said = msgs.unlinked(picked.length, titleOf(source), titleOf(target), type);
    const gone = new Set(picked.map((l) => l.id));
    const ok = core.write((d) => {
      for (const id of new Set(picked.map((l) => l.target))) d.update(id, (r) => writeField<R, readonly Predecessor[]>(r, field as never, readPredecessors(r, field!).filter((_, i) => !gone.has(`${String(id)}:${i}`))));
    });
    core.announce(ok ? said : core.refused(titleOf(target)));
  }
  /** Keeps the chosen links chosen after the store changed: an edit can take one away, or move it in its list. */
  function follow(): void {
    if (!chosen.size) return;
    const next = followLinks(chosen, (target) => into.get(target as Id));
    const same = next.size === chosen.size && [...next.keys()].every((id) => chosen.has(id));
    chosen = next;
    if (!same) report();
  }

  /** What the drawn line was last judged on, and the answer, so `canLink` is asked when the target or the type changes and not on every move. */
  let asked = '';
  let answer: string | undefined;
  const judged = (from: Spot, over: Spot, type: LinkType): string | undefined => {
    const key = `${over.nav} ${type}`;
    if (key !== asked) [asked, answer] = [key, problem(from.id, over.id, type)];
    return answer;
  };
  /** Why a link cannot be made, or undefined. A link is written on the event that waits, so that is the one a lock stops. */
  const problem = (source: Id, target: Id, type: LinkType): string | undefined => {
    read();
    const [a, b] = [store.get(source), store.get(target)];
    if (a === undefined || b === undefined) return msgs.linkCancelled;
    const found = linkProblem(source, target, type, readPredecessors(b, field!), (id) => (out.get(id) ?? []).map((l) => l.target));
    const why = found?.kind ?? (options.canLink && !options.canLink({ source: a, target: b, type }) ? 'app' : undefined);
    return why && msgs.linkRefused(why, titleOf(source), titleOf(target), found?.kind === 'cycle' ? found.path.map(titleOf) : []);
  };
  function commit(source: Id, target: Id, type: LinkType): void {
    end();
    const why = problem(source, target, type);
    if (why !== undefined) return core.announce(why);
    if (core.locked(target)) return;
    const said = msgs.linked(titleOf(source), titleOf(target), type);
    const ok = core.write((d) => d.update(target, (r) => writeField<R, readonly Predecessor[]>(r, field as never, [...readPredecessors(r, field!), { source, type }])));
    core.announce(ok ? said : core.refused(titleOf(target)));
  }

  /** The link being drawn: by a pointer, `x` and `y` in client px, or by keys. */
  type Session =
    | { readonly via: 'pointer'; readonly from: Spot; readonly pointer: number; drag: DragState<Id>; x: number; y: number; over: Spot | undefined }
    | { readonly via: 'keys'; readonly from: Spot; side: BarSide; over: Spot; to: BarSide };
  let session: Session | null = null;
  let holding: { readonly pointer: number; readonly x: number; readonly y: number; readonly timer: number } | null = null;
  let scroller: EdgeScroll | null = null;
  // The drag reads only the threshold of its settings: a link moves no time.
  const config = { scale: {} } as DragConfig;

  const draft = el('div', 'fs-sched-linkdraft');
  draft.setAttribute('aria-hidden', 'true');
  const draftSvg = svgEl('svg', {});
  const draftPath = svgEl('path', {});
  draftSvg.append(draftPath);
  const why = el('div', 'fs-sched-ghost');
  why.dataset.refused = '';
  draft.append(draftSvg, why);

  /** Client px of side `side` of the event at `spot`, scrolled out of sight or not. */
  const clientAt = (spot: Spot, side: BarSide): { x: number; y: number } | undefined => {
    const at = drawnAt(spot);
    const grid = core.grid();
    const axis = grid?.querySelector('.fs-sched-ticks')?.getBoundingClientRect();
    if (!at || !grid || !axis) return undefined;
    const x = side === 'start' ? at.x : at.x + at.width;
    return { x: rtl ? axis.right - x : axis.left + x, y: grid.getBoundingClientRect().top + core.timeline()!.top - grid.scrollTop + at.top + (core.lane() - 2) / 2 };
  };
  const sideAt = (spot: Spot, x: number): BarSide => {
    const [a, b] = [clientAt(spot, 'start')?.x ?? x, clientAt(spot, 'end')?.x ?? x];
    return Math.abs(x - a) < Math.abs(x - b) ? 'start' : 'end';
  };
  const sideOf = (s: Extract<Session, { via: 'pointer' }>): BarSide => (s.drag.kind !== 'idle' && s.drag.grab.mode === 'link' ? s.drag.grab.side : 'end');
  function drawDraft(): void {
    const s = session;
    const tl = core.timeline();
    const grid = core.grid();
    if (!s || !tl || !grid || (s.via === 'pointer' && s.drag.kind !== 'dragging')) return draft.remove();
    const side = s.via === 'pointer' ? sideOf(s) : s.side;
    const to = s.via === 'pointer' ? s : clientAt(s.over, s.to);
    const a = clientAt(s.from, side);
    if (!a || !to) return draft.remove();
    draft.style.cssText = `top:${tl.top}px;bottom:0;inset-inline:${tl.lead}px 0`;
    if (draft.parentElement !== main) main.append(draft);
    const box = draft.getBoundingClientRect();
    draftPath.setAttribute('d', `M${a.x - box.left},${a.y - box.top}L${to.x - box.left},${to.y - box.top}`);
    const target = s.via === 'pointer' ? s.over : s.over.nav === s.from.nav ? undefined : s.over;
    const text = target && judged(s.from, target, linkType(side, s.via === 'pointer' ? sideAt(target, s.x) : s.to));
    draft.toggleAttribute('data-refused', text !== undefined);
    why.hidden = text === undefined;
    why.textContent = text ?? '';
    const right = to.x - box.left > box.width / 2;
    why.style.cssText = `display:${text === undefined ? 'none' : 'block'};top:${Math.max(0, to.y - box.top + 14)}px;${right ? `right:${box.right - to.x}px` : `left:${to.x - box.left}px`}`;
  }
  /** Ends the link being drawn without a write. */
  function end(): void {
    if (holding) win.clearTimeout(holding.timer);
    holding = null;
    session = null;
    asked = '';
    scroller?.stop();
    scroller = null;
    draft.remove();
    place();
  }
  const cancel = (): void => {
    end();
    core.announce(msgs.linkCancelled);
  };

  function start(from: Spot, side: BarSide, e: PointerEvent): void {
    session = { via: 'pointer', from, pointer: e.pointerId, drag: dragStep<Id>(IDLE, { type: 'down', x: e.clientX, y: e.clientY, grab: { mode: 'link', id: from.id, side } }, config), x: e.clientX, y: e.clientY, over: undefined };
    main.setPointerCapture(e.pointerId);
    holdPan(main, e.pointerId, () => session !== null, e.target);
    const grid = core.grid() as HTMLElement;
    scroller = edgeScroll(grid, () => moveTo(), () => core.timeline()?.top ?? 0);
    place();
  }
  /** The event under the pointer and the end of it that is nearer. */
  function moveTo(): LinkHandle<Id> | null {
    const s = session;
    if (s?.via !== 'pointer') return null;
    s.over = spotOf(rootOf(main).elementFromPoint(s.x, s.y));
    const over = s.over ? { id: s.over.id, side: sideAt(s.over, s.x) } : null;
    s.drag = dragStep(s.drag, { type: 'move', x: s.x, y: s.y, over }, config);
    drawDraft();
    return over;
  }
  const off = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void): void => main.addEventListener(type, fn, { signal: off.signal });
  on('pointermove', (e) => {
    if (holding?.pointer === e.pointerId && Math.hypot(e.clientX - holding.x, e.clientY - holding.y) > LONG_PRESS_TOLERANCE_PX) end();
    if (handled && core.busy()) place();
    if (session?.via !== 'pointer' || session.pointer !== e.pointerId) return;
    session.x = e.clientX;
    session.y = e.clientY;
    moveTo();
    if (session.drag.kind === 'dragging') scroller?.move(e.clientX, e.clientY);
  });
  on('pointerup', (e) => {
    if (holding?.pointer === e.pointerId) end();
    const s = session;
    if (s?.via !== 'pointer' || s.pointer !== e.pointerId) return;
    s.x = e.clientX;
    s.y = e.clientY;
    const over = moveTo();
    if (s.drag.kind !== 'dragging') return end();
    const { from } = s;
    // `dragStep` drops a link onto its own event silently; the user is told.
    if (over?.id === from.id) return commit(from.id, over.id, 'FS');
    const next = dragStep(s.drag, { type: 'up', x: s.x, y: s.y, over }, config);
    if (next.kind === 'committed' && next.change.kind === 'link') commit(next.change.source, next.change.target, next.change.type);
    else cancel();
  });
  const lost = (e: PointerEvent): void => {
    if (holding?.pointer === e.pointerId) end();
    if (session?.via === 'pointer' && session.pointer === e.pointerId) cancel();
  };
  on('pointercancel', lost);
  on('lostpointercapture', (e) => e.target === main && lost(e));
  on('contextmenu', (e) => {
    if (holding || session) e.preventDefault();
  });
  on('pointerover', (e) => {
    if (session || !core.timeline() || ends.includes(e.target as HTMLDivElement)) return;
    const nav = spotOf(e.target as Element)?.nav;
    if (nav === hovered) return;
    hovered = nav;
    place();
  });
  on('pointerleave', () => {
    hovered = undefined;
    if (!session) place();
  });
  // A press on a handle or the button leaves the focus on the event, where Delete and Escape work.
  on('mousedown', (e) => {
    if (e.target === unlink || ends.includes(e.target as HTMLDivElement)) e.preventDefault();
  });
  on('click', (e) => {
    if (e.target === unlink) return removeChosen();
    const id = (e.target as Element).closest<SVGElement>('.fs-sched-links [data-link]')?.dataset.link;
    const link = id === undefined ? undefined : (read(), links.find((l) => l.id === id));
    if (!link || core.busy()) {
      if (chosen.size && !session) choose(new Map());
      return;
    }
    const next = new Map(e.ctrlKey || e.metaKey ? chosen : []);
    if (!next.delete(link.id)) next.set(link.id, link);
    // An event at one end takes the focus, for the keys; none is scrolled to.
    const held = [...main.querySelectorAll<HTMLElement>('.fs-sched-lrow:not([hidden]) .fs-sched-ev')];
    (held.find((b) => core.occOf(b)?.id === link.target) ?? held.find((b) => core.occOf(b)?.id === link.source) ?? core.grid())?.focus({ preventScroll: true });
    choose(next);
  });
  on('focusin', (e) => {
    if (session) return;
    // Delete deletes an event too, so a chosen link is let go once the focus is on an event it does not join.
    const spot = spotOf(e.target as Element);
    if (spot && chosen.size && ![...chosen.values()].some((l) => l.source === spot.id || l.target === spot.id)) choose(new Map());
    else if (coarse.matches) place();
  });
  on('focusout', () => {
    // A step and a redraw move the focus too, so it is read once it has settled.
    if (session?.via === 'keys')
      win.setTimeout(() => {
        const at = (main.getRootNode() as Document).activeElement;
        if (session?.via === 'keys' && at !== core.grid() && spotOf(at)?.nav !== session.over.nav) cancel();
      });
  });
  doc.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !(holding || session?.via === 'pointer')) return;
      e.preventDefault();
      e.stopPropagation();
      cancel();
    },
    { capture: true, signal: off.signal },
  );

  /** The event `by` places on in reading order, or with `row` the nearest one in the next row that has one. */
  const stepFrom = (from: Spot, by: 1 | -1, row: boolean): Spot | undefined => {
    const tl = core.timeline() as Timeline;
    const spots = (r: number): (Spot & { readonly x: number })[] =>
      core.nav(r).flatMap((n) => {
        const p = tl.layout[r]!.items.find((p) => `${p.occurrence.id}@${p.occurrence.start}/r${r}` === n.id);
        return p ? [{ nav: n.id, id: p.occurrence.id, row: r, x: n.x }] : [];
      });
    const own = spots(from.row);
    const i = own.findIndex((s) => s.nav === from.nav);
    if (!row && own[i + by]) return own[i + by];
    const x = own[i]?.x ?? 0;
    for (let r = from.row + by; r >= 0 && r < tl.rows.length; r += by) {
      const there = spots(r);
      if (there.length) return row ? there.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)) : there.at(by > 0 ? 0 : -1);
    }
    return undefined;
  };
  function editKey(s: Extract<Session, { via: 'keys' }>, e: KeyboardEvent): void {
    const { key } = e;
    if (key === 'Escape') {
      cancel();
      core.focus(s.from.row, s.from.nav);
    } else if (key === 'Enter') commit(s.from.id, s.over.id, linkType(s.side, s.to));
    else {
      if (key === 'ArrowLeft' || key === 'ArrowRight') [s.side, s.to] = linkEnds(linkType(s.side, s.to), (key === 'ArrowLeft') !== rtl ? -1 : 1);
      else if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'PageUp' || key === 'PageDown') {
        const next = stepFrom(s.over, key.endsWith('Up') ? -1 : 1, key.startsWith('Page'));
        if (next) {
          s.over = next;
          core.focus(next.row, next.nav);
        }
      } else return;
      drawDraft();
      const type = linkType(s.side, s.to);
      const why = s.over.nav === s.from.nav ? undefined : judged(s.from, s.over, type);
      core.announce(why ?? msgs.linkAt(titleOf(s.from.id), titleOf(s.over.id), type));
    }
  }

  return {
    lines: linesNow,
    row,
    describe(id) {
      read();
      const names = (list: readonly ItemLink[] | undefined, end: 'source' | 'target'): string[] => (list ?? []).map((l) => titleOf(l[end]));
      return msgs.links(names(into.get(id), 'source'), names(out.get(id), 'target'));
    },
    drawn() {
      read();
      follow();
      const s = session;
      // A redraw that took either end, or the view, ends the link; the keys stay on the event that was drawn again.
      if (s && (!drawnAt(s.from) || (s.via === 'keys' && !drawnAt(s.over)))) return cancel();
      drawDraft();
      paint();
    },
    place,
    down(e) {
      if (session?.via === 'keys') cancel();
      if (session || holding || e.target === unlink) return true;
      if ((e.target as Element).closest('.fs-sched-links')) return true;
      const side = ends.includes(e.target as HTMLDivElement) ? ((e.target as HTMLElement).dataset.side as BarSide) : undefined;
      const from = handled;
      if (!side || !from) return false;
      if (e.pointerType !== 'touch') start(from, side, e);
      // A finger that swipes from a handle scrolls, as from an event; a long press draws.
      else if (e.isPrimary) {
        holding = {
          pointer: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          timer: win.setTimeout(() => {
            holding = null;
            start(from, side, e);
          }, LONG_PRESS_MS),
        };
      }
      return true;
    },
    key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return false;
      if (session?.via === 'keys') {
        if (e.key === 'Tab') return false;
        e.preventDefault();
        if (!e.shiftKey) editKey(session, e);
        return true;
      }
      if (session || core.busy()) return false;
      const from = spotOf(e.target as Element);
      const key = e.key.toLowerCase();
      if (from && key === 'l' && !e.shiftKey && editable()) {
        session = { via: 'keys', from, side: 'end', over: from, to: 'start' };
        place();
        core.announce(msgs.linkMode(titleOf(from.id)));
      } else if (from && key === 'k') {
        read();
        const next = nextLink([...(into.get(from.id) ?? []), ...(out.get(from.id) ?? [])], chosen, e.shiftKey);
        if (!next) return false;
        choose(new Map([[next.id, next]]));
      } else if (!chosen.size || e.shiftKey) return false;
      else if (e.key === 'Escape') choose(new Map());
      else if (e.key === 'Delete' || e.key === 'Backspace') removeChosen();
      else return false;
      e.preventDefault();
      return true;
    },
    active: () => session !== null || holding !== null,
    help: () => (editable() ? msgs.linkKeys : ''),
    getSelection: () => [...chosen.keys()],
    setSelection(ids) {
      read();
      chosen = new Map(links.filter((l) => ids.includes(l.id)).map((l) => [l.id, l]));
      paint();
    },
    destroy() {
      if (holding) win.clearTimeout(holding.timer);
      scroller?.stop();
      off.abort();
      draft.remove();
    },
  };
}
