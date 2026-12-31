'use client';
import { Button, Dialog } from '@flowact/ui-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChartName } from '../chart-names.ts';
import { CHARTS } from '../charts.ts';
import { Code } from './code.tsx';

/**
 * Other numbers of the same size for the same rows, so a chart can move to them. The four prices of a candle move
 * together, and a number that is a share stays under 100.
 */
function others(rows: readonly object[]): object[] {
  const roll = () => 0.68 + Math.random() * 0.64;
  return rows.map((row) => {
    const same = 'high' in row ? 0.94 + Math.random() * 0.12 : undefined;
    return Object.fromEntries(Object.entries(row).map(([key, value]) => {
      if (typeof value !== 'number') return [key, value];
      const next = Number((value * (same ?? roll())).toFixed(Number.isInteger(value) ? 0 : 1));
      return [key, Math.abs(value) <= 100 ? Math.min(100, next) : next];
    }));
  });
}

/** One chart under the question it answers. It is made when it comes near the screen, and `turn` gives it new numbers. */
export function ChartTile({ name, ask, kind, columns, turn, level: Title = 'h3' }: { name: ChartName; ask: string; kind: string; columns: number; turn: number; level?: 'h3' | 'h2' }) {
  const tile = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry!.isIntersecting && (setNear(true), watch.disconnect()), { rootMargin: '600px' });
    watch.observe(tile.current!);
    return () => watch.disconnect();
  }, []);
  const { Draw, rows } = CHARTS[name];
  const data = useMemo(() => (turn && rows ? others(rows) : undefined), [turn, rows]);
  return (
    <article ref={tile} id={name} className="tile" style={{ gridColumn: `span ${columns}` }}>
      <header>
        <div><Title>{ask}</Title><p>{kind}</p></div>
        <Dialog title={kind} description={ask} size="lg" trigger={<Button variant="ghost" size="sm" aria-label={`Code of ${kind}`}>Code</Button>}>
          <Code from={`/source/charts/${name}`} label={`Code of ${kind}`} />
        </Dialog>
      </header>
      <div className="tile-draw">{near && <Draw {...(data && { data: data as never })} />}</div>
    </article>
  );
}
