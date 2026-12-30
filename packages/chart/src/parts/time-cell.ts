import { dateSerial, type Cell } from '@flowact/export';

const DAY = 86_400_000;

/** A wall time as an Excel date cell at midnight, else a date-time cell; ISO text outside Excel's years. */
export function timeCell(t: number): Cell {
  const at = new Date(t);
  const day = { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
  const serial = dateSerial(day);
  const midnight = t % DAY === 0;
  if (serial === null) return at.toISOString().slice(0, midnight ? 10 : 19);
  return midnight ? day : { value: serial + (t - Math.floor(t / DAY) * DAY) / DAY, style: { format: 'datetime' } };
}
