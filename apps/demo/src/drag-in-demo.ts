/**
 * `?dragin`: a list of jobs beside the view, each dragged in with `dragSource`; a click or Enter opens the view's editor
 * instead. `window.dropped` holds the jobs a view took, which leave the list. The job `no` is one `dropIn` refuses.
 */
import { dragSource, type DragItem, type DropIn } from '@flowact/dom';

export interface Job {
  readonly id: string;
  readonly title: string;
}
const on = new URLSearchParams(location.search).has('dragin');
const JOBS: readonly (Job & { readonly minutes?: number })[] = [
  { id: 'job1', title: 'Survey', minutes: 90 },
  { id: 'job2', title: 'Report' },
  { id: 'no', title: 'Closed job' },
];
const dropped: string[] = [];
Object.assign(window, { dropped });

if (on) {
  const list = document.createElement('div');
  list.id = 'jobs';
  list.style.cssText = 'position:fixed;left:8px;bottom:8px;display:flex;gap:4px;padding:4px;background:Canvas;border:1px solid;z-index:1';
  for (const job of JOBS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = job.id;
    b.textContent = job.title;
    const item: DragItem = { data: job, label: job.title, ...(job.minutes && { duration: job.minutes }), onDrop: () => (dropped.push(job.id), b.remove()) };
    dragSource(b, item);
    b.addEventListener('click', () => {
      // The Gantt page and the browser each have a `window.scheduler` of their own, so the others are looked for first.
      const w = window as unknown as Record<string, { dropIn(item: DragItem): boolean } | undefined>;
      (w.gantt ?? w.timeline ?? w.scheduler)?.dropIn(item);
    });
    list.append(b);
  }
  document.body.append(list);
}
/** The option for a page whose address has `?dragin`; `make` is the page's record for a job. */
export const dragInOption = <R>(make: (job: Job) => R, asked?: unknown[]): { readonly dropIn?: (drop: DropIn) => R | null } =>
  on ? { dropIn: (drop) => (asked?.push(drop), (drop.data as Job).id === 'no' ? null : make(drop.data as Job)) } : {};
