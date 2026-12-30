// Writes the server-computed fixtures: five variants of one 1,000-record project, each holding dates and totals a
// server may legitimately send but local scheduling would compute differently. Rerun: node fixtures/server-computed/generate.ts
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export type Kind = 'task' | 'milestone' | 'summary';

export interface Link {
  readonly source: string;
  readonly type?: 'FS' | 'SS' | 'FF' | 'SF';
  /** Work minutes. */
  readonly lag?: number;
}

export interface Item {
  readonly id: string;
  readonly name: string;
  readonly kind: Kind;
  readonly parent?: string;
  /** ISO 8601: `YYYY-MM-DD`, or a date-time with an offset. */
  readonly start: string;
  /** Exclusive for a date-time, inclusive for a date. */
  readonly end: string;
  /** Work minutes, as the server computed them. */
  readonly duration: number;
  readonly predecessors?: readonly Link[];
  /** Board column id. */
  readonly column: string;
  /** Board order key. */
  readonly rank: string;
}

export const VARIANTS = ['off-calendar', 'link-violation', 'duration-mismatch', 'date-only-mix', 'summary-rollup'] as const;
export type Variant = (typeof VARIANTS)[number];

/** The project's zone. Its DST change on 2026-11-01 falls inside the first groups. */
export const ZONE = 'America/New_York';
/** Work calendar the fixture is planned on: Monday to Friday, these minute ranges of the day, minus `HOLIDAYS`. */
export const WORK_HOURS: readonly (readonly [number, number])[] = [[540, 720], [780, 1080]];
export const HOLIDAYS: readonly string[] = ['2026-11-26', '2026-12-25', '2027-01-01'];
export const COLUMNS: readonly string[] = ['a', 'b', 'c', 'd'];

const GROUPS = 50;
const CHILDREN = 19;
const DAY_MS = 86_400_000;
const FIRST_DAY = Date.UTC(2026, 9, 26) / DAY_MS;

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const dateText = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

const workdays: number[] = [];
for (let d = FIRST_DAY; workdays.length < 2 * GROUPS + CHILDREN + 4; d++) {
  const weekday = new Date(d * DAY_MS).getUTCDay();
  if (weekday !== 0 && weekday !== 6 && !HOLIDAYS.includes(dateText(d))) workdays.push(d);
}
const workday = (w: number) => workdays[w]!;

