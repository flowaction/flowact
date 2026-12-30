/** A range of axis values, such as wall times. */
export interface Range {
  readonly from: number;
  readonly to: number;
}

/** The zoom slider: a track that is the axis range and a window over it that is the part shown, with a grip at each edge. */
export interface Slider {
  readonly track: HTMLDivElement;
  readonly thumb: HTMLDivElement;
  readonly grips: readonly [HTMLDivElement, HTMLDivElement];
}

/** What each key moves the zoom slider's window by, in parts of its width: a tenth, a whole window, or to an end. */
export const PAN_KEYS: Readonly<Record<string, number>> = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -1, PageUp: 1, Home: -Infinity, End: Infinity };

/** A hidden slider named `label`. */
export function zoomSlider(doc: Document, label: string): Slider {
  const track = doc.createElement('div');
  track.className = 'fs-chart-zoom';
  const thumb = doc.createElement('div');
  thumb.className = 'fs-chart-zoom-window';
  thumb.tabIndex = 0;
  thumb.setAttribute('role', 'slider');
  thumb.setAttribute('aria-label', label);
  thumb.setAttribute('aria-valuemin', '0');
  thumb.setAttribute('aria-valuemax', '100');
  const grips = [doc.createElement('div'), doc.createElement('div')] as const;
  for (const g of grips) g.className = 'fs-chart-zoom-grip';
  thumb.append(...grips);
  track.append(thumb);
  track.hidden = true;
  return { track, thumb, grips };
}

/**
 * Puts the window over `view` (all of `extent` when null), named by `text`, or hides the slider without an extent.
 * The slider runs right to left in `rtl`, as the axis does.
 */
export function placeSlider<T extends Range>({ track, thumb }: Slider, extent: T | undefined, view: T | null, rtl: boolean, text: (view: T) => string): void {
  track.hidden = !extent;
  if (!extent) return;
  const shown = view ?? extent;
  const at = (t: number): number => ((t - extent.from) / (extent.to - extent.from)) * 100;
  thumb.style[rtl ? 'right' : 'left'] = `${at(shown.from)}%`;
  thumb.style.width = `${at(shown.to) - at(shown.from)}%`;
  thumb.setAttribute('aria-valuenow', String(Math.round(at(shown.from))));
  thumb.setAttribute('aria-valuetext', text(shown));
}

/**
 * The track's scale over `extent` now: the signed value one px of pointer movement is, negative in `rtl`, and the value
 * at a pointer's `clientX`.
 */
export function trackScale({ track }: Slider, extent: Range, rtl: boolean): readonly [per: number, at: (clientX: number) => number] {
  const box = track.getBoundingClientRect();
  const per = ((rtl ? -1 : 1) * (extent.to - extent.from)) / box.width;
  return [per, (x) => extent.from + (x - (rtl ? box.right : box.left)) * per];
}
