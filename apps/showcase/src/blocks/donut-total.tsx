/** Parts of a whole: a ring, its total in the middle, and a list that takes parts out of the count. */
import { pie, plotTooltip } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Card, CardContent, CardHeader, CardTitle, Checkbox, Column, Columns, Stack, Text } from '@flowact/ui-react';
import { useMemo, useState, type CSSProperties } from 'react';

const PARTS = ['Install', 'Repair', 'Travel', 'Meetings', 'Office'].map((kind, i) => ({ kind, hours: [148, 86, 41, 32, 23][i]!, color: `var(--fs-chart-${i + 1})` }));
type Part = (typeof PARTS)[number];
const tooltip = plotTooltip();
const series = [pie<Part>({ category: 'kind', value: 'hours', innerRadius: '68%', padAngle: 2, cornerRadius: 3, label: 'Hours' })];

export default function DonutTotal() {
  const [off, setOff] = useState<readonly string[]>([]);
  const shown = useMemo(() => PARTS.map((one) => (off.includes(one.kind) ? { ...one, hours: 0 } : one)), [off]);
  const total = shown.reduce((sum, one) => sum + one.hours, 0);
  return (
    <Card style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Where the hours go</CardTitle></CardHeader>
      <CardContent>
        <Columns columns={{ base: 1, sm: 2 }} gap={5} style={{ alignItems: 'center' }}>
          <Column style={{ position: 'relative', '--fs-chart-height': '220px' } as CSSProperties}>
            <Plot<Part> dataset={shown} label="Hours by kind of work" series={series} legend={false} tooltip={tooltip} />
            <Stack align="center" justify="center" gap={0} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}><Text as="strong" size="lg" weight="bold">{total}</Text><Text size="sm" tone="muted">hours</Text></Stack>
          </Column>
          <Column><Stack gap={3}>{PARTS.map(({ kind, hours, color }) => <Stack key={kind} direction="row" gap={2} align="center"><span aria-hidden="true" style={{ inlineSize: 10, blockSize: 10, borderRadius: 3, background: color }} /><div style={{ flex: 1 }}><Checkbox label={kind} checked={!off.includes(kind)} disabled={off.length === PARTS.length - 1 && !off.includes(kind)} onChange={(on) => setOff(on ? off.filter((one) => one !== kind) : [...off, kind])} /></div><Text>{hours}</Text><Text tone="muted" size="sm" style={{ inlineSize: 40, textAlign: 'end' }}>{off.includes(kind) ? '' : `${Math.round((hours / total) * 100)}%`}</Text></Stack>)}</Stack></Column>
        </Columns>
      </CardContent>
    </Card>
  );
}
