// Derivation benchmark: 10,000 cards, 8 columns, 5 lanes. Prints the median of 50 runs.
//   node packages/kanban/bench/derive.ts
import { createStore } from '@flowact/data';
import { deriveBoard, evenKeys } from '@flowact/kanban';

interface Card {
  readonly id: string;
  readonly status: string;
  readonly team: string;
  readonly order: string;
}

const keys = evenKeys(10_000);
const cards: Card[] = Array.from({ length: 10_000 }, (_, i) => ({ id: `t${i}`, status: `c${(i * 7) % 8}`, team: `l${(i * 3) % 5}`, order: keys[(i * 7919) % 10_000] as string }));
const store = createStore<Card>({ getId: (c) => c.id, records: cards });
const config = {
  column: 'status' as const,
  columns: Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, label: `c${i}` })),
  lane: 'team' as const,
  lanes: Array.from({ length: 5 }, (_, i) => ({ id: `l${i}`, label: `l${i}` })),
  rank: 'order' as const,
};
for (let i = 0; i < 10; i++) deriveBoard(store, config);
const times: number[] = [];
for (let i = 0; i < 50; i++) {
  const t0 = performance.now();
  deriveBoard(store, config);
  times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);
console.log(`deriveBoard 10k 8x5: median ${times[25]!.toFixed(2)} ms, p10 ${times[5]!.toFixed(2)}, p90 ${times[45]!.toFixed(2)} (50 runs)`);
