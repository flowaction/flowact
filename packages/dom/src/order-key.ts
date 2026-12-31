/**
 * Fractional order keys. A key is an integer part followed by a fraction, both in base-62 digits
 * `0-9A-Za-z`, so plain string comparison (`<`, code-unit order) is key order.
 *
 * The integer part is a head letter and a fixed number of digits the head names: `a` to `z` carry
 * 1 to 26 digits, `Z` down to `A` carry 1 to 26 digits below zero. Longer integers sort further
 * out, so appending or prepending steps the integer and the key grows by one character per 62^n
 * inserts. Between two keys of the same integer the fraction takes the digit-wise midpoint. The
 * fraction never ends in `0`, which keeps every key's successor and predecessor reachable.
 */

import type { RecordField } from '@flowact/data';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ZERO = '0';
const MAX = 'z';

const digit = (c: string): number => {
  const v = c.length === 1 ? DIGITS.indexOf(c) : -1;
  if (v < 0) throw new TypeError(`not a base-62 digit: ${c}`);
  return v;
};

/** Integer-part width for a head letter, or 0 when it is not a head. */
function width(head: string): number {
  if (head >= 'a' && head <= 'z') return head.charCodeAt(0) - 96;
  if (head >= 'A' && head <= 'Z') return 91 - head.charCodeAt(0);
  return 0;
}

function split(key: string): { int: string; frac: string } {
  const w = width(key[0] ?? '');
  if (w === 0 || key.length < 1 + w) throw new TypeError(`invalid order key: ${JSON.stringify(key)}`);
  for (let i = 1; i < key.length; i++) digit(key[i] as string);
  const frac = key.slice(1 + w);
  if (frac.endsWith(ZERO)) throw new TypeError(`invalid order key: ${JSON.stringify(key)}`);
  return { int: key.slice(0, 1 + w), frac };
}

/** True when `key` is a well-formed order key. */
export function isOrderKey(key: unknown): key is string {
  if (typeof key !== 'string') return false;
  try {
    split(key);
    return true;
  } catch {
    return false;
  }
}

/** The next integer part, or null past `z` followed by 26 `z` digits. */
function increment(int: string): string | null {
  const head = int[0] as string;
  const digits = int.slice(1).split('');
  for (let i = digits.length - 1; i >= 0; i--) {
    if (digits[i] !== MAX) {
      digits[i] = DIGITS[digit(digits[i] as string) + 1] as string;
      return head + digits.join('');
    }
    digits[i] = ZERO;
  }
  if (head === 'z') return null;
  if (head === 'Z') return 'a0';
  const next = String.fromCharCode(head.charCodeAt(0) + 1);
  return next + ZERO.repeat(width(next));
}

/** The previous integer part, or null below `A` followed by 26 `0` digits. */
function decrement(int: string): string | null {
  const head = int[0] as string;
  const digits = int.slice(1).split('');
  for (let i = digits.length - 1; i >= 0; i--) {
    if (digits[i] !== ZERO) {
      digits[i] = DIGITS[digit(digits[i] as string) - 1] as string;
      return head + digits.join('');
    }
    digits[i] = MAX;
  }
  if (head === 'A') return null;
  if (head === 'a') return 'Zz';
  const prev = String.fromCharCode(head.charCodeAt(0) - 1);
  return prev + MAX.repeat(width(prev));
}

/** A fraction strictly between `a` and `b` (null is 1). Both lack trailing zeros and `a < b`. */
function midpoint(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while (n < b.length && (a[n] ?? ZERO) === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? digit(a[0] as string) : 0;
  const db = b !== null ? digit(b[0] as string) : DIGITS.length;
  if (db - da > 1) return DIGITS[Math.floor((da + db) / 2)] as string;
  if (b !== null && b.length > 1) return b[0] as string;
  return (DIGITS[da] as string) + midpoint(a.slice(1), null);
}

/**
 * A key that sorts strictly between `a` and `b`. Null `a` means before everything, null `b`
 * after everything. Throws a TypeError on a malformed key and a RangeError unless `a < b`.
 */
export function keyBetween(a: string | null, b: string | null): string {
  const x = a === null ? null : split(a);
  const y = b === null ? null : split(b);
  if (a !== null && b !== null && a >= b) throw new RangeError(`${a} is not before ${b}`);
  if (x === null && y === null) return 'a0';
  if (x === null) {
    const y_ = y as { int: string; frac: string };
    if (y_.frac) return y_.int;
    const prev = decrement(y_.int);
    if (prev === null) throw new RangeError(`no key before ${b}`);
    return prev;
  }
  if (y === null || x.int !== y.int) {
    const next = increment(x.int);
    if (next !== null && (b === null || next < b)) return next;
    return x.int + midpoint(x.frac, null);
  }
  return x.int + midpoint(x.frac, y.frac);
}

/** `n` ascending keys strictly between `a` and `b`, split by halves so lengths grow with log n. */
export function keysBetween(a: string | null, b: string | null, n: number): string[] {
  if (n <= 0) return [];
  const half = n >> 1;
  const mid = keyBetween(a, b);
  return [...keysBetween(a, mid, half), mid, ...keysBetween(mid, b, n - half - 1)];
}

/** `n` evenly spaced short keys: consecutive integers from `a0`. */
export function evenKeys(n: number): string[] {
  const keys: string[] = [];
  let k = 'a0';
  for (let i = 0; i < n; i++) {
    keys.push(k);
    k = increment(k) as string;
  }
  return keys;
}

/**
 * How a view orders rank values and makes new ones. The default is order keys (see `keyBetween`); a service whose
 * rank has another notation, such as a decimal string, supplies its own so moves write that notation back.
 */
export interface RankOrder {
  /** Whether a move can place new ranks next to this one. A move next to a record whose rank fails re-keys the list. */
  valid(rank: string): boolean;
  /** Sort order over any two rank strings: negative, zero (a tie, kept in source order), or positive. */
  compare(a: string, b: string): number;
  /** `n` ascending valid ranks strictly between two valid ranks; null `a` is before everything, null `b` after. */
  between(a: string | null, b: string | null, n: number): string[];
  /** `n` ascending valid ranks, short and evenly spaced, for re-keying a list. */
  even(n: number): string[];
}

/** A rank accessor that may carry its own `RankOrder`. */
export interface RankField<R> extends RecordField<R, string> {
  readonly order?: RankOrder;
}

export const ORDER_KEYS: RankOrder = { valid: isOrderKey, compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0), between: keysBetween, even: evenKeys };

/** Repeated inserts at one spot lengthen keys by about one digit per 5 inserts; past this the move re-keys its list. */
const MAX_KEY_LENGTH = 64;

/**
 * `n` ranks between two neighbors, `undefined` where there is none and null for one with no rank. Null when they do
 * not fit there: a neighbor's rank is missing, malformed or out of order, or a new one would pass 64 characters. The
 * caller then gives its whole list `even` ranks.
 */
export function ranksBetween(order: RankOrder, left: string | null | undefined, right: string | null | undefined, n: number): string[] | null {
  const usable = (r: string | null | undefined): boolean => r === undefined || (r !== null && order.valid(r));
  if (!usable(left) || !usable(right) || (left && right && order.compare(left, right) >= 0)) return null;
  const keys = order.between(left ?? null, right ?? null, n);
  return keys.every((k) => k.length <= MAX_KEY_LENGTH) ? keys : null;
}
