/**
 * Kanban page data: 10,000 cards (N from ?rows=) in 6 columns and 4 lanes with WIP limits. Review sits
 * at its blocking limit and every In progress cell at its blocking per-lane limit, so drops there are
 * refused. The vanilla, React, Vue, Angular, and Svelte pages show the same board from this module.
 * `?relations=1` gives a few cards relations, one of them to a record that does not exist. `?dates=1` gives every card a
 * floating start time the board shows on the card, in `?locale=`, `?hourCycle=`, and `?calendarSystem=`. `?dates=range`
 * adds an end one to three days later to three cards in four and marks a card that is not done overdue when its last
 * date is before `?now=` (a floating wall time, default 2026-06-15T12:00). `?sort=end` orders each cell by the end, empty last.
 * `?height=auto` makes each card as tall as its text, and gives the cards texts of one to twelve phrases.
 */
import { createStore, type Id, type Relation } from '@flowact/data';
import type { OpenInfo, OpenPart, SelectionChange } from '@flowact/dom';
import { evenKeys, kanbanColumnEdit, type CardEditorFactory, type CardField, type KanbanColumn, type KanbanColumnChange, type KanbanCallbacks, type KanbanCollapsed, type KanbanMessages, type KanbanOptions, type KanbanLane } from '@flowact/kanban';
import { isoDateTime, isoLocalDateTime, keyField, type WallTime } from '@flowact/time';
import { listContainer, listPopup } from './dialog-list.ts';
import { CALENDAR, customMessages, KANBAN, TIME } from './messages.ts';
import { uniqueTask } from './sample-names.ts';
import { menuOption } from './menu-demo.ts';

export interface Task {
  readonly id: number;
  readonly title: string;
  readonly status: string;
  readonly team: string;
  readonly order: string;
  readonly points: number;
  /** Read and written only by the `?messages=custom` editor's Due field. */
  readonly due?: string;
  /** Relations to other cards, with `?relations=1`. */
  readonly links?: readonly Relation[];
  /** A floating wall time, with `?dates=1`. */
  readonly start?: string;
  /** A floating wall time, with `?dates=range`. */
  readonly end?: string;
}

const params = new URLSearchParams(location.search);
const total = Number(params.get('rows') ?? 10_000);
const withRelations = params.get('relations') === '1';
const withRange = params.get('dates') === 'range';
const withDates = params.get('dates') === '1' || withRange;
/** `?card=rich`: the vanilla page draws cards with `kanbanCard`, on titles that read like work items. */
export const richCards = params.get('card') === 'rich';
/** `?height=auto`: cards as tall as their text, which then runs from one phrase to twelve. */
const autoHeight = params.get('height') === 'auto';
/** `?card=controls`: the vanilla page draws a button and a text field in every card, as an app with its own controls does. */
export const cardControls = params.get('card') === 'controls';
const PHRASES = [
  'Archive closed projects from last year',
  'Audit holiday calendars for 2027',
  'Draft release notes',
  'Fix time zone drift in recurring reminders',
  'Review vendor contract renewal terms and pricing tiers',
  'Add keyboard shortcuts to the planner',
  'Migrate reports to the new data warehouse',
  'Plan onboarding week',
  'Move invoice export to the nightly batch window',
  'Check contrast of the new dark theme',
  'Agree on the freeze dates with support',
  'Split the import job by region',
  'Write the backup restore drill',
  'Collect feedback on the mobile board',
  'Renew the signing certificate',
  'Close out the vendor trial',
  'Publish the maintenance window',
  'Tag owners on stale tasks',
];
/** Up to eleven more phrases, another number of them from card to card. */
const more = (id: number) => Array.from({ length: (id * 7) % 12 }, (_, i) => `. ${PHRASES[(id + i) % PHRASES.length]}`).join('');
const pad = (n: number) => String(n).padStart(2, '0');
/** Spread over months, days, and all 24 hours, so 12- and 24-hour text differ. */
const startOf = (id: number) => `2026-${pad(1 + (id % 12))}-${pad(1 + (id % 28))}T${pad(id % 24)}:${pad((id * 7) % 60)}`;
const endOf = (id: number) => new Date(Date.parse(`${startOf(id)}Z`) + (1 + (id % 3)) * 86_400_000).toISOString().slice(0, 16);
/**
 * Card 1 relates to 2, to 4001 (Ready, alpha) with a kind, to itself, to 10000 (Done, delta), and to 99999, which
 * does not exist; 3 and 4001 relate back to 1. So card 1 shows 4 related cards and 2, 3, 4001, and 10000 show 1.
 */
