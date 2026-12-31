/** A chart whose days you choose. The number above it counts the same days. */
import { bar, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, DatePicker, Stack, Stat, StatDescription, StatLabel, StatValue, ToggleGroup, type DateRange } from '@flowact/ui-react';
import { useMemo, useState } from 'react';

interface Day { readonly iso: string; readonly day: string; readonly sales: number }
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const iso = (back: number) => new Date(Date.UTC(2027, 0, 31 - back)).toISOString().slice(0, 10);
const DAYS: readonly Day[] = Array.from({ length: 60 }, (_, i) => ({ iso: iso(59 - i), day: short.format(Date.parse(iso(59 - i))), sales: 420 + ((i * 97) % 380) + i * 6 }));
const LENGTHS = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '60', label: '60 days' }];
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const series = [bar<Day>({ value: 'sales', label: 'Sales', radius: 3 })];
const X = [{ field: 'day' as const }];
const Y = [{ format: (sum: unknown) => euros.format(Number(sum)), size: 60 }];
const tooltip = plotTooltip({ trigger: 'axis' });

export default function ChartRange() {
  const [range, setRange] = useState<DateRange | null>({ start: iso(29), end: iso(0) });
  const days = useMemo(() => DAYS.filter((one) => !range || ((!range.start || one.iso >= range.start) && (!range.end || one.iso <= range.end))), [range]);
  const length = LENGTHS.find(({ value }) => range?.end === iso(0) && range.start === iso(Number(value) - 1));
  return (
    <Card>
      <CardHeader><CardTitle as="h3">Sales</CardTitle><CardDescription>{days.length} days</CardDescription></CardHeader>
      <CardContent>
        <Stack gap={4}>
          <Stack direction="row" gap={3} justify="between" align="center" wrap>
            <Stat><StatLabel>Total</StatLabel><StatValue>{euros.format(days.reduce((sum, one) => sum + one.sales, 0))}</StatValue><StatDescription>{euros.format(days.length ? days.reduce((sum, one) => sum + one.sales, 0) / days.length : 0)} a day</StatDescription></Stat>
            <Stack direction="row" gap={2} wrap><ToggleGroup label="Length" items={LENGTHS} value={length ? [length.value] : []} onChange={([next]) => next && setRange({ start: iso(Number(next) - 1), end: iso(0) })} variant="segmented" /><DatePicker range aria-label="Days" min={iso(59)} max={iso(0)} value={range} onChange={setRange} /></Stack>
          </Stack>
          <Plot<Day> dataset={days} label="Sales by day" x={X} y={Y} series={series} legend={false} tooltip={tooltip} />
        </Stack>
      </CardContent>
    </Card>
  );
}
