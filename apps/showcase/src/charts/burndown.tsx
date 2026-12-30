import type { FieldChange } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import { Chart } from '@flowact/react';

/** Forty jobs of a six-week job list: when each one was written down, and when it was finished. */
const DAY = 86_400_000;
const START = Date.UTC(2026, 8, 7);
const changes: FieldChange[] = Array.from({ length: 40 }, (_, i) => [
  { id: i, field: 'state', at: (START + (i % 9) * DAY * 1.5) as Instant, before: undefined, after: 'open' },
  ...(i < 34 ? [{ id: i, field: 'state', at: (START + (4 + i * 1.08 + ((i * 7) % 5)) * DAY) as Instant, before: 'open', after: 'done' }] : []),
]).flat().sort((a, b) => a.at - b.at);

const data = { kind: 'changes', changes, field: 'state', unit: 'day', order: ['open', 'done'], shape: 'line' } as const;
const NAMES: Record<string, string> = { open: 'Still open', done: 'Done' };
const messages = { series: (key: string) => NAMES[key] ?? key };

export default function Burndown() {
  return <Chart label="Jobs left and jobs done by day" data={data} messages={messages} zone="UTC" locale="en-US" />;
}
