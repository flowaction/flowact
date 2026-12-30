import type { Box, PlotText } from '../plot/draw.ts';

/** The side of a bar's box its value end is on, in left-to-right px. */
export type BarEnd = 'top' | 'bottom' | 'left' | 'right';

/** px between a label and the bar edge it sits by. */
const GAP = 4;
/** px one line of label text takes: its 11 px font, and the line box it is placed in. */
const FONT = 11;
const LINE = 13;
const OUTSIDE = 'var(--fs-chart-text,var(--fs-muted-fg,#44546f))';
const INSIDE = 'var(--fs-chart-surface,var(--fs-bg,#fff))';

const label = (text: string, x: number, y: number, anchor: PlotText['anchor'], fill: string): PlotText => ({ kind: 'text', x, y, text, anchor, baseline: 'central', fill });

/** True when `width` px of text fits in `box` with a gap at each side along the bar, whose value end is `end`. */
const fits = (box: Box, width: number, end: BarEnd): boolean =>
  end === 'top' || end === 'bottom' ? width <= box.width && FONT + 2 * GAP <= box.height : width + 2 * GAP <= box.width && FONT <= box.height;

/** `text`, `width` px wide, inside `box` by its `end` edge, or null when it does not fit. */
function inside(text: string, width: number, box: Box, end: BarEnd): PlotText | null {
  if (!fits(box, width, end)) return null;
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  switch (end) {
    case 'top':
      return label(text, cx, box.y + GAP + LINE / 2, 'middle', INSIDE);
    case 'bottom':
      return label(text, cx, box.y + box.height - GAP - LINE / 2, 'middle', INSIDE);
    case 'right':
      return label(text, box.x + box.width - GAP, cy, 'end', INSIDE);
    case 'left':
      return label(text, box.x + GAP, cy, 'start', INSIDE);
  }
}

/** `text`, `width` px wide, past the `end` edge of `box`, or null when it would leave `area`. */
function outside(text: string, width: number, box: Box, end: BarEnd, area: Box): PlotText | null {
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  switch (end) {
    case 'top': {
      const y = box.y - GAP - LINE / 2;
      return y - LINE / 2 >= area.y ? label(text, cx, y, 'middle', OUTSIDE) : null;
    }
    case 'bottom': {
      const y = box.y + box.height + GAP + LINE / 2;
      return y + LINE / 2 <= area.y + area.height ? label(text, cx, y, 'middle', OUTSIDE) : null;
    }
    case 'right': {
      const x = box.x + box.width + GAP;
      return x + width <= area.x + area.width ? label(text, x, cy, 'start', OUTSIDE) : null;
    }
    case 'left': {
      const x = box.x - GAP;
      return x - width >= area.x ? label(text, x, cy, 'end', OUTSIDE) : null;
    }
  }
}

/**
 * The label `text`, `width` px wide, of a bar drawn in `box` with its value end at `end`. `center`: in the middle of
 * the bar. `inside`: inside by the value end. `outside`: past the value end, or inside by it when that would leave the
 * plot `area`. Null when it does not fit.
 */
export function barLabel(text: string, width: number, box: Box, end: BarEnd, placement: 'center' | 'inside' | 'outside', area: Box): PlotText | null {
  if (placement === 'outside') return outside(text, width, box, end, area) ?? inside(text, width, box, end);
  if (placement === 'inside') return inside(text, width, box, end);
  return fits(box, width, end) ? label(text, box.x + box.width / 2, box.y + box.height / 2, 'middle', INSIDE) : null;
}
