import type { TimeField, TimeFormat } from './value.ts';
import { zoneName } from './zone.ts';

export type Path = PropertyKey | readonly PropertyKey[];

export const keysOf = (path: Path): readonly PropertyKey[] => (Array.isArray(path) ? path : [path as PropertyKey]);

export function get(value: unknown, keys: readonly PropertyKey[]): unknown {
  let v = value;
  for (const k of keys) {
    if (v === null || v === undefined) return undefined;
    v = (v as Record<PropertyKey, unknown>)[k];
  }
  return v;
}

/** A copy of `value` with `keys` set to `raw`, copying only the objects and arrays along the path. */
export function set(value: unknown, keys: readonly PropertyKey[], raw: unknown): unknown {
  const [k, ...rest] = keys as [PropertyKey, ...PropertyKey[]];
  const here = (value ?? {}) as Record<PropertyKey, unknown>;
  const next = rest.length === 0 ? raw : set(here[k], rest, raw);
  if (Array.isArray(here)) {
    const copy = here.slice();
    copy[k as number] = next;
    return copy;
  }
  return { ...here, [k]: next };
}

export interface KeyFieldOptions {
  /**
   * Where the record keeps the IANA zone of the value's wall clock (its original zone). The format reads and writes
   * the value in that zone; the zone itself is never written. A missing, null or empty zone is none.
   */
  readonly zone?: Path;
}

/**
 * The time at `path` (a key, or keys and array indexes from the record), read and written with `format`. A missing or
 * empty value reads `null`. Writing `null` sets `null`, except where the key is missing, which returns `record` as is.
 * With a `zone` option the format must handle `recordZone` (`format.recordZone`), or this throws TypeError.
 */
export function keyField<R>(path: Path, format: TimeFormat<any>, options?: KeyFieldOptions): TimeField<R> {
  const keys = keysOf(path);
  if (options?.zone !== undefined && format.recordZone !== true) throw new TypeError('keyField: a zone option needs a format that handles recordZone');
  const zoneKeys = options?.zone === undefined ? undefined : keysOf(options.zone);
  /** The record's zone as written, or undefined for none. */
  const rawZone = (record: R): string | undefined => {
    const z = zoneKeys && get(record, zoneKeys);
    return z === undefined || z === null || z === '' ? undefined : String(z);
  };
  /** What the format gets: the canonical name, or the name as written when the runtime does not take it. */
  const recordZone = (record: R): string | undefined => {
    const z = rawZone(record);
    return z === undefined ? undefined : (zoneName(z) ?? z);
  };
  return {
    ...(format.dateOnly ? { dateOnly: true } : {}),
    read: (record, zone) => {
      const raw = get(record, keys);
      return raw === undefined ? null : format.parse(raw, zone, recordZone(record));
    },
    write: (record, value, zone) => {
      const prev = get(record, keys);
      if (value === null) return prev === undefined ? record : (set(record, keys, null) as R);
      return set(record, keys, format.format(value, zone, prev ?? undefined, recordZone(record))) as R;
    },
    // A date-only value has no original zone, so a date-only format's field reports none.
    ...(zoneKeys && !format.dateOnly && {
      zone: (record: R) => {
        const z = rawZone(record);
        return z === undefined ? undefined : zoneName(z);
      },
    }),
    ...(format.floating && { floating: (record: R) => rawZone(record) === undefined }),
  };
}

/**
 * Whether `field` holds a floating time for `record`: as the field says (`TimeField.floating`), else when its value
 * reads as the same timed wall clock in UTC and in a zone 14 hours away all year. Such a field gives no sign for an
 * empty value.
 */
export function isFloating<R>(field: TimeField<R>, record: R): boolean {
  if (field.floating) return field.floating(record);
  const a = field.read(record, 'UTC');
  return !!a && !a.dateOnly && a.wall === field.read(record, 'Etc/GMT-14')?.wall;
}
