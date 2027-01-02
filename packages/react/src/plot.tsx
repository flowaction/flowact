'use client';

/**
 * React wrapper over the framework-free plot. The props with a setter that one render changes go to the plot's `update`
 * together, so axes and the series on them change as one; `overlay`, `onHiddenChange`, `onHighlightChange`,
 * `onZoomChange`, `onBrush`, `onDrillChange`, and `onTooltipItemChange` call the latest prop; so do `onLegendClick`, which makes the legend
 * items buttons, and `onPress`, which listens for a click, when they were set at creation; a change of any other option
 * recreates the plot. `renderTooltip` renders the tooltip's content through a portal, inside the caller's React tree.
 * Series come from the kind factories of `@flowact/chart`, and a new array of the same kinds with shallowly equal
 * options draws nothing new.
 */
import { createPlot, type Plot as PlotEngine, type PlotOptions, type TooltipContext } from '@flowact/chart';
import { useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { useInLanguage } from './language.tsx';
import { PLOT, keysOf, picked } from './options.ts';
import { useRecreate } from './recreate.ts';
import { usePortals } from './portals.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface PlotProps<R> extends Omit<PlotOptions<R>, 'tooltipContent'> {
  /** Renders the tooltip's content in place of its label and values. Whether it is set is read when the plot is created. */
  readonly renderTooltip?: (ctx: TooltipContext) => ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<PlotEngine<R>>;
}

const CREATE = keysOf(PLOT, 'recreate');
const SET = keysOf(PLOT, 'setter');

export const Plot = /* @__PURE__ */ takesRef(function Plot<R>(asked: PlotProps<R>): ReactNode {
  const props = useInLanguage('plot', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<PlotEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  /** The props the plot shows now, so a render passes only new values. */
  const applied = useRef(props);
  const portals = usePortals();
  const recreate = useRecreate(CREATE.map((k) => props[k]));

  useLayoutEffect(() => {
    const { renderTooltip, className: _c, style: _s, ref: _r, ...options } = latest.current;
    const el = (host.current as HTMLDivElement).ownerDocument.createElement('div');
    const plot = createPlot<R>(host.current as HTMLDivElement, {
      ...options,
      overlay: (layout) => latest.current.overlay?.(layout) ?? [],
      onHiddenChange: (hidden) => latest.current.onHiddenChange?.(hidden),
      ...(options.onLegendClick && { onLegendClick: (item) => latest.current.onLegendClick?.(item) }),
      onZoomChange: (zoom) => latest.current.onZoomChange?.(zoom),
      onBrush: (range) => latest.current.onBrush?.(range),
      onHighlightChange: (item) => latest.current.onHighlightChange?.(item),
      onTooltipItemChange: (item) => latest.current.onTooltipItemChange?.(item),
      onDrillChange: (path) => latest.current.onDrillChange?.(path),
      ...(options.onPress && { onPress: (press) => latest.current.onPress?.(press) }),
      ...(options.onMenu && { onMenu: (menu) => latest.current.onMenu?.(menu) }),
      ...(renderTooltip && {
        tooltipContent: (ctx: TooltipContext) => {
          portals.set(el, () => latest.current.renderTooltip?.(ctx));
          return el;
        },
      }),
    });
    applied.current = latest.current;
    engine.current = plot;
    return () => {
      engine.current = null;
      plot.destroy();
      portals.clear();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as PlotEngine<R>, recreate);

  useLayoutEffect(() => {
    const plot = engine.current;
    const a = applied.current;
    if (!plot) return;
    const changed = SET.filter((k) => props[k] !== a[k]);
    applied.current = props;
    if (changed.length > 0) plot.update(picked(props, changed));
  });

  return (
    <div ref={host} className={props.className} style={props.style}>
      {portals.nodes()}
    </div>
  );
});
