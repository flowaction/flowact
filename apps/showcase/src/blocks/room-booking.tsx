/** Choose a day and how many you are, then a room and a time that is still free. */
import { Badge, Button, DatePicker, Item, ItemContent, ItemDescription, ItemTitle, NumberInput, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const ROOMS = [{ name: 'Garden', seats: 4, busy: [9, 10, 14] }, { name: 'Harbor', seats: 8, busy: [9, 11, 13, 15] }, { name: 'Library', seats: 14, busy: [10, 11, 12] }];
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16];
const text = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

export default function RoomBooking() {
  const [day, setDay] = useState('2027-01-20');
  const [people, setPeople] = useState(5);
  const [mine, setMine] = useState<readonly string[]>([]);
  const [pick, setPick] = useState<{ room: string; hour: string }>();
  const key = (room: string, hour: string) => `${day} ${room} ${hour}`;
  // Another day has other meetings.
  const shift = Number(day.slice(-2)) % 4;
  return (
    <Stack gap={4}>
      <Stack direction="row" gap={3} align="center" wrap><DatePicker aria-label="Day" min="2027-01-20" clearable={false} value={day} onChange={(next) => next && (setDay(next), setPick(undefined))} /><div style={{ inlineSize: 150 }}><NumberInput aria-label="People" min={1} max={14} suffix="people" value={people} onChange={(next) => (setPeople(next ?? 1), setPick(undefined))} /></div></Stack>
      {ROOMS.map(({ name, seats, busy }) => {
        const small = seats < people;
        return (
          <Item key={name} variant="outline" style={{ flexWrap: 'wrap' }}>
            <ItemContent style={{ flex: '1 1 130px' }}><ItemTitle>{name}</ItemTitle><ItemDescription>{seats} seats</ItemDescription></ItemContent>
            {small ? <Badge tone="warning">Too small</Badge> : <Stack role="group" aria-label={`Times in ${name}`} direction="row" gap={1} wrap>{HOURS.map(text).map((hour, i) => {
              const on = pick?.room === name && pick.hour === hour;
              return <Button key={hour} size="sm" variant={on ? 'primary' : 'outline'} aria-pressed={on} disabled={busy.includes(9 + ((i + shift) % 8)) || mine.includes(key(name, hour))} onPress={() => setPick({ room: name, hour })}>{hour}</Button>;
            })}</Stack>}
          </Item>
        );
      })}
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Text tone="muted" role="status">{pick ? `${pick.room}, ${pick.hour}, one hour` : 'Pick a time that is free.'}</Text><Button variant="primary" disabled={!pick} onPress={() => (setMine([...mine, key(pick!.room, pick!.hour)]), setPick(undefined), toast.success(`${pick!.room} is yours at ${pick!.hour}`))}>Book</Button></Stack>
    </Stack>
  );
}