const LINKS: Readonly<Record<number, readonly Relation[]>> = {
  1: [{ source: 2 }, { source: 4001, kind: 'blocks' }, { source: 1 }, { source: 10_000 }, { source: 99_999 }],
  3: [{ source: 1 }],
  4001: [{ source: 1, kind: 'blocked by' }],
};
/** `?lanes=` keeps the first N teams. */
const teams = ['alpha', 'beta', 'gamma', 'delta'].slice(0, Number(params.get('lanes') ?? 4));
/** `?even` fills the columns alike: 4, 3, 3, 3, 2, 3 cards of 18. */
const share = params.has('even') ? [4, 3, 3, 3, 2, 3].map((n) => n / 18) : [0.4, 0.2, 0.16, 0.12, 0.07, 0.05];
const perCell = share.map((s) => Math.round((total * s) / teams.length));
const columns = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'ready', label: 'Ready', limit: { max: 4 * (perCell[1] as number) } },
  { id: 'doing', label: 'In progress', limit: { perLane: new Map(teams.map((t) => [t, perCell[2] as number])), policy: 'block' as const } },
  { id: 'review', label: 'Review', limit: { max: 4 * (perCell[3] as number), policy: 'block' as const } },
  { id: 'testing', label: 'Testing' },
  { id: 'done', label: 'Done' },
];

function makeRecords(): Task[] {
  const records: Task[] = [];
  columns.forEach((col, ci) => {
    for (const team of teams) {
      for (const order of evenKeys(perCell[ci] as number)) {
        const id = records.length + 1;
        const links = withRelations ? LINKS[id] : undefined;
        records.push({ id, title: `${richCards ? (PHRASES[id % PHRASES.length] as string) : uniqueTask(id - 1)}${autoHeight ? more(id) : ''}`, status: col.id, team, order, points: (id * 7) % 13, ...(links && { links }), ...(withDates && { start: startOf(id) }), ...(withRange && id % 4 > 0 && { end: endOf(id) }) });
      }
    }
  });
  return records;
}

/** Card component mounts and unmounts on the wrapper pages; card view creations and destroys on the vanilla page. */
export const log = { created: 0, destroyed: 0 };

/** Every board event in order, as [name, payload], recorded through the option callbacks (props and emits on the wrapper pages). */
export const events: [string, unknown][] = [];
const record = (name: string) => (e: unknown) => void events.push([name, e]);
/** Selections the board reported, in order; with `&apply` the page applies each through the same hook a test uses. */
export const selections: Id[][] = [];
/** Opens the board reported: the card, the part hit, the gesture, and the record's title, so a test sees it came with it. */
export const opens: { id: Id; part: OpenPart; type: string; name: string }[] = [];
/** `?selection=1,2`: the ids the page holds as the controlled selection, undefined without it. */
export const startSelection: readonly Id[] | undefined = params.has('selection') ? params.get('selection')!.split(',').filter(Boolean).map(Number) : undefined;
/** `?readonly`: no editor, so no open gesture of the board's own runs into one. The option is `?lock` below. */
export const readOnly = params.has('readonly');

