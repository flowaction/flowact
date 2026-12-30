/**
 * Records of the analysis screen: four weeks of deliveries from four depots by five carriers, with the minutes each
 * came after its time and why. They are laid out by rule, so the page always opens on the same four weeks. The names
 * are made up and no company is meant.
 */
import { bar, heatmap, pie, plotHighlight, plotTooltip } from '@flowact/chart';
import { createStore } from '@flowact/data';
import type { ColumnDef, GridPivot } from '@flowact/grid';

export interface Delivery {
  readonly id: string;
  /** Days from the first Monday. */
  readonly day: number;
  /** Full hour of the promised time. */
  readonly hour: number;
  readonly depot: string;
  readonly carrier: string;
  readonly town: string;
  /** Minutes after the promised time; 0 when it came in time. */
  readonly late: number;
  readonly cause: string;
  readonly cost: number;
}

export const FIRST = Date.UTC(2027, 0, 4);
/** Weekdays only: four weeks of five. */
export const DAYS = Array.from({ length: 20 }, (_, i) => Math.floor(i / 5) * 7 + (i % 5));
/** Each day as often as it is busy: Mondays most, and more towards the end of the month. */
const BUSY = DAYS.flatMap((day, i) => Array.from({ length: [7, 4, 5, 4, 6][i % 5]! + Math.floor(i / 5) + (i % 3) }, () => day));
export const DEPOTS = ['North', 'East', 'South', 'West'];
export const CARRIERS = ['Swift Van', 'Blue Cargo', 'City Bike', 'Hill Freight', 'Own fleet'];
export const NONE = 'In time';
export const CAUSES = ['Traffic', 'Loading', 'Address', 'Weather', 'Breakdown'];
/** From this many minutes a delivery counts as late. */
export const LATE = 15;
const TOWNS = ['Alder', 'Brook', 'Cliff End', 'Dunmore', 'Easton', 'Fairholt', 'Glen Mill'];

/** A number from 0 to 1 that depends on `n` only. */
const pick = (n: number) => ((n * 7919 + 104_729) % 10_007) / 10_007;

function build(): Delivery[] {
  const days = Array.from({ length: 480 }, (_, n) => BUSY[Math.floor(pick(n * 31 + 9) * BUSY.length)]!).sort((a, b) => a - b);
  return days.map((day, n) => {
    const hour = 8 + Math.floor(pick(n * 3 + 1) * 9);
    const carrier = CARRIERS[Math.floor(pick(n * 5 + 2) * CARRIERS.length)]!;
    // The third week had snow, the first and last hours have traffic, and one carrier loads slowly.
    const snow = day >= 14 && day < 17;
    const rush = hour <= 9 || hour >= 16;
    const risk = 0.14 + (snow ? 0.45 : 0) + (rush ? 0.16 : 0) + (carrier === 'Hill Freight' ? 0.22 : 0);
    const late = pick(n * 11 + 3) < risk ? 15 + Math.round(pick(n * 13 + 4) * 15) * 5 : 0;
    const cause = late === 0 ? NONE : snow ? 'Weather' : carrier === 'Hill Freight' ? 'Loading' : rush ? 'Traffic' : CAUSES[1 + Math.floor(pick(n * 17 + 5) * 4)]!;
    return { id: `D-${2001 + n}`, day, hour, depot: DEPOTS[Math.floor(pick(n * 19 + 6) * DEPOTS.length)]!, carrier, town: TOWNS[Math.floor(pick(n * 23 + 7) * TOWNS.length)]!, late, cause, cost: 12 + Math.round(pick(n * 29 + 8) * 60) + (late ? 9 : 0) };
  });
}

export const store = createStore<Delivery>({ getId: (one) => one.id, historyLimit: 100, records: build() });
export const all = (): Delivery[] => store.ids().map((id) => store.get(id)!);
export const isLate = (one: Delivery): boolean => one.late >= LATE;

const dayText = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dayOf = (day: number) => dayText.format(FIRST + day * 86_400_000);
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOURS = Array.from({ length: 9 }, (_, i) => 8 + i);
const hourText = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** What a press in a chart narrows the records to. */
export type Pick = { readonly by: 'day'; readonly day: number } | { readonly by: 'cause'; readonly cause: string } | { readonly by: 'hour'; readonly weekday: number; readonly hour: number };
const matches = (one: Delivery, pick: Pick) => (pick.by === 'day' ? one.day === pick.day : pick.by === 'cause' ? one.cause === pick.cause : one.day % 7 === pick.weekday && one.hour === pick.hour);
export const pickText = (pick: Pick): string => (pick.by === 'day' ? dayOf(pick.day) : pick.by === 'cause' ? pick.cause : `${WEEKDAYS[pick.weekday]}, ${hourText(pick.hour)}`);
/** The cell of the heatmap at `index` in its data. */
export const pickHour = (index: number): Pick => ({ by: 'hour', weekday: Math.floor(index / HOURS.length), hour: HOURS[index % HOURS.length]! });

