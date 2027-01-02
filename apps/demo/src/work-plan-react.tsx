/** Work plan, React: the vanilla page's three options through the React wrappers. */
import { Gantt, Grid, Scheduler } from '@flowact/react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { gantt, hours, team } from './work-plan-setup.ts';

const put = (name: string) => (engine: unknown) => void Object.assign(window, { [name]: engine });
performance.mark('fs:render-start');
flushSync(() =>
  createRoot(document.getElementById('root') as HTMLElement).render(
    <>
      <div><Gantt {...gantt} ref={put('gantt')} /></div>
      <div><Grid {...hours} ref={put('grid')} /></div>
      <div><Scheduler {...team} ref={put('scheduler')} /></div>
    </>,
  ),
);
performance.mark('fs:first-render');
