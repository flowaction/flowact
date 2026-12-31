/** Before a task moves, see everything that would move with it. */
import { Alert, AlertDescription, AlertTitle, Button, Slider, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Text } from '@flowact/ui-react';
import { useState } from 'react';

const CHAIN = [{ name: 'Install the glass', end: 28, owner: 'Kenji Arai' }, { name: 'Hang the lights', end: 33, owner: 'Ines Moreau' }, { name: 'Final check', end: 36, owner: 'Hana Seo' }, { name: 'Hand over', end: 36, owner: 'Hana Seo' }];
const PROMISED = 38;
const text = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const day = (n: number) => text.format(Date.UTC(2027, 0, n));

export default function WhatIf() {
  const [days, setDays] = useState(3);
  const [kept, setKept] = useState(0);
  const late = CHAIN.at(-1)!.end + kept + days - PROMISED;
  return (
    <Stack gap={4} style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      <Stack gap={2}><Text weight="medium">What if the glass comes {days} {days === 1 ? 'day' : 'days'} late?</Text><Slider aria-label="Days late" min={0} max={7} marks={[0, 7]} value={days} onChange={setDays} /></Stack>
      <Table>
        <TableHeader><TableRow><TableHead>Task</TableHead><TableHead align="end">Ends</TableHead><TableHead align="end">Would end</TableHead></TableRow></TableHeader>
        <TableBody>{CHAIN.map(({ name, end, owner }) => <TableRow key={name}><TableCell><Stack gap={0}>{name}<Text size="sm" tone="muted">{owner}</Text></Stack></TableCell><TableCell align="end">{day(end + kept)}</TableCell><TableCell align="end">{days ? <strong>{day(end + kept + days)}</strong> : day(end + kept + days)}</TableCell></TableRow>)}</TableBody>
      </Table>
      <Alert tone={late > 0 ? 'danger' : 'success'} live="polite"><AlertTitle>{late > 0 ? `${late} ${late === 1 ? 'day' : 'days'} after the promised day` : 'The promised day holds'}</AlertTitle><AlertDescription>Hand over is promised for {day(PROMISED)}.</AlertDescription></Alert>
      <Stack direction="row" gap={2} justify="end"><Button disabled={!kept} onPress={() => setKept(0)}>Undo</Button><Button variant="primary" disabled={!days} onPress={() => (setKept(kept + days), setDays(0))}>Move all four</Button></Stack>
    </Stack>
  );
}
