import { toWall, type Instant } from '@flowact/recurrence';
import { inRange, instantIn } from './iso.ts';
import type { TimeFormat } from './value.ts';

const readable = (n: number) => Number.isSafeInteger(n) && inRange(n);

/** Epoch milliseconds as a number or a digit string, from 0001-01-01T00:00Z to 9999-12-31T23:59:59.999Z. Writes the same type as `prev`; a number without one. Ignores `recordZone`. */
export const epochMs: TimeFormat<string | number> = {
  recordZone: true,
  parse(raw, zone) {
    if (raw === null || raw === undefined || raw === '') return null;
    const n = typeof raw === 'number' ? raw : /^-?\d+$/.test(raw) ? Number(raw) : NaN;
    return readable(n) ? { wall: toWall(n as Instant, zone), dateOnly: false } : undefined;
  },
  format(value, zone, prev) {
    const before = prev === undefined || prev === null ? NaN : Number(prev);
    const n = instantIn(value.wall, zone, readable(before) && !value.dateOnly ? (before as Instant) : undefined) as number;
    return typeof prev === 'string' ? String(n) : n;
  },
};
