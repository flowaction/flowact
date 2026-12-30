import { Chart } from '@flowact/react';
import { isoDate, keyField } from '@flowact/time';

/** Runs of half a year, in kilometers. */
const rows = Array.from({ length: 182 }, (_, i) => ({ on: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), km: (i * 37) % 11 < 4 ? 0 : Math.round(3 + (i / 182) * 9 + ((i * 53) % 7)) })).filter((run) => run.km);
const data = { kind: 'records', records: rows, time: keyField<(typeof rows)[number]>('on', isoDate), shape: 'calendar', amount: (run: (typeof rows)[number]) => run.km } as const;
const messages = { cell: (date: string, km: string | null) => (km === null ? `${date}: rest` : `${date}: ${km} km`) };

export default function Year() {
  return <Chart label="Kilometers run on each day" data={data} messages={messages} zone="UTC" locale="en-US" weekStart={1} />;
}
