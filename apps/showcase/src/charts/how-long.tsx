import { Chart } from '@flowact/react';
import { epochMs, keyField } from '@flowact/time';

/** Two hundred parcels: when each one left, and when it arrived. */
const HOUR = 3_600_000;
const rows = Array.from({ length: 200 }, (_, i) => {
  const sent = Date.UTC(2026, 4, 1 + (i % 28), 8 + (i % 9));
  const spread = (((i * 7919) % 997) / 997 + ((i * 104729) % 991) / 991 + ((i * 1299709) % 983) / 983) / 3;
  return { sent, arrived: sent + Math.round((10 + spread * 74 + (i % 17 === 0 ? 40 : 0)) * HOUR) };
});
type Parcel = (typeof rows)[number];
const data = { kind: 'durations', records: rows, start: keyField<Parcel>('sent', epochMs), end: keyField<Parcel>('arrived', epochMs), bin: 8 * 60 } as const;

export default function HowLong() {
  return <Chart label="Hours from door to door, 200 parcels" data={data} zone="UTC" locale="en-US" />;
}
