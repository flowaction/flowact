'use client';

/**
 * React wrapper over the framework-free chart. Changes of `data`, `areas`, and `rangeButtons` go through the chart's
 * setters, so a pressed range button survives them; `onBrush`, `onPress`, and `onMenu` call the latest prop; a change of any other option
 * recreates the chart.
 */
import { createChart, type Chart as ChartEngine, type ChartOptions } from '@flowact/chart';
import { useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { useInLanguage } from './language.tsx';
import { CHART, given, keysOf, live as liveOf } from './options.ts';
import { useRecreate } from './recreate.ts';
import { takesRef, useLayoutEffect } from './ref.ts';

export interface ChartProps<R> extends ChartOptions<R> {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<ChartEngine<R>>;
}

const CREATE = keysOf(CHART, 'recreate');
const LIVE = keysOf(CHART, 'live');

export const Chart = /* @__PURE__ */ takesRef(function Chart<R>(asked: ChartProps<R>): ReactNode {
  const props = useInLanguage('chart', asked);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<ChartEngine<R> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  /** What the chart shows now, so a render passes only new values. */
  const applied = useRef({ data: props.data, areas: props.areas, rangeButtons: props.rangeButtons });
  const recreate = useRecreate([...CREATE.map((k) => props[k]), ...given(props, LIVE)]);

  useLayoutEffect(() => {
    const { className: _c, style: _s, ref: _r, ...options } = latest.current;
    const chart = createChart<R>(host.current as HTMLDivElement, { ...options, ...liveOf(() => latest.current, LIVE), onBrush: (range) => latest.current.onBrush?.(range), ...(options.onPress && { onPress: (press) => latest.current.onPress?.(press) }), ...(options.onMenu && { onMenu: (menu) => latest.current.onMenu?.(menu) }) });
    applied.current = { data: options.data, areas: options.areas, rangeButtons: options.rangeButtons };
    engine.current = chart;
    return () => {
      engine.current = null;
      chart.destroy();
    };
  }, recreate);

  useImperativeHandle(props.ref, () => engine.current as ChartEngine<R>, recreate);

  useLayoutEffect(() => {
    const chart = engine.current;
    const a = applied.current;
    if (!chart) return;
    if (props.data !== a.data) chart.setData(props.data);
    if (props.areas !== a.areas) chart.setAreas(props.areas ?? []);
    if (props.rangeButtons !== a.rangeButtons) chart.setRangeButtons(props.rangeButtons ?? []);
    applied.current = { data: props.data, areas: props.areas, rangeButtons: props.rangeButtons };
  });

  return <div ref={host} className={props.className} style={props.style} />;
});
