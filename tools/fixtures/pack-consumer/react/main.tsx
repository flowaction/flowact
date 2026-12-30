// Consumer app for tools/check-pack.mjs: uses the published packages the way an app would.
import { createStore, deriveRows } from '@flowact/data';
import { VirtualList } from '@flowact/react';
import { createRoot } from 'react-dom/client';

interface Item {
  readonly id: number;
  readonly name: string;
  readonly team: string;
}

const store = createStore<Item>({
  getId: (r) => r.id,
  records: Array.from({ length: 1000 }, (_, id) => ({ id, name: `item ${id}`, team: `team ${id % 3}` })),
});
const { rows } = deriveRows(store, { groupBy: [{ value: (r) => r.team }] });
const label = (i: number): string => {
  const row = rows[i];
  if (!row) return '';
  return row.kind === 'group' ? `${String(row.value)} (${row.count})` : (store.get(row.id)?.name ?? '');
};

const host = document.getElementById('root') as HTMLElement;
host.style.height = '600px';
createRoot(host).render(<VirtualList count={rows.length} rowHeight={32} item={label} renderRow={(text, i) => <span data-index={i}>{text}</span>} />);