const offsets = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, timeZoneName: 'longOffset' });
/** Minutes the zone is ahead of UTC at `instant` ms. */
function offsetAt(instant: number): number {
  const name = offsets.formatToParts(instant).find((p) => p.type === 'timeZoneName')!.value;
  const m = /GMT([+-])(\d\d):(\d\d)/.exec(name);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** A wall time of the zone: day since 1970-01-01 and minute of the day, plus ms for a fraction. */
interface Wall {
  readonly day: number;
  readonly minute: number;
  readonly ms?: number;
}
const at = (w: number, minute: number): Wall => ({ day: workday(w), minute });
const wallMs = (t: Wall) => t.day * DAY_MS + t.minute * 60_000 + (t.ms ?? 0);

type Notation = 'colon' | 'plain' | 'Z' | 'tokyo';

/** `t` as an offset date-time naming the instant the zone's wall clock shows `t`. */
function timed(t: Wall, notation: Notation = 'colon'): string {
  const wall = wallMs(t);
  const instant = wall - offsetAt(wall - offsetAt(wall) * 60_000) * 60_000;
  const offset = notation === 'Z' ? 0 : notation === 'tokyo' ? 540 : Math.round((wall - instant) / 60_000);
  const local = new Date(instant + offset * 60_000).toISOString();
  const text = t.ms ? local.slice(0, 23) : local.slice(0, 19);
  if (notation === 'Z') return `${text}Z`;
  const sign = offset < 0 ? '-' : '+';
  const hm = [pad(Math.trunc(Math.abs(offset) / 60)), pad(Math.abs(offset) % 60)];
  return `${text}${sign}${hm.join(notation === 'plain' ? '' : ':')}`;
}

/** One record before formatting. A date-only time keeps `dateOnly`; its end is the inclusive day. */
interface Draft {
  kind: Kind;
  start: Wall;
  end: Wall;
  duration: number;
  predecessors?: Link[];
  dateOnly?: boolean;
  notation?: Notation;
}

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const rankKey = (n: number) => `b${BASE62[Math.floor(n / 62)]}${BASE62[n % 62]}`;
const idOf = (group: number, child?: number) => `r${pad(group * (CHILDREN + 1) + (child === undefined ? 0 : child + 1), 4)}`;

/** Group `g`'s children on the plan: an FS chain of one-day tasks ending in a milestone. */
function plannedChild(g: number, i: number): Draft {
  const w = 2 * g + i;
  const predecessors: Link[] = i > 0 ? [{ source: idOf(g, i - 1) }] : g >= 3 && g % 5 === 0 ? [{ source: idOf(g - 3, 2) }] : [];
  const draft: Draft = i === CHILDREN - 1 ? { kind: 'milestone', start: at(w - 1, 1080), end: at(w - 1, 1080), duration: 0 } : { kind: 'task', start: at(w, 540), end: at(w, 1080), duration: 480 };
  return predecessors.length ? { ...draft, predecessors } : draft;
}

/** The variant's change to one planned child. */
const children: Record<Variant, (d: Draft, g: number, i: number) => Draft> = {
  // A server that keeps the dates people typed: before or after hours, on a weekend, or across the night.
  // Local scheduling would snap each start to work time and derive the end from the work duration.
  'off-calendar': (d, g, i) => {
    if (d.kind !== 'task') return d;
    const w = 2 * g + i;
    if (i % 3 === 0) return { ...d, start: at(w, 420), end: at(w, 1200), duration: 780 };
    if (i % 3 === 1) {
      const saturday = workday(w) + ((6 - new Date(workday(w) * DAY_MS).getUTCDay() + 7) % 7);
      return { ...d, start: { day: saturday, minute: 600 }, end: { day: saturday, minute: 960 }, duration: 360 };
    }
    return { ...d, start: at(w - 1, 1140), end: at(w, 600), duration: 60 };
  },
  // A server that lets work overlap: each successor starts before its predecessor finishes, some with an unmet lag.
  // A forward pass would push every successor past its predecessor's end.
  'link-violation': (d, g, i) => {
    if (i === 0) return d;
    const w = 2 * g + i;
    const predecessors: Link[] = i % 4 === 1 ? [{ source: idOf(g, i - 1), lag: 480 }] : d.predecessors!;
    return d.kind === 'milestone' ? { ...d, start: at(w - 1, 840), end: at(w - 1, 840), predecessors } : { ...d, start: at(w - 1, 840), end: at(w, 840), predecessors };
  },
  // A server whose duration is an estimate or logged effort, not the work time between start and end.
  // Local scheduling would derive the end from the duration, or the duration from the dates.
  'duration-mismatch': (d, g, i) => (d.kind === 'task' ? { ...d, duration: 60 * (1 + ((g * CHILDREN + i) % 7)) } : d),
  // A server that sends due dates as calendar days and other times as instants in assorted offsets.
  // Local code would be tempted to normalize them: shift dates through the zone, read an inclusive end as exclusive,
  // or rewrite every value in one notation.
  'date-only-mix': (d, _g, i) => {
    if (d.kind === 'task' && i % 2 === 0) return { ...d, start: { day: d.start.day, minute: 0 }, end: { day: d.end.day, minute: 0 }, dateOnly: true };
    const notation = (['Z', 'tokyo', 'plain', 'colon'] as const)[(i >> 1) % 4]!;
    return notation === 'colon' ? { ...d, start: { ...d.start, ms: 250 }, end: { ...d.end, ms: 250 }, notation } : { ...d, notation };
  },
  'summary-rollup': (d) => d,
};

/** The wall span a record covers: a date-only end is inclusive. */
const spanOf = (d: Draft): [number, number] => [wallMs(d.start), wallMs(d.end) + (d.dateOnly ? DAY_MS : 0)];
const fromMs = (ms: number): Wall => {
  const day = Math.floor(ms / DAY_MS);
  const rest = ms - day * DAY_MS;
  const minute = Math.floor(rest / 60_000);
  const left = rest - minute * 60_000;
  return left ? { day, minute, ms: left } : { day, minute };
};

/** The variant's summary of a group. Except in `summary-rollup` it spans the children as written. */
function summary(variant: Variant, g: number, kids: readonly Draft[]): Draft {
  const spans = kids.map(spanOf);
  const rolled: Draft = { kind: 'summary', start: fromMs(Math.min(...spans.map((s) => s[0]))), end: fromMs(Math.max(...spans.map((s) => s[1]))), duration: 480 * (CHILDREN - 1) };
  if (variant === 'duration-mismatch') return { ...rolled, duration: kids.reduce((n, k) => n + k.duration, 0) };
  if (variant !== 'summary-rollup') return rolled;
  // A server that plans the group on its own dates (wider or narrower than the children) with its own duration.
  // Local code would roll the summary up from its children.
  return g % 2 === 0
    ? { kind: 'summary', start: at(2 * g, 540), end: at(2 * g + CHILDREN, 1080), duration: 60 * (100 + g) }
    : { kind: 'summary', start: at(2 * g + 1, 540), end: at(2 * g + CHILDREN - 4, 1080), duration: 60 * (100 + g) };
}

export function generate(variant: Variant): Item[] {
  const out: Item[] = [];
  const ranks = new Map<string, number>();
  const push = (id: string, d: Draft, parent?: string) => {
    const n = out.length;
    const column = COLUMNS[n % COLUMNS.length]!;
    const rank = ranks.get(column) ?? 0;
    ranks.set(column, rank + 1);
    const time = (t: Wall) => (d.dateOnly ? dateText(t.day) : timed(t, d.notation));
    out.push({
      id,
      name: `Item ${n}`,
      kind: d.kind,
      ...(parent !== undefined && { parent }),
      start: time(d.start),
      end: time(d.end),
      duration: d.duration,
      ...(d.predecessors && { predecessors: d.predecessors }),
      column,
      rank: rankKey(rank),
    });
  };
  for (let g = 0; g < GROUPS; g++) {
    const kids = Array.from({ length: CHILDREN }, (_, i) => children[variant](plannedChild(g, i), g, i));
    push(idOf(g), summary(variant, g, kids));
    kids.forEach((k, i) => push(idOf(g, i), k, idOf(g)));
  }
  return out;
}

export const fileOf = (variant: Variant) => new URL(`${variant}.json`, import.meta.url);

/** One record per line, so a change shows as a line in a diff. */
export const serialize = (items: readonly Item[]) => `[\n${items.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`;

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const v of VARIANTS) writeFileSync(fileOf(v), serialize(generate(v)));
}
