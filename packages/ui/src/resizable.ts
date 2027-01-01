import type { Attrs } from './types.ts';

/** A percentage of the group as a number, or a length: `30`, `'240px'`, `'16rem'`. */
export type PanelSize = number | `${number}%` | `${number}px` | `${number}rem`;

export interface ResizableProps {
  /** `horizontal` puts the panels side by side, `vertical` on top of each other. The group needs a height then. */
  orientation?: 'horizontal' | 'vertical';
  /** The size of each panel in percent, in order. */
  sizes?: readonly number[];
  defaultSizes?: readonly number[];
  /** On every move. */
  onSizesChange?: (sizes: number[]) => void;
  /** Once the hand or the key lets go, for saving. */
  onSizesChangeEnd?: (sizes: number[]) => void;
  disabled?: boolean;
  /** What an arrow key moves a handle by, in percent. 1 unless said. */
  step?: number;
  /** The same with Shift. 10 unless said. */
  largeStep?: number;
  /** Keeps the sizes in this browser under this name. Give the panels an `id` too. */
  autoSaveId?: string;
}

export interface ResizablePanelProps {
  id?: string;
  /** Without one, panels share what is left. */
  defaultSize?: PanelSize;
  minSize?: PanelSize;
  maxSize?: PanelSize;
  /** Closes when it is dragged well below its smallest size, and with Enter or a double press on its handle. */
  collapsible?: boolean;
  /** What is left of it then. 0 unless said. */
  collapsedSize?: PanelSize;
}

export interface ResizableHandleProps {
  /** The accessible name: what it resizes. */
  label: string;
  /** Shows a mark to grab. */
  grip?: boolean;
  disabled?: boolean;
}

export const RESIZABLE_CLASS = { root: 'fs-resizable', panel: 'fs-resizable-panel', handle: 'fs-resizable-handle', grip: 'fs-resizable-grip' } as const;

// The handle says which way it moves with `aria-orientation`, which runs across the group.
export const RESIZABLE_STYLE: readonly string[] = [
  '.fs-resizable{box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0}.fs-resizable-panel{box-sizing:border-box;min-width:0;min-height:0;overflow:auto}' +
    '.fs-resizable-handle{position:relative;display:flex;align-items:center;justify-content:center;flex:none;background:var(--fs-border);outline:none;transition:background-color var(--fs-duration) var(--fs-ease)}.fs-resizable-handle[aria-orientation="vertical"]{width:1px}.fs-resizable-handle[aria-orientation="horizontal"]{height:1px}' +
    // The wider line on hover is drawn over the panels, so nothing moves.
    '.fs-resizable-handle::after{content:"";position:absolute;z-index:1;background:var(--fs-ring);opacity:0;transition:opacity var(--fs-duration) var(--fs-ease)}.fs-resizable-handle[aria-orientation="vertical"]::after{inset:0 -1px}.fs-resizable-handle[aria-orientation="horizontal"]::after{inset:-1px 0}' +
    '.fs-resizable-handle:is(:focus-visible,:active,[data-hovering],[data-dragging])::after{opacity:1}.fs-resizable-handle[aria-disabled="true"]::after{display:none}' +
    '.fs-resizable-grip{--fs-icon-size:10px;position:relative;z-index:2;display:flex;align-items:center;justify-content:center;flex:none;width:12px;height:20px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-item);background:var(--fs-bg);color:var(--fs-muted-fg);pointer-events:none}.fs-resizable-handle[aria-orientation="horizontal"] > .fs-resizable-grip{rotate:90deg}' +
    '@media (forced-colors:active){.fs-resizable-handle{background:CanvasText}.fs-resizable-handle::after{background:Highlight}}',
];

export const handleAttrs = (props: { label: string }): Attrs => ({ 'aria-label': props.label });
