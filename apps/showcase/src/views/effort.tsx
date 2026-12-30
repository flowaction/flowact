import { plotAnimation, plotTooltip, treemap } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { useMemo, useSyncExternalStore } from 'react';
import { daysOf, isTask, PROJECTS, store, tasks } from './plan-data.ts';

interface Box { readonly id: string; readonly name: string; readonly in?: string; readonly days?: number }
const series = [treemap<Box>({ node: 'id', parent: 'in', category: 'name', value: 'days', label: 'Days', padding: [3, 1] })];
const play = { animation: plotAnimation(), tooltip: plotTooltip() };

export default function PlanEffort() {
  const version = useSyncExternalStore((changed) => store.subscribe(changed), () => store.version);
  const boxes = useMemo<Box[]>(() => [...PROJECTS, ...tasks().filter(isTask).map((task) => ({ id: task.id, name: task.name, in: task.project, days: daysOf(task) }))], [version]);
  return <Plot<Box> dataset={boxes} label="Days of work in each task" series={series} legend={false} {...play} />;
}
