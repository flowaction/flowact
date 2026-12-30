import { toWall, type Instant } from '@flowact/recurrence';
import { instantIn, type WallTime } from '@flowact/time';

/** `zone`'s UTC offset at instant `at`, as `+hh:mm` or `-hh:mm`. */
export function offsetAt(at: Instant, zone: string): string {
  const minutes = Math.round((toWall(at, zone) - at) / 60_000);
  const abs = Math.abs(minutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/**
 * The instant `zone`'s wall time `wall` names, as a field write takes it (`instantIn`): the wall clock it shows and its
 * UTC offset as `+hh:mm` or `-hh:mm`. A wall time a DST gap skips shows past the gap; one that occurs twice is the first.
 */
export function resolve(wall: WallTime, zone: string): { readonly wall: WallTime; readonly offset: string } {
  const at = instantIn(wall, zone, undefined);
  return { wall: toWall(at, zone), offset: offsetAt(at, zone) };
}
