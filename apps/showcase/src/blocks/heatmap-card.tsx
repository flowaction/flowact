/** When it is busy: each hour of each day, and the best time in words. */
import { heatmap } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Stack, ToggleGroup } from '@flowact/ui-react';
import { useMemo, useState } from 'react';

interface Hour { readonly day: string; readonly hour: string; readonly calls: number }
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOURS = ['08', '09', '10', '11', '12', '13', '14', '15', '16', '17'];
const make = (kind: number) => DAYS.flatMap((day, d) => HOURS.map((hour, h): Hour => ({ day, hour, calls: Math.max(0, Math.round((h > 0 && h < 4 ? 14 : h > 5 ? 9 : 4) + ((d * 5 + h * 3 + kind) % 7) - (d === 4 ? 5 : 0) + (kind ? (h > 5 ? 6 : -5) : 0))) })));
const DATA = { calls: make(0), letters: make(3) };
const WHAT = [{ value: 'calls', label: 'Calls' }, { value: 'letters', label: 'Messages' }];
const X = [{ field: 'hour' as const, label: 'Hour' }];
const Y = [{ scale: 'band' as const, field: 'day' as const, reverse: true, label: 'Day', size: 44 }];

export default function HeatmapCard() {
  const [what, setWhat] = useState<'calls' | 'letters'>('calls');
  const series = useMemo(() => [heatmap<Hour>({ value: 'calls', label: WHAT.find(({ value }) => value === what)!.label })], [what]);
  const most = DATA[what].reduce((a, b) => (b.calls > a.calls ? b : a));
  return (
    <Card>
      <CardHeader><CardTitle as="h3">When people reach out</CardTitle><CardDescription>Busiest: {most.day} at {most.hour}:00, {most.calls} in an hour</CardDescription></CardHeader>
      <CardContent><Stack gap={4}>
        <ToggleGroup label="What" size="sm" items={WHAT} value={[what]} onChange={([next]) => next && setWhat(next as typeof what)} variant="segmented" emptiable={false} style={{ alignSelf: 'start' }} />
        <Plot<Hour> key={what} dataset={DATA[what]} label="By day and hour" x={X} y={Y} series={series} />
      </Stack></CardContent>
    </Card>
  );
}
