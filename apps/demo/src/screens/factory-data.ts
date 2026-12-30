/**
 * Records of the factory screen: a week of orders, each made in four or five steps on ten machines of five kinds. An
 * order and its steps are records of one store, a step under its order. The steps are laid out by rule, so the page
 * always opens on the same week: two machines are booked twice, and three orders have no times yet. The names are made
 * up and no company is meant.
 */
import { createStore, type Id, type Relation } from '@flowact/data';
import { layered, listEdges, orthogonal, type GraphOptions } from '@flowact/graph';
import type { ColumnDef } from '@flowact/grid';
import type { WallTime } from '@flowact/recurrence';
import { assignmentField, minuteFromCivil, WorkCalendar, type Assignment, type Minute } from '@flowact/scheduling';
import { keyField, minutes } from '@flowact/time';
import { assignmentLanes } from '@flowact/timeline';

export interface Order {
  readonly id: string;
  readonly name: string;
  readonly pieces: number;
  /** The customer was told it leaves by then. */
  readonly due: Minute;
}
export interface Step {
  readonly id: string;
  readonly order: string;
  readonly kind: Kind;
  /** Minutes on a machine. */
  readonly minutes: number;
  readonly start?: Minute;
  readonly end?: Minute;
  readonly who?: readonly Assignment[];
}
export type Job = Order | Step;
export const isStep = (job: Job): job is Step => 'order' in job;

export const KINDS = { cut: 'Cutting', bend: 'Bending', weld: 'Welding', paint: 'Painting', build: 'Assembly' } as const;
export type Kind = keyof typeof KINDS;
export interface Machine {
  readonly id: string;
  readonly name: string;
  readonly kind: Kind;
  /** Where parts come from. */
  readonly from: readonly Relation[];
}
const FLOW = Object.keys(KINDS) as Kind[];
const NAMES: Readonly<Record<Kind, readonly string[]>> = { cut: ['Saw 1', 'Laser 2'], bend: ['Press 1', 'Press 2'], weld: ['Weld cell 1', 'Weld cell 2', 'Weld robot'], paint: ['Paint line'], build: ['Bench A', 'Bench B'] };
const idOf = (name: string) => name.toLowerCase().replaceAll(' ', '-');
export const MACHINES: readonly Machine[] = FLOW.flatMap((kind, k) => NAMES[kind].map((name) => ({ id: idOf(name), name, kind, from: k ? NAMES[FLOW[k - 1]!].map((name) => ({ source: idOf(name) })) : [] })));
export const machineOf = (step: Step): Machine | undefined => MACHINES.find((m) => m.id === step.who?.[0]?.resource);

/** Two shifts, Monday to Friday. */
const OPEN = 6;
const CLOSE = 22;
export const calendar = new WorkCalendar({ week: [[], ...Array.from({ length: 5 }, () => [[OPEN * 60, CLOSE * 60]] as const), []] });
const MONDAY = minuteFromCivil({ year: 2027, month: 2, day: 1, hour: 0 });
export const DAY = 1440;
export const at = (day: number, hour: number): Minute => (MONDAY + day * DAY + hour * 60) as Minute;
export const WEEK = [at(0, 0), at(5, 0)] as const;
/** Wednesday morning, fixed. */
export const NOW = at(2, 10);

const GOODS = ['Cable tray', 'Pump frame', 'Door panel', 'Fan housing', 'Shelf bracket', 'Tool cabinet', 'Machine guard', 'Wall mount'];
const HOURS: Readonly<Record<Kind, readonly number[]>> = { cut: [2, 3, 1.5], bend: [2.5, 3, 2], weld: [5, 4, 6], paint: [2, 1.5, 2.5], build: [4, 3, 3.5] };

/** The first time from `from` on at which `minutes` fit into one day. */
function fit(from: number, minutes: number): number {
  const day = Math.floor((from - MONDAY) / DAY);
  const start = Math.max(from, at(day, OPEN));
  return start + minutes <= at(day, CLOSE) ? start : at(day + 1, OPEN);
}