export interface DayRow { readonly day: string; readonly time: number; readonly late: number }
export interface CauseRow { readonly cause: string; readonly count: number }
export interface HourRow { readonly weekday: string; readonly hour: string; readonly share: number | null }
export const BY_DAY = [bar<DayRow>({ value: 'time', label: 'In time', stack: 'all' }), bar<DayRow>({ value: 'late', label: 'Late', stack: 'all' })];
export const BY_CAUSE = [pie<CauseRow>({ category: 'cause', value: 'count', innerRadius: '58%', padAngle: 1, label: 'Late deliveries' })];
export const BY_HOUR = [heatmap<HourRow>({ value: 'share' as never, label: 'Late, %' })];
export const HIGHLIGHT = plotHighlight({ fade: 'global' });
export const TOOLTIP = plotTooltip();
export const DAY_X = [{ field: 'day' as const }];
export const COUNT_Y = [{ size: 32 }];
export const HOUR_X = [{ field: 'hour' as const }];
export const HOUR_Y = [{ field: 'weekday' as const, scale: 'band' as const, reverse: true, size: 40 }];

export const COLUMNS: ColumnDef<Delivery>[] = [
  { id: 'id', header: 'Delivery', width: 104, value: (one) => one.id },
  { id: 'day', header: 'Day', width: 80, value: (one) => one.day, format: (day) => dayOf(Number(day)) },
  { id: 'hour', header: 'Promised', width: 108, value: (one) => one.hour, format: (hour) => hourText(Number(hour)) },
  { id: 'depot', header: 'Depot', width: 88, value: (one) => one.depot },
  { id: 'carrier', header: 'Carrier', width: 120, value: (one) => one.carrier },
  { id: 'town', header: 'Town', width: 92, value: (one) => one.town },
  { id: 'late', header: 'Late, min', type: 'number', width: 108, format: (late) => String(Math.round(Number(late))), align: 'end', value: (one) => one.late, aggregate: 'sum', set: (one, value) => ({ ...one, late: Number(value) || 0, cause: Number(value) ? (one.cause === NONE ? CAUSES[0]! : one.cause) : NONE }) },
  { id: 'cause', header: 'Cause', width: 110, value: (one) => one.cause, type: 'set', options: [NONE, ...CAUSES], set: (one, value) => ({ ...one, cause: String(value), late: value === NONE ? 0 : one.late || 15 }) },
  { id: 'cost', header: 'Cost', type: 'number', width: 80, align: 'end', value: (one) => one.cost, aggregate: 'sum', set: (one, value) => ({ ...one, cost: Number(value) || 0 }) },
];
export const PIVOT: GridPivot = { rows: ['carrier'], columns: ['depot'], values: [{ column: 'late', fn: 'avg' }] };
export const PIVOT_TEXT = { aggregate: () => '' };
export const PERIODS = [{ value: '4', label: 'Four weeks' }, { value: '2', label: 'Two weeks' }, { value: '1', label: 'Last week' }];
const item = (value: string) => ({ value, label: value });
export const DEPOT_ITEMS = DEPOTS.map(item);
export const CARRIER_ITEMS = CARRIERS.map(item);

export const lastDays = (weeks: number): number[] => DAYS.slice(-5 * weeks);
export const viewOf = (days: readonly number[], depot: string | null, carrier: string | null) => (one: Delivery): boolean => one.day >= days[0]! && (!depot || one.depot === depot) && (!carrier || one.carrier === carrier);
export function queryOf(inView: (one: Delivery) => boolean, pick: Pick | null, search: string) {
  const text = search.trim().toLowerCase();
  return { filter: (one: Delivery) => inView(one) && (!pick || matches(one, pick)) && `${one.id} ${one.town} ${one.cause}`.toLowerCase().includes(text) };
}

/** What the records in view say now: the numbers at the top and the data of the three charts. */
export function summary(inView: (one: Delivery) => boolean, days: readonly number[]) {
  const shown = all().filter(inView);
  const late = shown.filter(isLate);
  return {
    count: shown.length,
    inTime: shown.length ? Math.round((1 - late.length / shown.length) * 100) : 0,
    delay: late.length ? Math.round(late.reduce((sum, one) => sum + one.late, 0) / late.length) : 0,
    cost: shown.length ? (shown.reduce((sum, one) => sum + one.cost, 0) / shown.length).toFixed(1) : 0,
    byDay: days.map((day): DayRow => { const of = shown.filter((one) => one.day === day); const n = of.filter(isLate).length; return { day: dayOf(day), time: of.length - n, late: n }; }),
    byCause: CAUSES.map((cause): CauseRow => ({ cause, count: late.filter((one) => one.cause === cause).length })).filter((row) => row.count),
    byHour: WEEKDAYS.flatMap((weekday, w) => HOURS.map((hour): HourRow => { const of = shown.filter((one) => one.day % 7 === w && one.hour === hour); return { weekday, hour: hourText(hour), share: of.length ? Math.round((of.filter(isLate).length / of.length) * 100) : null }; })),
  };
}
