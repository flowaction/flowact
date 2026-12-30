import { bar, plotAnimation, plotHighlight, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { useMemo, useSyncExternalStore } from 'react';
import { weeksOf, type Week } from '../../../demo/src/showcase-data.ts';
import { PROJECTS, store, tasks } from './plan-data.ts';

const x = [{ field: 'week' as const }];
const y = [{ label: 'Days of work' }];
const series = PROJECTS.map((project) => bar<Week>({ value: project.id, label: project.name, stack: 'all', radius: 3 }));
const play = { animation: plotAnimation(), highlight: plotHighlight({ fade: 'series' }), tooltip: plotTooltip({ trigger: 'axis' }) };

export default function PlanWeeks() {
  const version = useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const weeks = useMemo(() => weeksOf(tasks()), [version]);
  return <Plot<Week> dataset={weeks} label="Days of work in each week" x={x} y={y} series={series} {...play} />;
}
