/** Write a task in one line. The day and the person are read out of it as you type. */
import { Badge, Button, Field, Form, Input, Item, ItemActions, ItemContent, ItemList, ItemTitle, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const PEOPLE = ['Hana', 'Ola', 'Kenji', 'Ruth', 'Ines'];
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'today', 'tomorrow'];
interface Task { readonly name: string; readonly who?: string | undefined; readonly day?: string | undefined; readonly soon: boolean }

/** `Call Porto friday @kenji !` is a name, a day, a person, and a hurry. */
function read(line: string): Task {
  const words = line.trim().split(/\s+/);
  const who = words.map((word) => PEOPLE.find((name) => word.toLowerCase() === `@${name.toLowerCase()}`)).find(Boolean);
  const day = words.find((word) => DAYS.includes(word.toLowerCase()));
  const name = words.filter((word) => word !== day && word !== '!' && word.toLowerCase() !== `@${who?.toLowerCase()}`).join(' ');
  return { name, who, day: day && day[0]!.toUpperCase() + day.slice(1).toLowerCase(), soon: words.includes('!') };
}
const Facts = ({ task: { who, day, soon } }: { task: Task }) => <>{day && <Badge size="sm" tone="info">{day}</Badge>}{who && <Badge size="sm" tone="primary">{who}</Badge>}{soon && <Badge size="sm" tone="danger">Soon</Badge>}</>;

export default function QuickAdd() {
  const [line, setLine] = useState('Call Porto Glass friday @kenji !');
  const [tasks, setTasks] = useState<readonly Task[]>([{ name: 'Order the door', who: 'Ola', day: 'Monday', soon: false }]);
  const task = read(line);
  const add = () => {
    if (!task.name) return;
    setTasks([task, ...tasks]);
    setLine('');
  };
  return (
    <Stack gap={4} style={{ maxInlineSize: 600, marginInline: 'auto' }}>
      <Form onSubmit={add}><Stack gap={2}>
        <Stack direction="row" gap={2} align="end"><div style={{ flex: 1 }}><Field label="New task" description="A day, @ and a name, ! when it is soon"><Input value={line} onChange={setLine} autoComplete="off" /></Field></div></Stack>
        <Stack direction="row" gap={2} align="center" wrap style={{ minBlockSize: 34 }}><Text style={{ flex: 1 }} {...(!task.name && { tone: 'muted' as const })}>{task.name || 'Write what has to be done'}</Text><Facts task={task} /><Button type="submit" size="sm" variant="primary" disabled={!task.name}>Add</Button></Stack>
      </Stack></Form>
      <ItemList divided aria-label="Tasks">{tasks.map((one, i) => <li key={tasks.length - i}><Item size="sm"><ItemContent><ItemTitle>{one.name}</ItemTitle></ItemContent><ItemActions><Facts task={one} /></ItemActions></Item></li>)}</ItemList>
    </Stack>
  );
}
