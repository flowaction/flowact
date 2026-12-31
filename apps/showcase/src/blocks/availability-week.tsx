/** The hours you can be booked. Press the cells, or a whole day. */
import { Button, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, VisuallyHidden } from '@flowact/ui-react';
import { useState } from 'react';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOURS = [8, 9, 10, 11, 13, 14, 15, 16];
const START = DAYS.flatMap((day) => (day === 'Wed' ? [] : HOURS.filter((hour) => hour > 8 && hour < 15).map((hour) => `${day} ${hour}`)));

export default function AvailabilityWeek() {
  const [free, setFree] = useState<ReadonlySet<string>>(new Set(START));
  const put = (keys: readonly string[], on: boolean) => setFree(new Set(on ? [...free, ...keys] : [...free].filter((key) => !keys.includes(key))));
  return (
    <Stack gap={3} style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Text role="status" weight="medium">{free.size} hours a week</Text><Stack direction="row" gap={2}><Button size="sm" variant="ghost" onPress={() => setFree(new Set())}>Clear</Button><Button size="sm" onPress={() => setFree(new Set(START))}>Usual hours</Button></Stack></Stack>
      <TableScroll label="Hours you can be booked"><Table size="sm">
        <TableHeader><TableRow><TableHead><VisuallyHidden>Hour</VisuallyHidden></TableHead>{DAYS.map((day) => {
          const keys = HOURS.map((hour) => `${day} ${hour}`), all = keys.every((key) => free.has(key));
          return <TableHead key={day} align="center"><Button size="sm" variant="ghost" aria-pressed={all} aria-label={`${day}, the whole day`} onPress={() => put(keys, !all)}>{day}</Button></TableHead>;
        })}</TableRow></TableHeader>
        <TableBody>{HOURS.map((hour) => <TableRow key={hour}><TableHead scope="row">{hour}:00</TableHead>{DAYS.map((day) => {
          const key = `${day} ${hour}`, on = free.has(key);
          return <TableCell key={day} style={{ padding: 2 }}><button type="button" aria-pressed={on} aria-label={`${day}, ${hour}:00`} onClick={() => put([key], !on)} style={{ display: 'block', inlineSize: '100%', minInlineSize: 48, blockSize: 28, border: '1px solid var(--fs-border)', borderRadius: 4, cursor: 'pointer', background: on ? 'var(--fs-primary)' : 'transparent' }} /></TableCell>;
        })}</TableRow>)}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
