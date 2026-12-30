/**
 * The one thing that moves by itself: once, a hand takes the bar of a task and pulls it, the work after it follows, and
 * then all of it goes back. The plan is really moved, so the date in the headline is the date of the plan.
 */
import type { Minute } from '@flowact/scheduling';
import { store } from '../views/plan-data.ts';

const TASK = 'p3';
const EASE = 'cubic-bezier(.3,.7,.2,1)';
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((done) => {
  const timer = setTimeout(done, ms);
  signal.addEventListener('abort', () => (clearTimeout(timer), done()), { once: true });
});

/** Runs once. Any press or key ends it at once with the plan as it was. Resolves when the plan is the visitor's again. */
export async function show(stage: HTMLElement, signal: AbortSignal): Promise<void> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  await wait(1200, signal);
  const bars = () => [...stage.querySelectorAll<HTMLElement>('.fs-gantt-bar[data-id]')];
  const bar = bars().find((one) => one.dataset.id === TASK);
  const task = store.get(TASK);
  if (signal.aborted || !bar || !task || store.canUndo || document.hidden || stage.getBoundingClientRect().top > innerHeight - 200) return;

  const places = () => new Map(bars().map((one) => [one.dataset.id, one.getBoundingClientRect().left]));
  /** Lets every bar but the held one slide from where it was. */
  const slide = (from: ReturnType<typeof places>, held?: string) => {
    for (const one of bars()) {
      const by = (from.get(one.dataset.id) ?? 0) - one.getBoundingClientRect().left;
      if (one.dataset.id !== held && Math.abs(by) > 1) one.animate([{ translate: `${by}px` }, { translate: '0' }], { duration: 480, easing: EASE });
    }
    stage.querySelector('.fs-gantt-links')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], 620);
  };

  const box = bar.getBoundingClientRect();
  const around = stage.getBoundingClientRect();
  const days = 7;
  const step = (box.width / ((task.end! - task.start!) / 1440)) * days;
  const hand = document.createElement('div');
  hand.className = 'show-hand';
  hand.setAttribute('aria-hidden', 'true');
  hand.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 2.5v16l4.2-3.9 2.7 6.2 2.7-1.2-2.7-6h5.8z" fill="#fff" stroke="#10233d" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const [x, y] = [box.left - around.left + Math.min(box.width / 2, 60), box.top - around.top + box.height / 2];
  hand.style.translate = `${x}px ${y}px`;
  stage.append(hand);
  hand.animate([{ opacity: 0, translate: `${x + 90}px ${y + 110}px` }, { opacity: 1, translate: `${x}px ${y}px` }], { duration: 500, easing: EASE });
  await wait(620, signal);
  if (!signal.aborted) {
    const pull = { duration: 700, easing: 'ease-in-out', fill: 'forwards' } as const;
    hand.animate([{ translate: `${x}px ${y}px` }, { translate: `${x + step}px ${y}px` }], pull);
    const drag = bar.animate([{ translate: '0' }, { translate: `${step}px` }], pull);
    await wait(700, signal);
    drag.cancel();
  }
  if (!signal.aborted) {
    const from = places();
    const tx = store.transact((draft) => draft.update(TASK, (old) => ({ ...old, start: (old.start! + days * 1440) as Minute, constraint: { type: 'SNET', date: (old.start! + days * 1440) as Minute } })));
    requestAnimationFrame(() => slide(from, TASK));
    await wait(1500, signal);
    const back = places();
    // Not a step of the visitor's: undone, and taken out of the history.
    if (tx) (store.undo(), store.forget(tx));
    if (!signal.aborted) requestAnimationFrame(() => slide(back));
  }
  hand.animate([{ opacity: 1 }, { opacity: 0 }], 200).finished.finally(() => hand.remove());
}