/** `?lock=1,2` locks those cards through `readOnly`, `?lock=all` passes `readOnly: true`. */
const lock = params.get('lock');
export const lockOption: KanbanOptions<Task>['readOnly'] = lock === null ? undefined : lock === 'all' ? true : (r) => lock.split(',').includes(String(r.id));
/** Every `{ record, to }` a `?block` page's `canDrop` was asked, so a check can count how often a drag asks. */
export const drops: { record: Id; to: unknown }[] = [];
/** `?block=<lane id>`: that lane refuses every card. A lane, not a column, so no WIP limit answers first. */
let blockLane = params.get('block');
/** Makes `canDrop` answer true from now on, so a check can see whether a view kept an answer past its gesture. */
export const allowAll = (): void => void (blockLane = null);
export const blockOption: KanbanOptions<Task>['canDrop'] =
  params.get('block') === null
    ? undefined
    : ({ record, to }) => {
        drops.push({ record: record.id, to });
        return blockLane === null || String(to.lane) !== blockLane;
      };

export const callbacks: KanbanCallbacks = {
  onSelectionChange: record('selectionChange'),
  onFocusChange: record('focusChange'),
  onDragStart: record('dragStart'),
  onDragCancel: record('dragCancel'),
  onMove: record('move'),
  onMoveRefused: record('moveRefused'),
  onCollapsedChange: record('collapsedChange'),
  onColumnChange: (change) => {
    record('columnChange')(change);
    (window as unknown as { demo?: KanbanDemo }).demo?.columns(change.columns);
  },
};

/** What every page passes besides its own data: the selection and open signals of the shared rules. */
export const signals = {
  ...(startSelection && { selection: startSelection }),
  onSelectionChange: (change: SelectionChange): void => {
    record('selectionChange')(change);
    selections.push([...change.ids]);
    if (params.has('apply')) (window as unknown as { demo?: KanbanDemo }).demo?.selection(change.ids);
  },
  ...menuOption,
  ...(params.has('open') && {
    onOpen: (open: OpenInfo<Task>): void => {
      opens.push({ id: open.id, part: open.part, type: open.event.type, name: open.record.title });
      if (params.get('open') === 'prevent') open.event.preventDefault();
    },
  }),
};

export const meta = (t: Pick<Task, 'id' | 'points'>): string => `#${t.id} · ${t.points} pts`;

/** Every board option but `card`, on a fresh store. */
export function boardOptions(): Omit<KanbanOptions<Task>, 'card' | 'editor' | 'fields'> {
  return {
    store: createStore<Task>({ getId: (t) => t.id, records: makeRecords() }),
    column: 'status',
    columns,
    lane: 'team',
    lanes: teams.map((t) => ({ id: t, label: `Team ${t}` })),
    rank: 'order',
    cardHeight: autoHeight ? 'auto' : richCards ? 164 : withDates ? 72 : 56,
    label: 'Tasks',
    // `?columns` lets the user move and rename the columns, which the page then passes back; `&fixed=<id>` refuses a change of that one.
    ...(params.has('columns') && { columnEdit: kanbanColumnEdit, canChangeColumn: ({ id }: KanbanColumnChange) => id !== params.get('fixed') }),
    ...(customMessages && { messages: KANBAN, zone: 'Pacific/Auckland', calendar: CALENDAR, timeEditorMessages: TIME }),
    ...(withRelations && { relations: 'links' as const }),
    ...(withDates && {
      cardDate: keyField<Task>('start', isoLocalDateTime),
      locale: params.get('locale') ?? 'en-US',
      hourCycle: params.get('hourCycle') === 'h23' ? ('h23' as const) : ('h12' as const),
      calendarSystem: params.get('calendarSystem') ?? 'gregory',
    }),
    ...(params.get('sort') === 'end' && { sort: [{ value: (t: Task) => t.end ?? null, dir: 'asc' as const }] }),
    ...(withRange && {
      cardEnd: keyField<Task>('end', isoLocalDateTime),
      overdue: (t: Task) => t.status !== 'done',
      now: () => Date.parse(`${params.get('now') ?? '2026-06-15T12:00'}Z`) as WallTime,
    }),
  };
}

