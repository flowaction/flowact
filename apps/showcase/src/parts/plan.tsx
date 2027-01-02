'use client';
/**
 * The first screen: what this is, how to install it, and a plan of three projects the visitor can move. The date over the
 * plan reads the same store as the views, so it is always the one the plan gives.
 */
import { Button, ButtonLink, CopyButton, ToggleGroup } from '@flowact/ui-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { TASKS } from '../../../demo/src/showcase-data.ts';
import Board from '../views/board.tsx';
import Gantt from '../views/gantt.tsx';
import Grid from '../views/grid.tsx';
import { DOCS, PRODUCT } from '../name.ts';
import { dayText, store } from '../views/plan-data.ts';
import { LookTabs } from './look-tabs.tsx';
import { show } from './show.ts';
import { softly } from './ways.tsx';

const LAUNCH = 'p6';
const FIRST_DATE = TASKS.find((task) => task.id === LAUNCH)!.end!;
const long = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const VIEWS = [{ value: 'gantt', label: 'Gantt' }, { value: 'grid', label: 'Grid' }, { value: 'board', label: 'Board' }];

export function Plan({ parts, blocks }: { parts: number; blocks: number }) {
  useSyncExternalStore((changed) => store.subscribe(changed), () => store.version, () => 0);
  const [view, setView] = useState('gantt');
  const stage = useRef<HTMLDivElement>(null);
  const [showing, setShowing] = useState(false);
  useEffect(() => {
    const over = new AbortController();
    const stop = () => over.abort();
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, stop, { capture: true, once: true, signal: over.signal });
    setShowing(true);
    void show(stage.current!, over.signal).finally(() => (stop(), setShowing(false)));
    return stop;
  }, []);
  const launch = store.get(LAUNCH)?.end ?? FIRST_DATE;
  const moved = launch !== FIRST_DATE;
  return (
    <section className="hero">
      <div className="hero-say">
        <h1>One UI kit for the whole app</h1>
        <div>
          <p>{parts} components, {blocks} blocks, and a Gantt, grid, scheduler, board, timeline, and charts over one set of records. Open source, for React, Vue, Svelte, and Angular.</p>
          <div className="hero-act">
            <div className="install"><code>npm install {PRODUCT}</code><CopyButton value={`npm install ${PRODUCT}`} messages={{ copy: 'Copy the install command' }} size="sm" /></div>
            <ButtonLink href={`${DOCS}/start/`} size="lg" variant="primary" className="on-field">Get started</ButtonLink>
          </div>
        </div>
      </div>
      <div className="hero-plan">
        <p>Drag <b>Order history</b>. The work after it moves, and so does the launch.</p>
        <p className="hero-date" aria-live={showing ? 'off' : 'polite'}>{moved ? 'Launch moved to ' : 'Launch on '}<strong>{dayText(launch, long)}</strong></p>
      </div>
      <div className="stage" ref={stage}>
        <div className="stage-bar">
          <ToggleGroup label="View of the plan" items={VIEWS} value={[view]} onChange={([next]) => next && softly(() => setView(next))} variant="segmented" emptiable={false} />
          <LookTabs />
          <Button disabled={!store.canUndo} onPress={() => void store.undo()}>Undo</Button>
        </div>
        <div className="stage-view">
          {view === 'gantt' && <Gantt />}
          {view === 'grid' && <Grid />}
          {view === 'board' && <Board />}
        </div>
      </div>
    </section>
  );
}
