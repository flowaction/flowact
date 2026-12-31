'use client';
/** One plan and the ways to look at it. The views share a store, so the picture changes and the plan does not. */
import { Button, ToggleGroup } from '@flowact/ui-react';
import { type ComponentType, lazy, Suspense, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { DOCS } from '../name.ts';
import { WAY_NAMES, WAYS, type WayName } from '../ways.ts';
import { daysOf, dayText, isTask, store, tasks, TEAMS, teamName, teamOf } from '../views/plan-data.ts';
import { Code } from './code.tsx';

export const DRAW: Readonly<Record<WayName, ComponentType>> = {
  gantt: lazy(() => import('../views/gantt.tsx')),
  grid: lazy(() => import('../views/grid.tsx')),
  board: lazy(() => import('../views/board.tsx')),
  calendar: lazy(() => import('../views/calendar.tsx')),
  load: lazy(() => import('../views/load.tsx')),
  network: lazy(() => import('../views/network.tsx')),
  weeks: lazy(() => import('../views/weeks.tsx')),
  effort: lazy(() => import('../views/effort.tsx')),
  pivot: lazy(() => import('../views/pivot.tsx')),
};
const SHOW = [{ value: 'view', label: 'View' }, { value: 'code', label: 'Code' }];

/** Changes the page in one soft step where the browser can, and at once where it cannot or the visitor asks for less motion. */
export function softly(change: () => void): void {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) change();
  else document.startViewTransition(() => flushSync(change));
}

export function Ways() {
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version, () => 0);
  const [way, setWay] = useState<WayName>('gantt');
  const [show, setShow] = useState('view');
  const Draw = DRAW[way];
  const work = tasks().filter(isTask);
  const load = TEAMS.map(({ id }) => [id, work.filter((task) => teamOf(task) === id).reduce((sum, task) => sum + daysOf(task), 0)] as const).sort((a, b) => b[1] - a[1]);
  return (
    <div className="ways">
      <div className="ways-names" role="group" aria-label="Ways to look at the plan">
        {WAY_NAMES.map((name) => (
          <button key={name} type="button" aria-pressed={name === way} onClick={() => softly(() => setWay(name))}>
            <strong>{WAYS[name].ask}</strong><span>{WAYS[name].name}</span>
          </button>
        ))}
      </div>
      <div className="stage ways-stage">
        <div className="stage-bar">
          <ToggleGroup label="Show" items={SHOW} value={[show]} onChange={([next]) => next && setShow(next)} variant="segmented" emptiable={false} size="sm" />
          <p>{WAYS[way].use}</p>
          <a className="to-docs" href={`${DOCS}/reference/${WAYS[way].docs}/`}>{WAYS[way].name} docs</a>
          <Button size="sm" disabled={!store.canUndo} onPress={() => void store.undo()}>Undo</Button>
        </div>
        {show === 'view' ? <div className="stage-view" data-way={way}><Suspense fallback={<p className="wait" role="status">Loading the view</p>}><Draw /></Suspense></div> : <Code key={way} from={`/source/views/${way}`} label={`Code of the ${WAYS[way].name}`} tall />}
        <dl className="ways-facts" aria-live="polite">
          <div><dt>Launch</dt><dd>{dayText(store.get('p6')?.end)}</dd></div>
          <div><dt>Tasks</dt><dd>{work.length}</dd></div>
          <div><dt>Days of work</dt><dd>{work.reduce((sum, task) => sum + daysOf(task), 0)}</dd></div>
          <div><dt>Most work</dt><dd>{`${teamName(load[0]![0])}, ${load[0]![1]} days`}</dd></div>
        </dl>
      </div>
    </div>
  );
}