export interface KanbanDemo {
  /** Shows only cards whose title contains `text`. */
  filter(text: string): void;
  /** Shows these cards as picked, through the `selection` prop on the wrapper pages. */
  selection(ids: readonly Id[]): void;
  /** Shows exactly these columns and lanes collapsed, through the `collapsed` prop on the wrapper pages. */
  collapsed(next: KanbanCollapsed): void;
  /** Shows these columns in place of the scenario's. */
  columns(columns: readonly KanbanColumn[]): void;
  /** Shows these lanes in place of the scenario's. */
  lanes(lanes: readonly KanbanLane[]): void;
  cardHeight(height: number | 'auto'): void;
  /** Orders each cell by these keys, then rank; null by rank alone. */
  sort(keys: TaskSort | null): void;
  /** Wrapper pages only: passes this message table as a new prop. */
  messages?(messages: Partial<KanbanMessages>): void;
  /** Wrapper pages only: passes these time editor options as new props, keeping the others. */
  time?(options: KanbanTime): void;
  unmount(): void;
}

export type TaskSort = KanbanOptions<Task>['sort'];

/** The card editor's time options that a wrapper page can change. */
export type KanbanTime = Partial<Pick<KanbanOptions<Task>, 'zone' | 'calendar' | 'timeEditorMessages'>>;

export const titleFilter = (text: string) => (t: Task) => t.title.includes(text);

/** Card editors closed so far: custom editor destroys on the vanilla page, editor component unmounts on the wrapper pages. */
export const editorLog = { destroyed: 0 };

const editorParam = new URLSearchParams(location.search).get('editor');

/** `?editor=custom` replaces the default card editor with a one-textarea editor of the title. */
export const customEditor = editorParam === 'custom';

/** The vanilla page's `?editor=custom` editor, a DOM factory. */
export const domEditor: CardEditorFactory<Task> = (el, { record }) => {
  const text = document.createElement('textarea');
  text.name = 'title';
  text.setAttribute('aria-label', 'Title');
  text.value = record.title;
  el.append(text);
  return { read: () => ({ title: text.value.trim() }), destroy: () => void editorLog.destroyed++ };
};

/** Titles the `?editor=list` popup offers. */
export const LIST_TITLES = ['Backlog grooming', 'Design review', 'Release checklist'] as const;

/** `?editor=list` replaces the card editor with a popup list of titles; `?editor=list-body` draws that list under `body`. */
export const listEditor = editorParam === 'list' || editorParam === 'list-body';

/** The `?editor=list` editor: a trigger the dialog focuses, and a list drawn in the dialog, or under `body` with `list-body`. */
export const domListEditor: CardEditorFactory<Task> = (el, { record }) => {
  const popup = listPopup(el, { label: 'Title', items: LIST_TITLES, value: record.title, container: listContainer(el, editorParam === 'list-body') });
  return {
    read: () => ({ title: popup.value() }),
    destroy: () => {
      popup.destroy();
      editorLog.destroyed++;
    },
  };
};

/** Fields of the default card editor: title, points, status, and team, with `?messages=custom` a Due time, and with `?relations=1` the relations. */
export function cardFields(options: Pick<KanbanOptions<Task>, 'columns' | 'lanes'>): CardField<Task>[] {
  return [
    { key: 'title', label: 'Title', validate: (title) => (String(title).trim() ? null : 'enter a title.') },
    { key: 'points', label: 'Points', type: 'number' },
    { key: 'status', label: 'Status', type: 'select', options: options.columns.map((c) => ({ value: c.id, label: c.label })) },
    { key: 'team', label: 'Team', type: 'select', options: (options.lanes ?? []).map((l) => ({ value: l.id, label: l.label })) },
    ...(customMessages ? [{ key: 'due' as const, label: 'Due', time: keyField<Task>('due', isoDateTime) }] : []),
    ...(withRelations ? [{ key: 'links' as const, label: 'Related cards', relations: 'links' as const, cardName: (t: Task) => t.title }] : []),
  ];
}
