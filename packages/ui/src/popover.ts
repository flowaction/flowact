// What Popover and Tooltip share across the four framework packages: where they stand, the arrow and the rules.
import { BADGE_CSS } from '@flowact/ui-css';
import { adoptWith, heldByScript } from './style.ts';
import type { CloseMessages, FocusTarget, OpenProps, WindowOpenProps } from './types.ts';

/** The side asked for. Without room there the overlay turns to the other side. */
export type OverlaySide = 'top' | 'bottom' | 'start' | 'end';
export type OverlayAlign = 'start' | 'center' | 'end';
/** What an overlay stands beside: a selector, an element, a point, or anything that knows its own box. */
export type OverlayAnchor = string | HTMLElement | { x: number; y: number } | { getBoundingClientRect: () => DOMRect };

export interface PlacementProps {
  side?: OverlaySide;
  align?: OverlayAlign;
  /** The gap in px. 4 unless said, and room for the arrow when there is one. */
  sideOffset?: number;
}

export interface PopoverProps extends WindowOpenProps, PlacementProps {
  /** Names the popover. Without one, give it an `aria-label`. */
  title?: string;
  description?: string;
  arrow?: boolean;
  /** Stands beside this instead of the trigger. */
  anchor?: OverlayAnchor;
  /** `'trigger'` makes it as wide as the trigger, or the anchor. The width is `--anchor-width` in CSS. */
  width?: 'trigger';
  /** Keeps focus inside and the page behind out of reach. */
  modal?: boolean;
  closeButton?: boolean;
  initialFocus?: FocusTarget;
  finalFocus?: FocusTarget;
  messages?: Partial<CloseMessages>;
}

export interface TooltipProps extends OpenProps, PlacementProps {
  /** Plain words. A link or a button in a tooltip cannot be reached: use a Popover. */
  text: string;
  /** `name` names the trigger, for a button that is only an icon. `description` adds to the name it has. Told from the trigger unless said. */
  purpose?: 'name' | 'description';
  /** Milliseconds the pointer rests before it opens. 600 unless said, and none right after a neighbour's tooltip. */
  delay?: number;
  closeDelay?: number;
  arrow?: boolean;
  /** Shown beside the text and told to screen readers, like `mod+s`. The app handles the keys. */
  shortcut?: string;
}

export const POPOVER_CLASS = {
  popover: 'fs-pop fs-pop-content fs-popover',
  body: 'fs-popover-body',
  title: 'fs-pop-title fs-popover-title',
  description: 'fs-pop-desc fs-popover-desc',
  close: 'fs-btn fs-popover-close',
  arrow: 'fs-arrow',
  tooltip: 'fs-tooltip fs-tooltip-box',
  shortcut: 'fs-kbd',
} as const;

const ARROW = 6;

/** The library's word for `purpose`. */
export const tooltipType = (purpose: TooltipProps['purpose']): 'label' | 'description' | undefined => (purpose === 'name' ? 'label' : purpose);

/** The placement with the gap the arrow needs. */
export const placement = (props: PlacementProps & { arrow?: boolean | undefined }): PlacementProps => ({
  ...(props.side && { side: props.side }),
  ...(props.align && { align: props.align }),
  sideOffset: props.sideOffset ?? (props.arrow ? 4 + ARROW : 4),
});

// The library says where the overlay landed, after a turn, only in `data-side`, and gives `--available-height` and
// `--anchor-width`. This block is the one place that reads them.
const CSS =
  heldByScript('.fs-popover') +
  '.fs-popover{--_room:var(--available-height,100dvh);box-sizing:border-box;display:block;padding:0;outline:none}.fs-popover[data-width="trigger"]{width:var(--anchor-width)}' +
  '.fs-popover-body{display:grid;align-content:start;gap:12px;box-sizing:border-box;max-height:calc(var(--_room) - 2 * var(--fs-pop-border-width));padding:16px;overflow:auto}' +
  '.fs-popover-title{margin:0;overflow-wrap:anywhere}.fs-popover:has(> .fs-popover-close) .fs-popover-title{padding-inline-end:28px}.fs-popover-desc{margin-block:-8px 0}.fs-popover-desc:first-child{margin-block-start:0}' +
  '.fs-popover-close{position:absolute;inset-block-start:10px;inset-inline-end:10px}' +
  '.fs-arrow{box-sizing:border-box;width:10px;height:10px;rotate:45deg;border:var(--fs-pop-border-width) solid transparent;background:inherit;pointer-events:none}' +
  '.fs-arrow[data-side="bottom"]{inset-block-start:-6px;border-top-color:var(--fs-border);border-left-color:var(--fs-border)}.fs-arrow[data-side="top"]{inset-block-end:-6px;border-bottom-color:var(--fs-border);border-right-color:var(--fs-border)}' +
  '.fs-arrow[data-side="right"]{left:-6px;border-bottom-color:var(--fs-border);border-left-color:var(--fs-border)}.fs-arrow[data-side="left"]{right:-6px;border-top-color:var(--fs-border);border-right-color:var(--fs-border)}' +
  // Always in the page, so its trigger has its name before it opens.
  '.fs-tooltip-box{box-sizing:border-box;width:max-content;max-width:min(280px,calc(100vw - 16px));line-height:1.35;overflow-wrap:anywhere}.fs-tooltip-box[hidden]{display:none}.fs-tooltip-box > .fs-arrow{width:8px;height:8px;border:0}' +
  '.fs-tooltip-box > .fs-arrow[data-side="bottom"]{inset-block-start:-3px}.fs-tooltip-box > .fs-arrow[data-side="top"]{inset-block-end:-3px}.fs-tooltip-box > .fs-arrow[data-side="right"]{left:-3px}.fs-tooltip-box > .fs-arrow[data-side="left"]{right:-3px}' +
  '@media (forced-colors:active){.fs-tooltip-box{border:1px solid CanvasText}}';

export const mountPopover = adoptWith(BADGE_CSS, CSS);
