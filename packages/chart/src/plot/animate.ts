/**
 * Plot animation. Each draw puts the final marks in the svg at once; the change from the last draw then
 * plays on those elements through the Web Animations API, which a strict content security policy allows. The attributes
 * always hold the unanimated draw list, so reading the svg, the table, the output scene, and hit testing never see a
 * frame in between, and nothing runs on the main thread per frame.
 */
import type { Mark, PathData, SeriesPoints } from './draw.ts';
import { pathText } from './svg.ts';

export const MOTION_MS = 300;
const EASING = 'cubic-bezier(0.66, 0, 0.34, 1)';

/** A draw as the next one pairs its marks with: the marks in the svg and the series they name in `item`. */
export interface Drawing {
  readonly marks: readonly Mark[];
  readonly shown: readonly { readonly id: string; readonly points: SeriesPoints }[];
}

/**
 * How long a change plays on `el` in ms: `MOTION_MS` times the theme's `--fs-motion` (1 when unset). 0, no animation,
 * when `--fs-motion` is 0, the element has no Web Animations API, its window no media queries, or the user asks for
 * reduced motion.
 */
export function motionMs(el: Element): number {
  const win = el.ownerDocument.defaultView;
  if (typeof el.animate !== 'function' || typeof win?.matchMedia !== 'function' || win.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
  const factor = parseFloat(win.getComputedStyle(el).getPropertyValue('--fs-motion'));
  return MOTION_MS * (factor >= 0 ? factor : 1);
}

/** The marks of `marks` and of their clips, depth first: the order of their svg elements. */
const flat = (marks: readonly Mark[]): Mark[] => marks.flatMap((m) => (m.kind === 'clip' ? [m, ...flat(m.items)] : [m]));

/**
 * Each mark's identity in a drawing, in `flat` order: a point's marks by series id, data key, and kind; other shapes by
 * kind and paint; both with their count so far. Text and clips have none: they never move.
 */
export function identities({ marks, shown }: Drawing): (string | undefined)[] {
  const seen = new Map<string, number>();
  return flat(marks).map((m) => {
    if (m.kind === 'text' || m.kind === 'clip') return undefined;
    const s = m.item && shown[m.item.series];
    const base = m.item ? `p ${s?.id} ${s?.points.key?.(m.item.index) ?? m.item.index} ${m.kind}` : `s ${m.kind} ${m.fill} ${'stroke' in m ? m.stroke : ''}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return `${base} ${n}`;
  });
}

const px = (v: number): string => `${v}px`;
const samePath = (a: PathData, b: PathData): boolean => a.length === b.length && a.every((v, i) => (typeof v === 'number' ? typeof b[i] === 'number' : v === b[i]));
/** A shape's opacity: a mark without one is opaque. */
const opacityOf = (m: Mark): number => ('opacity' in m && m.opacity !== undefined ? m.opacity : 1);

/**
 * Keyframes that take the element of `to` from how `from` was drawn, or null when it does not move. A shape with no
 * `from` fades in. The last keyframe is `to` itself: its attributes, an identity transform, or its opacity.
 */
export function keyframes(from: Mark | undefined, to: Mark): [Keyframe, Keyframe] | null {
  if (to.kind === 'text' || to.kind === 'clip' || to.kind === 'dots') return null;
  if (!from) return [{ opacity: 0 }, { opacity: opacityOf(to) }];
  const a: Keyframe = {};
  const b: Keyframe = {};
  const set = (prop: string, x: number, y: number): void => {
    if (x === y) return;
    a[prop] = px(x);
    b[prop] = px(y);
  };
  if (from.kind === 'rect' && to.kind === 'rect') {
    set('x', from.x, to.x);
    set('y', from.y, to.y);
    set('width', from.width, to.width);
    set('height', from.height, to.height);
    if (from.radius !== undefined && to.radius !== undefined) set('rx', from.radius, to.radius);
  } else if (from.kind === 'circle' && to.kind === 'circle') {
    set('cx', from.cx, to.cx);
    set('cy', from.cy, to.cy);
    set('r', from.r, to.r);
  } else if (from.kind === 'line' && to.kind === 'line') {
    // A line has no geometry property in CSS: a transform maps the new segment's box onto the old one.
    const scale = (f: number, t: number): number => (t === 0 ? 1 : f / t);
    const [sx, sy] = [scale(from.x2 - from.x1, to.x2 - to.x1), scale(from.y2 - from.y1, to.y2 - to.y1)];
    const [tx, ty] = [from.x1 - sx * to.x1, from.y1 - sy * to.y1];
    if (sx !== 1 || sy !== 1 || tx !== 0 || ty !== 0) {
      a.transform = `translate(${px(tx)}, ${px(ty)}) scale(${sx}, ${sy})`;
      b.transform = 'none';
    }
  } else if (from.kind === 'path' && to.kind === 'path' && samePath(from.d, to.d)) {
    const [d0, d1] = [pathText(from.d), pathText(to.d)];
    if (d0 !== d1) {
      a.d = `path("${d0}")`;
      b.d = `path("${d1}")`;
    }
  }
  const [o0, o1] = [opacityOf(from), opacityOf(to)];
  if (o0 !== o1) {
    a.opacity = o0;
    b.opacity = o1;
  }
  return Object.keys(b).length > 0 ? [a, b] : null;
}

/** The svg elements of `marks` in `flat` order: a clip's items are its nested svg's children. */
const elementsOf = (els: readonly Element[], marks: readonly Mark[]): Element[] =>
  marks.flatMap((m, i) => (m.kind === 'clip' ? [els[i]!, ...elementsOf([...els[i]!.children], m.items)] : [els[i]!]));

/**
 * Most marks a drawing animates. A fading mark is a layer of its own in Chrome's compositor: a heatmap of 2,000 cells
 * took 30 ms to its first frame faded in and 71 ms when redrawn during the fade, 10,000 cells 172 ms and 1,907 ms,
 * against 8 and 41 ms unanimated.
 */
export const MAX_ANIMATED = 1000;

/**
 * Plays the change from `before` to `now` on `els`, the svg elements of `now.marks`. A mark pairs with the mark of the
 * same identity before. A drawing with bulk points or more than `MAX_ANIMATED` marks does not animate.
 */
export function animate(els: readonly Element[], now: Drawing, before: Drawing, ms = MOTION_MS): void {
  if (now.marks.some((m) => m.kind === 'dots') || before.marks.some((m) => m.kind === 'dots')) return;
  const marks = flat(now.marks);
  if (marks.length > MAX_ANIMATED) return;
  const old = new Map<string, Mark>();
  const was = flat(before.marks);
  identities(before).forEach((id, i) => id !== undefined && old.set(id, was[i]!));
  const targets = elementsOf(els, now.marks);
  const ids = identities(now);
  // WebKit cannot animate the CSS `d` property; an svg `animate` element morphs the path there and removes itself.
  const cssPath = els[0]?.ownerDocument.defaultView?.CSS.supports('d', 'path("M0 0")') ?? false;
  marks.forEach((m, i) => {
    const frames = keyframes(ids[i] === undefined ? undefined : old.get(ids[i]!), m);
    if (!frames) return;
    const el = targets[i]!;
    const [a, b] = frames;
    if (!cssPath && typeof b.d === 'string') {
      const smil = el.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'animate') as SVGAnimationElement;
      const text = (k: Keyframe): string => String(k.d).slice(6, -2);
      const attrs = { attributeName: 'd', values: `${text(a)};${text(b)}`, dur: `${ms}ms`, calcMode: 'spline', keyTimes: '0;1', keySplines: '0.66 0 0.34 1', begin: 'indefinite', fill: 'remove' };
      for (const [k, v] of Object.entries(attrs)) smil.setAttribute(k, v);
      smil.addEventListener('endEvent', () => smil.remove());
      el.append(smil);
      smil.beginElement();
      delete a.d;
      delete b.d;
      if (Object.keys(b).length === 0) return;
    }
    el.animate([a, b], { duration: ms, easing: EASING });
  });
}

declare const ANIMATION: unique symbol;
/** An animation `plotAnimation` makes. Pass it in the plot's `animation`; it has no members to read. */
export interface PlotAnimation {
  readonly [ANIMATION]: true;
}

/** What the container reads of an animation. */
export interface AnimationPlug {
  /** After a change drew `els`, the elements of `now.marks`, in `svg`: plays the change from `before`. */
  play(svg: SVGSVGElement, els: readonly Element[], now: Drawing, before: Drawing): void;
}

/**
 * Animates a plot's first draw and its changes of rows, series, axes, and loading: a shape moves from where it was drawn
 * and a new shape fades in. A factory value, so a plot without it never carries this file. Off when the user prefers
 * reduced motion or the theme sets `--fs-motion` to 0, on a canvas, with bulk points, and past `MAX_ANIMATED` marks.
 */
export function plotAnimation(): PlotAnimation {
  const plug: AnimationPlug = {
    play(svg, els, now, before) {
      const ms = motionMs(svg);
      if (ms > 0) animate(els, now, before, ms);
    },
  };
  return plug as unknown as PlotAnimation;
}
