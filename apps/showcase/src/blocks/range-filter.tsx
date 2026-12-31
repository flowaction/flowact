/** From and to, by hand or with the slider, over the picture of how many there are at each price. */
import { Button, Field, NumberInput, Slider, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const STEP = 50, MAX = 1000;
const PRICES = Array.from({ length: 180 }, (_, i) => Math.round(80 + 860 * (((i * 61) % 180) / 180) ** 1.7));
const BINS = Array.from({ length: MAX / STEP }, (_, i) => PRICES.filter((price) => price >= i * STEP && price < (i + 1) * STEP).length);
const TALLEST = Math.max(...BINS);
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export default function RangeFilter() {
  const [range, setRange] = useState<readonly number[]>([100, 450]);
  const [from, to] = [range[0]!, range[1]!];
  const found = PRICES.filter((price) => price >= from && price <= to).length;
  return (
    <Stack gap={4} style={{ maxInlineSize: 420, marginInline: 'auto' }}>
      <Stack gap={1}>
        <div aria-hidden="true" style={{ display: 'flex', alignItems: 'end', gap: 2, blockSize: 90 }}>
          {BINS.map((count, i) => <span key={i} style={{ flex: 1, blockSize: `${(count / TALLEST) * 100}%`, minBlockSize: 2, borderRadius: '2px 2px 0 0', background: 'var(--fs-primary)', opacity: i * STEP >= from && (i + 1) * STEP <= to ? 1 : 0.25 }} />)}
        </div>
        <Slider aria-label="Price" thumbLabels={['From', 'To']} min={0} max={MAX} step={STEP} format={(value) => euros.format(value)} value={range} onChange={setRange} />
      </Stack>
      <Stack direction="row" gap={3} align="end">
        <Field label="From"><NumberInput min={0} max={to} step={STEP} suffix="EUR" value={from} onChange={(next) => setRange([Math.min(next ?? 0, to), to])} /></Field>
        <Field label="To"><NumberInput min={from} max={MAX} step={STEP} suffix="EUR" value={to} onChange={(next) => setRange([from, Math.max(next ?? MAX, from)])} /></Field>
      </Stack>
      <Stack direction="row" gap={3} align="center" justify="between"><Text role="status">{found} of {PRICES.length} rooms</Text><Button variant="ghost" size="sm" disabled={from === 0 && to === MAX} onPress={() => setRange([0, MAX])}>Any price</Button></Stack>
    </Stack>
  );
}