function build(): Job[] {
  const jobs: Job[] = [];
  const free = new Map(MACHINES.map((m) => [m.id, at(0, OPEN) as number]));
  for (let n = 0; n < 21; n++) {
    const id = `${1041 + n}`;
    const waiting = n >= 18;
    // Five orders a day, three hours apart.
    let ready: number = at(Math.floor(n / 5), OPEN + (n % 5) * 3);
    const steps: Step[] = [];
    FLOW.forEach((kind, k) => {
      // Every third order comes in bent already.
      if (kind === 'bend' && n % 3 === 2) return;
      const minutes = HOURS[kind][(n + k) % 3]! * 60;
      const step: Step = { id: `${id}-${k + 1}`, order: id, kind, minutes };
      if (waiting) return void steps.push(step);
      const machine = MACHINES.filter((m) => m.kind === kind).sort((a, b) => free.get(a.id)! - free.get(b.id)!)[0]!;
      const start = fit(Math.max(ready, free.get(machine.id)!), minutes);
      const end = start + minutes;
      free.set(machine.id, end);
      ready = end + 30;
      steps.push({ ...step, start: start as Minute, end: end as Minute, who: [{ resource: machine.id }] });
    });
    const day = Math.floor((ready - MONDAY) / DAY);
    jobs.push({ id, name: GOODS[(n * 3) % GOODS.length]!, pieces: 20 + ((n * 35) % 160), due: waiting ? at(4, CLOSE) : at(n % 6 === 4 ? day : Math.min(4, day + 1), n % 6 === 4 ? OPEN : CLOSE) }, ...steps);
  }
  // Two steps planned onto a machine that was taken, while another of its kind is free.
  const clash = (kind: Kind, onto: string, day: number) => {
    const steps = jobs.filter((job): job is Step => isStep(job) && job.kind === kind && job.start !== undefined && job.start >= at(day, 0));
    const moved = steps.find((a) => a.who![0]!.resource !== onto && steps.some((b) => b.who![0]!.resource === onto && b.start! < a.end! && a.start! < b.end!));
    if (moved) jobs[jobs.indexOf(moved)] = { ...moved, who: [{ resource: onto }] };
  };
  clash('weld', 'weld-cell-2', 2);
  clash('build', 'bench-a', 3);
  return jobs;
}

export const store = createStore<Job>({ getId: (job) => job.id, historyLimit: 100, records: build() });
export const all = (): Job[] => store.ids().map((id) => store.get(id)!);

const overlaps = (a: Step, start: number, end: number) => a.start !== undefined && a.start < end && start < a.end!;
export interface Clash { readonly step: Step; readonly other: Step; readonly machine: Machine; readonly free: Machine | undefined }
/** Steps that share a machine with one that began before, with a machine of the same kind that is free then. */
export function clashes(jobs: readonly Job[]): Clash[] {
  const steps = jobs.filter((job): job is Step => isStep(job) && job.start !== undefined).sort((a, b) => a.start! - b.start!);
  return steps.flatMap((step, i) => {
    const machine = machineOf(step);
    const other = steps.slice(0, i).find((s) => machineOf(s) === machine && overlaps(s, step.start!, step.end!));
    if (!machine || !other) return [];
    const free = MACHINES.find((m) => m.kind === step.kind && m !== machine && !steps.some((s) => machineOf(s) === m && overlaps(s, step.start!, step.end!)));
    return [{ step, other, machine, free }];
  });
}

export interface Span { readonly start: Minute; readonly end: Minute }
export const stepsOf = (jobs: readonly Job[], order: string): Step[] => jobs.filter((job): job is Step => isStep(job) && job.order === order);
/** From the first step's start to the last one's end, or undefined while a step has no time. */
export function spanOf(steps: readonly Step[]): Span | undefined {
  if (steps.some((step) => step.start === undefined)) return undefined;
  return { start: Math.min(...steps.map((step) => step.start!)) as Minute, end: Math.max(...steps.map((step) => step.end!)) as Minute };
}
/** Steps that begin before the one ahead of them has ended. */
export const tooEarly = (jobs: readonly Job[]): Step[] =>
  jobs.filter((job): job is Order => !isStep(job)).flatMap((order) => stepsOf(jobs, order.id).filter((step, i, steps) => i > 0 && step.start !== undefined && steps[i - 1]!.end !== undefined && step.start < steps[i - 1]!.end!));

export const wall = (t: number): WallTime => (t * 60_000) as WallTime;
const dayText = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const timeText = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
export const dayName = (t: number): string => dayText.format(t * 60_000);
export const time = (t: number): string => timeText.format(t * 60_000);
export const hours = (m: number): string => `${Math.round(m / 6) / 10} h`;
const orderOf = (step: Step) => store.get(step.order) as Order;
export const label = (step: Step): string => `${step.order} ${orderOf(step).name}`;
export const title = (job: Job): string => (isStep(job) ? `${label(job)}, ${KINDS[job.kind].toLowerCase()}${job.start === undefined ? `, ${hours(job.minutes)}` : ''}` : job.name);

