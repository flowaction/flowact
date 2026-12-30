// Icons a component draws by itself, and icons an app hands over as text.
import { icon } from './icons.ts';
import { adoptUiStyle, mountIcon } from './style.ts';

type Mount = (el: Element | null | undefined) => void;

/** The mark of a partly chosen checkbox and of an open accordion item. */
export const mountMinus: Mount = /* @__PURE__ */ mountIcon('minus');
export const mountPlus: Mount = /* @__PURE__ */ mountIcon('plus');
/** The dots of a button that opens more actions. */
export const mountMore: Mount = /* @__PURE__ */ mountIcon('more-horizontal');
/** The dots of something to drag. */
export const mountGrip: Mount = /* @__PURE__ */ mountIcon('grip-vertical');

const drawn = new Map<string, Mount>();
/**
 * A ref that draws `source`: SVG path data stroked on a 24 x 24 box, or trusted SVG markup, the same text an icon set
 * holds. One function per text, so a rerender does not draw again.
 */
export function mountSvg(source: string): Mount {
  let mount = drawn.get(source);
  if (!mount)
    drawn.set(
      source,
      (mount = (el) => {
        if (!el) return;
        adoptUiStyle(el);
        // The name only picks the entry of the map handed over with it.
        el.replaceChildren(icon(el, 'check', { check: source }));
      }),
    );
  return mount;
}

// Limit: these three are not in the theme's icon sets, so a preset cannot swap them. Add them there to let it.
// Source: https://github.com/lucide-icons/lucide (copy, paperclip, file; ISC)
export const ICON_PATHS = {
  copy: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2',
  paperclip: 'm16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551',
  file: 'M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5',
} as const;
