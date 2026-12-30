import { plotCanvas, plotTooltip, scatter } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = Array.from({ length: 100_000 }, (_, i) => {
  // Two arms that wind outward, thinner and looser toward the end.
  const out = Math.sqrt(((i * 7919) % 99_991) / 99_991);
  const loose = (step: number) => (((i * step) % 9973) / 9973 - 0.5) * (((i * 31) % 7) + 1);
  const angle = out * 7 + (i % 2) * Math.PI;
  return { arm: i % 2, x: out * 50 * Math.cos(angle) + loose(5953), y: out * 50 * Math.sin(angle) + loose(3571) };
});
const canvas = plotCanvas();
const series = [
  ...[0, 1].map((arm) => scatter<(typeof rows)[number]>({ xValue: (star) => (star.arm === arm ? star.x : null), yValue: 'y', label: `Arm ${arm + 1}`, size: 1.6 })),
];
const play = { tooltip: plotTooltip() };

export default function ManyPoints({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="One hundred thousand stars of a made-up galaxy" x={[{ scale: 'linear', position: 'none' }]} y={[{ position: 'none' }]} renderer={canvas} series={series} {...play} />;
}
