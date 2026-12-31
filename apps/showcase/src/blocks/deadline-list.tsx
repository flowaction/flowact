/** Promised days against the day each task is really done, with what is left between. */
import { Badge, Button, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const TASKS = [{ id: 'glass', name: 'Install the glass', done: 28, due: 30 }, { id: 'heating', name: 'Connect the heating', done: 26, due: 26 }, { id: 'lights', name: 'Hang the lights', done: 33, due: 31 }, { id: 'check', name: 'Final check', done: 36, due: 41 }];
const FROM = 18, TO = 44;
const text = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const day = (n: number) => text.format(Date.UTC(2027, 0, n));
const left = (n: number) => `${((n - FROM) / (TO - FROM)) * 100}%`;

export default function DeadlineList() {
  const [tasks, setTasks] = useState(TASKS);
  const late = tasks.filter(({ done, due }) => done > due).length;
  return (
    <Stack gap={4} style={{ maxInlineSize: 720, marginInline: 'auto' }}>
      <Text role="status" weight="medium">{late ? `${late} of ${tasks.length} end after the promised day` : 'All end in time'}</Text>
      {tasks.map(({ id, name, done, due }) => {
        const room = due - done;
        return (
          <Stack key={id} gap={2}>
            <Stack direction="row" gap={2} align="center" wrap><Text weight="medium" style={{ flex: '1 1 140px' }}>{name}</Text><Badge size="sm" tone={room < 0 ? 'danger' : room < 2 ? 'warning' : 'success'}>{room < 0 ? `${-room} days late` : room ? `${room} days left` : 'No day left'}</Badge><Button size="sm" aria-label={`Promise a day later: ${name}`} onPress={() => setTasks(tasks.map((one) => (one.id === id ? { ...one, due: due + 1 } : one)))}>A day later</Button></Stack>
            <div role="img" aria-label={`Done ${day(done)}, promised for ${day(due)}`} style={{ position: 'relative', blockSize: 14, borderRadius: 4, background: 'var(--fs-item-active-bg)' }}>
              <div style={{ position: 'absolute', insetBlock: 3, insetInlineStart: 0, inlineSize: left(done), borderRadius: 4, background: room < 0 ? 'var(--fs-danger)' : 'var(--fs-primary)' }} />
              <div style={{ position: 'absolute', insetBlock: -3, insetInlineStart: left(due), borderInlineStart: '3px solid var(--fs-fg)' }} />
            </div>
            <Text size="sm" tone="muted">Done {day(done)}, promised for {day(due)}</Text>
          </Stack>
        );
      })}
    </Stack>
  );
}
