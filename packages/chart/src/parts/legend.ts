import type { ContinuousColorMap, OrdinalColorMap, PiecewiseColorMap } from '../plot/color.ts';
import type { PlotLegendEntry } from '../plot/draw.ts';

/** A legend entry's text and swatch color; no color is the empty swatch, such as for days without values. */
export interface LegendEntry {
  readonly text: string;
  readonly fill?: string;
}

export function legendList(doc: Document): HTMLUListElement {
  const legend = doc.createElement('ul');
  legend.className = 'fs-chart-legend';
  return legend;
}

/** Shows `entries` in `legend`, which is hidden while there are none. */
export function fillLegend(legend: HTMLUListElement, entries: readonly LegendEntry[]): void {
  const doc = legend.ownerDocument;
  legend.hidden = entries.length === 0;
  legend.replaceChildren(
    ...entries.map(({ text, fill }) => {
      const item = doc.createElement('li');
      const swatch = doc.createElement('span');
      swatch.className = fill === undefined ? 'fs-chart-swatch fs-chart-empty' : 'fs-chart-swatch';
      if (fill !== undefined) swatch.style.background = fill;
      // Its own direction, so "30 to 40" in a right-to-left list does not show as "to 40 30".
      const label = doc.createElement('span');
      label.dir = 'auto';
      label.textContent = text;
      item.append(swatch, label);
      return item;
    }),
  );
}

/** The texts of a piecewise color map's steps, and a continuous map's range. */
export interface StepMessages {
  step(low: string, high: string): string;
  below(high: string): string;
  above(low: string): string;
}

/**
 * The legend entries of a color map, none a toggle: a continuous map's ramp with a tick at each of its colors' stops,
 * a piecewise map's step per color, an ordinal map's value per color.
 */
export function colorLegend(map: ContinuousColorMap | PiecewiseColorMap | OrdinalColorMap<number | string>, color: (v: never) => string | undefined, format: (v: number) => string, msgs: StepMessages): PlotLegendEntry[] {
  const at0 = color as (v: number | string) => string | undefined;
  if (map.type === 'ordinal') return map.values.map((v) => ({ text: typeof v === 'number' ? format(v) : String(v), fill: at0(v)!, fixed: true }));
  if (map.type === 'continuous') {
    const at = (k: number, n: number): number => map.min + ((map.max - map.min) * k) / n;
    // Sampled, since the map blends in Oklab and a CSS gradient between its colors would blend in sRGB.
    const colors = Array.from({ length: 9 }, (_, k) => at0(at(k, 8))!);
    return [{ text: msgs.step(format(map.min), format(map.max)), fixed: true, ramp: { colors, ticks: map.colors.map((_, k) => format(at(k, map.colors.length - 1))) } }];
  }
  return map.colors.map((fill, k) => {
    const [low, high] = [map.thresholds[k]!, map.thresholds[k + 1]!];
    return { text: low === -Infinity ? msgs.below(format(high)) : high === Infinity ? msgs.above(format(low)) : msgs.step(format(low), format(high)), fill, fixed: true };
  });
}
