import { plotAnimation, plotTooltip, radar } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  { skill: 'Speed', home: 82, away: 64 }, { skill: 'Passing', home: 71, away: 88 }, { skill: 'Defence', home: 60, away: 76 },
  { skill: 'Attack', home: 90, away: 70 }, { skill: 'Stamina', home: 68, away: 81 }, { skill: 'Tactics', home: 77, away: 72 },
];
const series = [
  radar<(typeof rows)[number]>({ value: 'home', label: 'Home', max: 100, fill: true }),
  radar<(typeof rows)[number]>({ value: 'away', label: 'Away', max: 100, fill: true }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip() };

export default function Radar({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Two teams by six skills" rotation={[{ field: 'skill', scale: 'point' }]} radius={[{ grid: 'polygon', tickCount: 4, position: 'none' }]} series={series} {...play} />;
}