export const FIELDS = { start: keyField<Job>('start' as never, minutes), end: keyField<Job>('end' as never, minutes) };
const machines = assignmentField<Job>('who' as never);
const move = assignmentLanes(machines);
/** A step goes to a machine of its own kind only. */
export const LANES = {
  records: { ids: () => MACHINES.map((m) => m.id), get: (id: Id) => MACHINES.find((m) => m.id === id) },
  name: (m: Machine) => m.name,
  field: { read: move.read, move: (job: Job, from: Id | null, to: Id | null) => (to === null || (isStep(job) && MACHINES.find((m) => m.id === to)?.kind === job.kind) ? move.move!(job, from, to) : undefined) },
  capacity: () => 1,
};
export const LOAD = { assignments: machines };
export const TEXT = { undated: 'Not planned yet', lane: 'Machine', none: 'No machine' };
export const takes = (job: Job): number => (isStep(job) ? job.minutes : 0);
const COLORS = { cut: 'gray', bend: 'teal', weld: 'orange', paint: 'purple', build: 'blue' };
export const color = (job: Job): string | undefined => (isStep(job) ? COLORS[job.kind] : undefined);
export const now = (): WallTime => wall(NOW);
export const today = Math.floor(NOW / DAY) * DAY;
export const PRESETS = [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }];

export const plant = createStore<Machine>({ getId: (m) => m.id, records: MACHINES });
export const PLANT = { id: (m: Machine) => m.id, edges: { ...listEdges(plant, (m) => m.id, 'from'), writable: false } };
export const SIZE = { width: 100, height: 40 };
export const layout: NonNullable<GraphOptions<Machine>['layout']> = (graph) => orthogonal(graph, layered(graph, { direction: 'right', layerGap: 32 }));
export const machineText = (id: Id) => ({ name: MACHINES.find((m) => m.id === id)!.name });
/** Working minutes of the week on one machine. */
export const WEEK_WORK = calendar.workBetween(...WEEK);

export const give = (step: Step, machine: Id) => store.transact((draft) => draft.update(step.id, (old) => ({ ...old, who: [{ resource: machine }] })));
export const setMinutes = (step: Step, m: number) => store.transact((draft) => draft.update(step.id, (old) => ({ ...old, minutes: m, ...(step.start !== undefined && { end: (step.start + m) as Minute }) })));

/** What the records say now: every order with its steps, the late ones, the warnings, and the minutes on each machine. */
export function summary() {
  const jobs = all();
  const orders = new Map(jobs.filter((job): job is Order => !isStep(job)).map((order) => [order.id, { order, steps: stepsOf(jobs, order.id), span: spanOf(stepsOf(jobs, order.id)) }]));
  const load = new Map<Id, number>(MACHINES.map((m) => [m.id, 0]));
  for (const job of jobs) if (isStep(job) && job.start !== undefined && machineOf(job)) load.set(machineOf(job)!.id, load.get(machineOf(job)!.id)! + job.end! - job.start);
  const booked = [...load.values()].reduce((a, b) => a + b, 0);
  return {
    orders,
    load,
    used: Math.round((booked / WEEK_WORK / MACHINES.length) * 100),
    late: new Set([...orders.values()].filter(({ order, span }) => span && span.end > order.due).map(({ order }) => order.id)),
    clash: clashes(jobs),
    early: tooEarly(jobs),
  };
}
type Summary = ReturnType<typeof summary>;
export const queryOf = (late: Summary['late'], lateOnly: boolean) => ({ parent: (job: Job) => (isStep(job) ? job.order : null), ...(lateOnly && { filter: (job: Job) => late.has(isStep(job) ? job.order : job.id) }) });
/** The screen draws the cells of `name`, a button that opens a step, and of `state`, a badge. */
export function columnsOf({ orders, late }: Pick<Summary, 'orders' | 'late'>): ColumnDef<Job>[] {
  const span = (job: Job) => (isStep(job) ? (job.start === undefined ? undefined : { start: job.start, end: job.end! }) : orders.get(job.id)?.span);
  const at = (t: unknown) => (t === null ? '' : time(Number(t)));
  return [
    { id: 'name', header: 'Order', width: 180, value: (job) => (isStep(job) ? KINDS[job.kind] : `${job.id} ${job.name}`) },
    { id: 'state', header: 'State', width: 96, value: (job) => (isStep(job) ? '' : late.has(job.id) ? 'Late' : span(job) ? 'On time' : 'Not planned') },
    { id: 'machine', header: 'Machine', width: 104, value: (job) => (isStep(job) ? (machineOf(job)?.name ?? '') : '') },
    { id: 'start', header: 'Starts', width: 92, value: (job) => span(job)?.start ?? null, format: at },
    { id: 'end', header: 'Ends', width: 92, value: (job) => span(job)?.end ?? null, format: at },
    { id: 'due', header: 'Promised', width: 108, value: (job) => (isStep(job) ? null : job.due), format: at },
  ];
}
