/** How often something comes back, in words you can check, with the next dates. */
import { Badge, Card, CardContent, CardHeader, CardTitle, DatePicker, NativeSelect, NumberInput, RadioGroup, Separator, Stack, Tag, Text } from '@flowact/ui-react';
import { useState } from 'react';

const UNITS = [{ value: 'day', label: 'days' }, { value: 'week', label: 'weeks' }];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({ value: String(i + 1), label }));
const ENDS = [{ value: 'never', label: 'Never' }, { value: 'day', label: 'On a day' }];
const FIRST = Date.UTC(2027, 0, 18), DAY = 86_400_000;
const text = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** The first `count` days of the rule, from Monday, January 18. */
function next(every: number, unit: string, days: readonly string[], until: string | null, count = 5) {
  const found: number[] = [];
  for (let i = 0; i < 1500 && found.length < count; i++) {
    const at = FIRST + i * DAY;
    if (until && at > Date.parse(until)) break;
    if (unit === 'day' ? i % every === 0 : Math.floor(i / 7) % every === 0 && days.includes(String((i % 7) + 1))) found.push(at);
  }
  return found;
}

export default function RecurrenceRule() {
  const [every, setEvery] = useState<number | null>(2);
  const [unit, setUnit] = useState('week');
  const [days, setDays] = useState<readonly string[]>(['1', '4']);
  const [ends, setEnds] = useState('never');
  const [until, setUntil] = useState<string | null>('2027-02-28');
  const dates = next(every || 1, unit, days, ends === 'day' ? until : null);
  return (
    <Card style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Clean the filters</CardTitle></CardHeader>
      <CardContent>
        <Stack gap={4}>
          <Stack direction="row" gap={2} align="center" wrap><Text>Every</Text><div style={{ inlineSize: 90 }}><NumberInput aria-label="How many" min={1} max={30} value={every} onChange={setEvery} /></div><div style={{ inlineSize: 120 }}><NativeSelect aria-label="Days or weeks" items={UNITS} value={unit} onChange={setUnit} /></div></Stack>
          {unit === 'week' && <Stack role="group" aria-label="On these days" direction="row" gap={2} wrap>{WEEK.map(({ value, label }) => <Tag key={value} label={label} selectable selected={days.includes(value)} onChange={(on) => setDays(on ? [...days, value] : days.filter((one) => one !== value))} />)}</Stack>}
          <RadioGroup label="Ends" items={ENDS} value={ends} onChange={setEnds} orientation="horizontal" />
          {ends === 'day' && <DatePicker aria-label="Last day" min="2027-01-18" value={until} onChange={setUntil} />}
          <Separator />
          <Stack gap={2} role="status"><Text weight="medium">{dates.length ? 'The next ones' : 'It never happens. Choose a day.'}</Text><Stack direction="row" gap={2} wrap>{dates.map((at) => <Badge key={at}>{text.format(at)}</Badge>)}</Stack></Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
