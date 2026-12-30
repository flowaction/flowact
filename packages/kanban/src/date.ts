/** The text at a card's foot and its overdue mark, from `cardDate`, `cardEnd`, `overdue` and `now`. */
import { dateText, type TimeField, type TimeValue, type WallTime } from '@flowact/time';
import type { KanbanOptions } from './view.ts';

const DAY = 86_400_000;
const dayOf = (t: number): number => Math.floor(t / DAY) * DAY;

/** A card's date text, '' for none, and whether its last date has passed. */
export type CardDate = readonly [text: string, overdue: boolean];

type Options<R> = Pick<KanbanOptions<R>, 'cardEnd' | 'overdue' | 'now' | 'locale' | 'hourCycle' | 'calendarSystem'> & { readonly cardDate: TimeField<R> };

/**
 * Reads a card's dates in `zone`. Both dates show as one range text; a date-only end is the last day shown. The range
 * is in the date style when either date is date-only, so no midnight is made up for it. An end before the start is
 * dropped: the start shows alone. The last date shown is overdue when it is before `now`, a date-only one when its day
 * is before today. The two formatters are built once per board.
 */
export function cardDates<R>(o: Options<R>, zone: string): (record: R) => CardDate {
  const day = dateText(o, { dateStyle: 'medium' });
  const dayTime = dateText(o, { dateStyle: 'medium', timeStyle: 'short' });
  const { cardDate, cardEnd, overdue } = o;
  const now = o.now ?? wallClock(zone);
  const read = (field: TimeField<R> | undefined, record: R): TimeValue | undefined => field?.read(record, zone) ?? undefined;
  return (record) => {
    const from = read(cardDate, record);
    let to = read(cardEnd, record);
    if (from && to && to.wall < (to.dateOnly ? dayOf(from.wall) : from.wall)) to = undefined;
    const last = to ?? from;
    if (!last) return ['', false];
    const f = (from ?? last).dateOnly || last.dateOnly ? day : dayTime;
    const text = from && to && from.wall !== to.wall ? f.formatRange(from.wall, to.wall) : f.format(last.wall);
    const due = overdue === true || (typeof overdue === 'function' && overdue(record));
    return [text, due && last.wall < (last.dateOnly ? dayOf(now()) : now())];
  };
}

/** The runtime's current wall time in `zone`, read with one formatter. */
function wallClock(zone: string): () => WallTime {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  return () => {
    const p: Partial<Record<string, number>> = {};
    for (const part of f.formatToParts(Date.now())) p[part.type] = Number(part.value);
    return Date.UTC(p.year ?? 1970, (p.month ?? 1) - 1, p.day ?? 1, p.hour ?? 0, p.minute ?? 0) as WallTime;
  };
}
