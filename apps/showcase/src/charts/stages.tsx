import type { FieldChange } from '@flowact/data';
import type { Instant } from '@flowact/recurrence';
import { Chart } from '@flowact/react';

/** Ninety repairs that go through four stages over sixteen weeks. */
const DAY = 86_400_000;
const START = Date.UTC(2026, 5, 1);
const STAGES = ['Waiting', 'In repair', 'Checked', 'Returned'];
const changes: FieldChange[] = Array.from({ length: 90 }, (_, i) => {
  let at = START + i * 0.9 * DAY;
  return STAGES.map((stage, step) => {
    const change = { id: i, field: 'stage', at: at as Instant, before: STAGES[step - 1], after: stage };
    at += (3 + ((i * 13 + step * 5) % 11) + (step === 0 ? i / 9 : 0)) * DAY;
    return change;
  });
}).flat().filter((change) => change.at < START + 112 * DAY).sort((a, b) => a.at - b.at);

const data = { kind: 'changes', changes, field: 'stage', unit: 'week', order: [...STAGES].reverse(), shape: 'area' } as const;

export default function Stages() {
  return <Chart label="Repairs in each stage by week" data={data} zone="UTC" locale="en-US" />;
}
