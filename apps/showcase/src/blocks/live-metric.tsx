/** A number that moves by itself, with the last minute behind it. Hold it to read it. */
import { line } from '@flowact/chart';
import { Plot } from '@flowact/react';
import { Badge, Button, Card, CardContent, Stack, Stat, StatDescription, StatLabel, StatValue } from '@flowact/ui-react';
import { useEffect, useState, type CSSProperties } from 'react';

interface Point { readonly at: string; readonly people: number }
const START: readonly Point[] = Array.from({ length: 24 }, (_, i) => ({ at: String(i), people: 210 + ((i * 37) % 60) }));
const X = [{ field: 'at' as const, position: 'none' as const }];
const Y = [{ min: 0, max: 350, size: 36 }];
const SERIES = [line<Point>({ value: 'people', label: 'People', marks: false, area: true })];

export default function LiveMetric() {
  const [points, setPoints] = useState(START);
  const [on, setOn] = useState(true);
  // Stands in for the news from your server.
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setPoints((all) => { const last = all.at(-1)!; const next = Math.max(120, Math.min(330, last.people + ((Number(last.at) * 53) % 41) - 20)); return [...all.slice(1), { at: String(Number(last.at) + 1), people: next }]; }), 1500);
    return () => clearInterval(timer);
  }, [on]);
  const now = points.at(-1)!.people, before = points.at(-2)!.people, most = Math.max(...points.map(({ people }) => people));
  return (
    <Card style={{ maxInlineSize: 600, marginInline: 'auto' }}>
      <CardContent><Stack gap={4}>
        <Stack direction="row" gap={3} align="start" justify="between" wrap><Stat size="lg"><StatLabel>On the site now</StatLabel><StatValue>{now}</StatValue><StatDescription>{now === before ? 'As a moment ago' : `${Math.abs(now - before)} ${now > before ? 'more' : 'fewer'} than a moment ago`}, at most {most}</StatDescription></Stat><Stack direction="row" gap={2} align="center"><Badge role="status" tone={on ? 'success' : 'warning'}>{on ? 'Live' : 'Held'}</Badge><Button size="sm" onPress={() => setOn(!on)}>{on ? 'Hold' : 'Go on'}</Button></Stack></Stack>
        <div style={{ '--fs-chart-height': '140px' } as CSSProperties}><Plot<Point> dataset={points} label="People on the site" x={X} y={Y} series={SERIES} legend={false} /></div>
      </Stack></CardContent>
    </Card>
  );
}
