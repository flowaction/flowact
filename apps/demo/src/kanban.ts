/**
 * Kanban demo, vanilla: the board of `kanban-scenario.ts` with DOM card views and the default card editor on
 * title, points, status, and team. `?editor=custom` replaces the editor with a one-textarea editor of the title.
 * `?shape=nested` mounts the board on service-shaped copies of the cards instead, with status and rank nested under
 * `fields` as Jira has them, read and written through field accessors.
 */
import { createStore, type RecordField, type Scalar } from '@flowact/data';
import { createKanban, kanbanCard } from '@flowact/kanban';
import type { RowFactory } from '@flowact/dom';
import { allowAll, blockOption, boardOptions, callbacks, cardControls, cardFields, customEditor, domEditor, domListEditor, drops, editorLog, events, listEditor, lockOption, log, meta, opens, readOnly, richCards, selections, signals, titleFilter, type KanbanDemo, type Task } from './kanban-scenario.ts';

const root = document.getElementById('board') as HTMLElement;
/** What the `?card=controls` button heard, so a test sees its own press went through and the board's did not. */
const probe: string[] = [];
const card: RowFactory<Pick<Task, 'id' | 'title' | 'points'>> = (el) => {
  log.created++;
  const title = document.createElement('div');
  const info = document.createElement('div');
  info.dir = 'auto';
  info.className = 'meta';
  el.append(title, info);
  // `?card=controls`: the app's own control and field in the card, which keep their keys and their double click.
  if (cardControls) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'probe';
    button.textContent = 'Act';
    button.addEventListener('click', () => void probe.push('click'));
    button.addEventListener('dblclick', () => void probe.push('dblclick'));
    const field = document.createElement('input');
    field.className = 'probe';
    field.value = 'text';
    el.append(button, field);
  }
  return {
    update(task) {
      title.textContent = task.title;
      info.textContent = meta(task);
    },
    destroy: () => void log.destroyed++,
  };
};

const LABELS = [['Billing', 'violet'], ['Backend', 'teal'], ['Ops', 'orange'], ['Design', 'pink'], ['Docs', 'blue']] as const;
const PEOPLE = [['Mina Kang', 'orange'], ['Jon Silva', 'blue'], ['Ada Lin', 'green'], ['Ravi Shah', 'violet'], ['Eli Ortiz', 'pink']] as const;
const day = (id: number) => new Date(Date.UTC(2026, 11, 14 + (id % 24)));
/** `?card=rich`: every part of the default card, each derived from the card's id. */
const richCard = kanbanCard<Task>({
  title: (t) => t.title,
  key: (t) => `FS-${t.id}`,
  flag: (t) => (t.points > 9 ? { label: 'High priority', tone: 'danger', icon: 'arrow-up' } : t.points > 5 ? { label: 'Medium priority', tone: 'warning' } : undefined),
  labels: (t) => [LABELS[t.id % 5], ...(t.id % 3 ? [] : [LABELS[(t.id + 1) % 5]])].map((l) => ({ text: l![0], color: l![1] })),
  progress: (t) => (t.status === 'backlog' ? undefined : t.status === 'done' ? 1 : (t.id % 5) / 5),
  due: (t) => (t.id % 4 === 3 ? undefined : { text: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(day(t.id)), label: `Due ${day(t.id).toDateString()}`, tone: t.id % 24 < 4 ? 'warning' : 'neutral' }),
  counts: [
    { icon: 'check', value: (t) => (t.id % 3 === 2 ? undefined : `${t.id % 4}/4`), label: (v) => `Subtasks ${v} done` },
    { icon: 'link', value: (t) => (t.id % 2 ? t.id % 7 : undefined), label: (v) => `${v} links` },
  ],
  people: (t) => Array.from({ length: 1 + (t.id % 4) }, (_, i) => PEOPLE[(t.id + i) % 5]!).map(([name, color]) => ({ name, color })),
  editLabel: (t) => `Edit ${t.title}`,
});

/** A card as a tracker service stores it: the status is an object and the rank a field, both under `fields`. */
interface Issue {
  readonly id: number;
  readonly title: string;
  readonly team: string;
  readonly points: number;
  readonly fields: { readonly status: { readonly name: string; readonly category: string }; readonly rank: string };
}
const status: RecordField<Issue, Scalar> = {
  read: (r) => r.fields.status.name,
  write: (r, name) => ({ ...r, fields: { ...r.fields, status: { ...r.fields.status, name: String(name) } } }),
};
const rank: RecordField<Issue, string> = {
  read: (r) => r.fields.rank,
  write: (r, rank) => ({ ...r, fields: { ...r.fields, rank } }),
};

const options = boardOptions();
performance.mark('fs:render-start');
if (new URLSearchParams(location.search).get('shape') === 'nested') {
  const issues = options.store.ids().map((id): Issue => {
    const { status: name, order, ...rest } = options.store.get(id) as Task;
    return { ...rest, fields: { status: { name, category: name === 'done' ? 'done' : 'open' }, rank: order } };
  });
  const store = createStore<Issue>({ getId: (t) => t.id, records: issues });
  const { columns, lanes, cardHeight, label } = options;
  const kanban = createKanban<Issue>(root, { store, column: status, columns, lane: 'team', lanes: lanes!, rank, cardHeight, label: label!, ...callbacks, card });
  Object.assign(window, { kanban, store, log, events, columns });
} else {
  // `?icons=custom`: the board's own icon map (a dash for the lane and column toggle) wins over a preset's set.
  // `?icons=markup`: the same dash as SVG markup, with either kind of quote.
  const dash = { custom: 'M5 12h14', markup: `<g fill='none'><path d='M5 12h14' stroke-linecap="round"/></g>` }[new URLSearchParams(location.search).get('icons') ?? ''];
  const icons = dash === undefined ? undefined : { 'chevron-right': dash };
  // `?readonly` leaves the fields and the editor out, so the board has no editing for an open gesture to run into.
  const kanban = createKanban(root, { ...options, ...callbacks, ...signals, card: richCards ? richCard : card, ...(readOnly ? {} : { fields: cardFields(options) }), ...(icons && { icons }), ...(customEditor && { editor: domEditor }), ...(listEditor && { editor: domListEditor }), ...(lockOption !== undefined && { readOnly: lockOption }), ...(blockOption && { canDrop: blockOption }) });
  performance.mark('fs:first-render');

  const demo: KanbanDemo = {
    filter: (text) => kanban.setFilter(titleFilter(text)),
    selection: (ids) => kanban.setSelection(ids),
    collapsed: (next) => kanban.setCollapsed(next),
    columns: (columns) => kanban.setColumns(columns),
    lanes: (lanes) => kanban.setLanes(lanes),
    cardHeight: (px) => kanban.setCardHeight(px),
    sort: (keys) => kanban.setSort(keys ?? null),
    unmount: () => kanban.destroy(),
  };
  Object.assign(window, { kanban, store: options.store, log, editorLog, demo, events, selections, opens, probe, columns: options.columns, lanes: options.lanes, drops, allowAll });
}
