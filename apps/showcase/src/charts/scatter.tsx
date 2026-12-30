import { plotAnimation, plotHighlight, plotTooltip, scatter } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = Array.from({ length: 90 }, (_, i) => {
  const kind = i % 3;
  const near = (step: number) => ((i * step) % 101) / 101 - 0.5;
  return { species: ['Finch', 'Thrush', 'Jay'][kind]!, wing: Math.round(70 + kind * 34 + near(37) * 34), weight: Math.round(18 + kind * 38 + near(37) * 22 + near(71) * 24) };
});
const series = [
  ...['Finch', 'Thrush', 'Jay'].map((species, i) =>
    scatter<(typeof rows)[number]>({ xValue: 'wing', yValue: (bird) => (bird.species === species ? bird.weight : null), label: species, marker: (['circle', 'diamond', 'square'] as const)[i]!, size: 9 }),
  ),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Scatter({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Birds by wing and weight" x={[{ scale: 'linear', label: 'Wing, mm' }]} y={[{ label: 'Weight, g' }]} series={series} {...play} />;
}
