import { plotAnimation, plotHighlight, plotTooltip, scatter } from '@flowact/chart';
import { Plot } from '@flowact/react';

export const rows = [
  ['Lyon', 11, 7.9, 520], ['Oslo', 17, 8.4, 710], ['Porto', 8, 7.1, 230], ['Vienna', 13, 8.8, 1980], ['Turin', 10, 6.4, 850], ['Ghent', 12, 8.1, 260],
  ['Prague', 9, 7.4, 1330], ['Zurich', 23, 8.7, 440], ['Athens', 7, 5.9, 640], ['Dublin', 21, 6.8, 590], ['Malmo', 15, 8, 350], ['Bern', 20, 8.3, 140],
].map(([city, rent, happy, people]) => ({ city: String(city), rent: Number(rent), happy: Number(happy), people: Number(people) }));
const series = [
  scatter<(typeof rows)[number]>({ xValue: 'rent', yValue: 'happy', z: 'people', label: 'Cities', size: { min: 8, max: 46 }, format: (people) => `${people} thousand people` }),
];
const play = { animation: plotAnimation(), tooltip: plotTooltip(), highlight: plotHighlight({ fade: 'global' }) };

export default function Bubbles({ data = rows }: { data?: typeof rows }) {
  return <Plot dataset={data} label="Twelve cities by rent, mood and size" x={[{ scale: 'linear', label: 'Rent, euros a square meter', min: 0 }]} y={[{ label: 'Happy, of 10', min: 5, max: 10 }]} legend={false} series={series} {...play} />;
}
