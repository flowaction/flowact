import { toXlsx } from '@flowact/export';
import { createGantt, ganttSheet } from '@flowact/gantt';
import { ZOOM_LEVELS } from '@flowact/timeline';
import { adoptStyle, BASE_CSS, TABS_CSS, TOKENS_CSS } from '@flowact/ui-css';
import { barContentLog, columnStates, levelButtons, opens, options, plan, previews, scheduler, selections, store, tooltipLog, zooms, type GanttDemo } from './gantt-setup.ts';

// The page toolbar is drawn with the ui-css primitives; Discard is the quiet danger action next to Apply.
// The segmented control takes the toolbar's small size, so it lines up with the sm buttons beside it.
const PAGE_CSS = `.fs-btn.is-danger[data-variant="ghost"]{--_fg:color-mix(in oklab,var(--fs-danger) 78%,var(--fs-fg))}
.demo-toolbar .fs-seg{box-sizing:border-box;height:var(--fs-control-sm)}
.demo-toolbar .fs-seg-item{min-width:0;padding:0 var(--fs-control-pad-xs)}`;
for (const css of [TOKENS_CSS, BASE_CSS, TABS_CSS, PAGE_CSS]) adoptStyle(document.documentElement, css);

performance.mark('fs:render-start');
const gantt = createGantt(document.getElementById('root') as HTMLElement, options);
performance.mark('fs:first-render');
// The grid drew before this line, so the schedule columns are blank until the Gantt knows an app reads the schedule.
plan.read = () => gantt.getSchedule();
plan.read();

// The day to quarter zoom levels as a segmented control: one Tab stop, arrow keys pick the next level. It follows the
// wheel, key, and button zooms, which also reach hour and year; there no level is checked.
const seg = document.getElementById('zoom-levels')!;
const label = (name: string): string => name[0]!.toUpperCase() + name.slice(1);
const levels = ZOOM_LEVELS.filter(({ name }) => name !== 'hour' && name !== 'year').map(({ name }) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'fs-seg-item';
  b.setAttribute('role', 'radio');
  b.dataset.zoom = name;
  b.textContent = label(name);
  b.addEventListener('click', () => {
    gantt.setZoom(name);
    sync();
  });
  return b;
});
seg.append(...levels);
const sync = (): void => {
  const at = gantt.getZoom();
  const stop = levels.find((b) => b.dataset.zoom === at) ?? levels[0];
  for (const b of levels) {
    b.setAttribute('aria-checked', String(b.dataset.zoom === at));
    b.tabIndex = b === stop ? 0 : -1;
  }
};
seg.addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  // In rtl the next level is drawn to the left.
  const flip = getComputedStyle(seg).direction === 'rtl' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight');
  const i = (Math.max(0, levels.findIndex((b) => b.dataset.zoom === gantt.getZoom())) + (flip ? -step : step) + levels.length) % levels.length;
  levels[i]!.click();
  levels[i]!.focus();
});
sync();
const later = (): void => void requestAnimationFrame(sync);
document.getElementById('root')!.addEventListener('wheel', later, { passive: true });
document.getElementById('root')!.addEventListener('keyup', later);
document.getElementById('zoom-in')!.addEventListener('click', () => {
  gantt.zoomIn();
  sync();
});
document.getElementById('zoom-out')!.addEventListener('click', () => {
  gantt.zoomOut();
  sync();
});

const demo: GanttDemo = { collapsed: (rows) => gantt.setCollapsed(rows), zoom: (name) => (gantt.setZoom(name), sync()), columnState: (s) => gantt.setColumnState(s), selection: (ids) => gantt.setSelection(ids), markers: (m) => gantt.setMarkers(m), statusDate: (at) => gantt.setStatusDate(at), layers: (l) => gantt.setLayers(l), alternative: (a) => gantt.setAlternative(a), baselines: (b) => gantt.setBaselines(b), calendars: (c) => gantt.setCalendars(c), unmount: () => gantt.destroy() };
levelButtons(demo.alternative);
Object.assign(window, { gantt, store, scheduler, previews, columnStates, zooms, selections, opens, demo, createGantt, ganttOptions: options, ganttSheet, toXlsx, barContentLog, tooltipLog });
