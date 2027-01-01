import { toWall, type Instant } from '@flowact/recurrence';
import { MERGED, RENAMED } from './tz-aliases.ts';

const names = new Map<string, string | null>();
let primary: ReadonlySet<string> | undefined;
let links: ReadonlyMap<string, string> | undefined;
let renamedTo: Map<string, string[]> | undefined;

/**
 * The runtime's primary name for the location `name` names. ECMA-402 lets `resolvedOptions()` keep an alias as given,
 * and WebKit does (`US/Eastern` stays `US/Eastern`), so a name outside `Intl.supportedValuesOf('timeZone')` follows the
 * tzdb links to a primary name: to the name it links to, or to another name of that location (`Asia/Yangon` gives
 * `Asia/Rangoon` where only that is primary). Chrome and Firefox give primary names already, but for Chrome's `UTC`,
 * which no link leads to a Chrome primary name, so it stays.
 */
function primaryName(name: string): string {
  const runtime = (primary ??= new Set(Intl.supportedValuesOf('timeZone')));
  if (runtime.has(name)) return name;
  if (!links || !renamedTo) {
    const pairs = (block: string) => block.split('\n').map((line) => line.split(' ') as [string, string]);
    links = new Map([...pairs(RENAMED), ...pairs(MERGED)]);
    renamedTo = new Map();
    for (const [alias, target] of pairs(RENAMED)) renamedTo.set(target, [...(renamedTo.get(target) ?? []), alias]);
  }
  for (let n: string | undefined = name; n !== undefined; n = links.get(n)) {
    if (runtime.has(n)) return n;
    const other = renamedTo.get(n)?.find((alias) => runtime.has(alias));
    if (other !== undefined) return other;
  }
  return name;
}

/**
 * The canonical IANA name the runtime gives `name` (`america/new_york` and `US/Eastern` give `America/New_York`), or
 * undefined for a name it does not take. Which names it takes and which of a location's names it gives follow the
 * runtime's `Intl` (Chrome gives `Asia/Calcutta`, Firefox `Asia/Kolkata`); WebKit, which keeps aliases, gives its
 * primary name for the location too, so two names of one location give one name.
 */
export function zoneName(name: string): string | undefined {
  primaryOf = primaryName;
  const n = givenName(name);
  return n === undefined ? undefined : primaryName(n);
}

/** What the runtime calls `name`, an alias as it is in WebKit, or undefined for a name it does not take. */
export function givenName(name: string): string | undefined {
  let n = names.get(name);
  if (n === undefined) {
    try {
      n = new Intl.DateTimeFormat('en-US', { timeZone: name }).resolvedOptions().timeZone;
    } catch {
      n = null;
    }
    names.set(name, n);
  }
  return n ?? undefined;
}

/** `primaryName` once something asked for a name: only `zoneName` puts the table of links in a bundle. */
let primaryOf: ((name: string) => string) | undefined;

/**
 * Whether the runtime takes both names and they are of two locations. Without the table of links, which `keyField` and
 * `zoneName` bring, an alias WebKit keeps counts as a location its clock agrees with, twice a year since 1970.
 */
export function zonesDiffer(a: string, b: string): boolean {
  const [x, y] = [givenName(a), givenName(b)];
  if (x === undefined || y === undefined || x === y) return false;
  if (primaryOf) return primaryOf(x) !== primaryOf(y);
  const runtime = (primary ??= new Set(Intl.supportedValuesOf('timeZone')));
  if ([x, y].every((n) => n === 'UTC' || runtime.has(n))) return true;
  for (let m = 0; m < 136; m++) {
    const at = Date.UTC(1970, m * 6) as Instant;
    if (toWall(at, x) !== toWall(at, y)) return true;
  }
  return false;
}

/**
 * Thrown by a write to a wall clock notation (no offset) when the instant written is the second of a wall time that
 * occurs twice in `zone` (DST fall back): the wall clock would read back as the first, an hour earlier.
 */
export class AmbiguousTimeError extends RangeError {
  /** The zone whose wall clock repeats: a canonical IANA name, or the zone name the raw value carries. */
  readonly zone: string;
  constructor(zone: string) {
    super(`The time written occurs twice in ${zone}, and a wall clock with no offset names the first`);
    this.name = 'AmbiguousTimeError';
    this.zone = zone;
  }
}

/** The name of `recordZone`, canonical once `zoneName` was asked for one; throws RangeError when the runtime does not take it. */
export function zoneOrThrow(recordZone: string): string {
  const n = givenName(recordZone);
  if (n === undefined) throw new RangeError(`Unknown time zone: ${recordZone}`);
  return primaryOf?.(n) ?? n;
}
