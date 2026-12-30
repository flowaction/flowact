import { get, keysOf, set, type Path } from './field.ts';

/** How one raw length is written. Lengths are minutes, fractional where the raw has seconds. `parse` never throws. */
export interface DurationFormat<Raw> {
  parse(raw: Raw): number | null | undefined;
  format(minutes: number, prev: Raw | undefined): Raw;
}

/** A length in a record. `work` lengths are working minutes (task length); `elapsed` ones are clock time. */
export interface DurationField<R> {
  readonly basis: 'work' | 'elapsed';
  read(record: R): number | null | undefined;
  write(record: R, minutes: number | null): R;
}

const empty = (raw: unknown) => raw === null || raw === undefined || raw === '';

function scaled(perMinute: number): DurationFormat<number | string> {
  return {
    parse(raw) {
      if (empty(raw)) return null;
      const n = typeof raw === 'number' ? raw : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : NaN;
      return Number.isFinite(n) ? n / perMinute : undefined;
    },
    format(minutes, prev) {
      const n = Math.round(minutes * perMinute);
      return typeof prev === 'string' ? String(n) : n;
    },
  };
}

/** Seconds as a number or digit string; writes the type of `prev`. */
export const seconds = scaled(60);
/** Milliseconds as a number or digit string; writes the type of `prev`. */
export const milliseconds = scaled(60_000);

const UNIT = /(\d+(?:\.\d+)?)([wdhm])/g;

/**
 * Working-time units such as `1w 2d 4h 30m`, spaces optional, decimals allowed on read. A day is `hoursPerDay` hours and
 * a week `daysPerWeek` days. Writes whole units, largest first, `0m` for zero or a negative length.
 */
export function workUnits(o: { readonly hoursPerDay: number; readonly daysPerWeek: number }): DurationFormat<string> {
  const per = { w: o.daysPerWeek * o.hoursPerDay * 60, d: o.hoursPerDay * 60, h: 60, m: 1 } as const;
  return {
    parse(raw) {
      if (empty(raw)) return null;
      if (typeof raw !== 'string') return undefined;
      const text = raw.replace(/\s+/g, '');
      let total = 0;
      let seen = '';
      for (const [all, n, u] of text.matchAll(UNIT)) {
        total += Number(n) * per[u as keyof typeof per];
        seen += all;
      }
      return seen.length > 0 && seen === text ? total : undefined;
    },
    format(minutes) {
      let left = Math.max(0, Math.round(minutes));
      const parts: string[] = [];
      for (const u of ['w', 'd', 'h', 'm'] as const) {
        const n = Math.floor(left / per[u]);
        if (n > 0) parts.push(`${n}${u}`);
        left -= n * per[u];
      }
      return parts.length ? parts.join(' ') : '0m';
    },
  };
}

/** The length at `path`, read and written with `format`. A missing value reads `null`. */
export function keyDuration<R>(path: Path, format: DurationFormat<any>, basis: 'work' | 'elapsed'): DurationField<R> {
  const keys = keysOf(path);
  return {
    basis,
    read: (record) => {
      const raw = get(record, keys);
      return raw === undefined ? null : format.parse(raw);
    },
    write: (record, minutes) => {
      const prev = get(record, keys);
      if (minutes === null) return prev === undefined ? record : (set(record, keys, null) as R);
      return set(record, keys, format.format(minutes, prev ?? undefined)) as R;
    },
  };
}
