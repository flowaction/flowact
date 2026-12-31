/** When a team works: a switch and hours for each day, the hours of the week, and days nobody works. */
import { Badge, DatePicker, Heading, Stack, Switch, Tag, Text, TimePicker } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({ day, on: i < 5, from: '08:00', to: i === 4 ? '15:00' : '17:00' }));
const hour = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;
const dayText = (day: string) => new Date(day).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

export default function WorkingHours() {
  const [week, setWeek] = useState(FIRST);
  const [off, setOff] = useState<readonly string[]>(['2027-04-02']);
  const change = (day: string, next: Partial<(typeof FIRST)[number]>) => setWeek(week.map((one) => (one.day === day ? { ...one, ...next } : one)));
  const total = week.reduce((sum, one) => sum + (one.on ? Math.max(0, hour(one.to) - hour(one.from)) : 0), 0);
  return (
    <Stack gap={5} style={{ maxInlineSize: 620, marginInline: 'auto' }}>
      <Stack direction="row" gap={2} align="center" justify="between"><Heading as="h3" size={3}>Working hours</Heading><Badge role="status">{total} hours a week</Badge></Stack>
      <Stack as="ul" gap={3} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {week.map(({ day, on, from, to }) => (
          <Stack as="li" key={day} direction="row" gap={3} align="center" wrap style={{ minBlockSize: 36 }}>
            <div style={{ inlineSize: 130 }}><Switch label={day} checked={on} onChange={(next) => change(day, { on: next })} /></div>
            {on ? <><Stack direction="row" gap={2} align="center"><TimePicker aria-label={`${day}, from`} size="sm" step={30} hourCycle={24} clearable={false} value={from} onChange={(next) => next && change(day, { from: next })} /><Text tone="muted">to</Text><TimePicker aria-label={`${day}, to`} size="sm" step={30} hourCycle={24} clearable={false} value={to} onChange={(next) => next && change(day, { to: next })} /></Stack>{to <= from && <Badge size="sm" tone="danger">Ends before it starts</Badge>}</> : <Text tone="muted">Nobody works</Text>}
          </Stack>
        ))}
      </Stack>
      <Stack gap={2}>
        <Heading as="h3" size={4}>Days off</Heading>
        <Stack direction="row" gap={2} align="center" wrap>{off.map((day) => <Tag key={day} label={dayText(day)} removable onRemove={() => setOff(off.filter((one) => one !== day))} />)}<DatePicker aria-label="Add a day off" size="sm" value={null} onChange={(day) => day && !off.includes(day) && setOff([...off, day].sort())} /></Stack>
      </Stack>
    </Stack>
  );
}
