/** A page before its first record: what will be here, and two ways to start. */
import { line } from '@flowact/theme/icons/line';
import { Button, Empty, EmptyActions, EmptyDescription, EmptyIcon, EmptyTitle, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Stack, toast } from '@flowact/ui-react';
import { useState } from 'react';

const SAMPLE = [['Site survey', 'January 11 to 13'], ['Order the glass', 'January 14 to 15'], ['Install the glass', 'January 21 to 28']];

export default function EmptyPage() {
  const [tasks, setTasks] = useState<readonly string[][]>([]);
  if (tasks.length) {
    return <Stack gap={3}><ItemList divided>{tasks.map(([name, days]) => <li key={name}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{days}</ItemDescription></ItemContent><ItemActions><Button size="sm" variant="ghost" onPress={() => setTasks(tasks.filter((one) => one[0] !== name))} aria-label={`Delete ${name}`}>Delete</Button></ItemActions></Item></li>)}</ItemList></Stack>;
  }
  return (
    <Empty style={{ marginInline: 'auto' }}>
      <EmptyIcon><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d={line.icons.calendar!} /></svg></EmptyIcon>
      <EmptyTitle>No tasks yet</EmptyTitle>
      <EmptyDescription>Add the first one, or look around in a plan we made up.</EmptyDescription>
      <EmptyActions><Button variant="primary" onPress={() => (setTasks([['New task', 'No date yet']]), toast.success('New task added'))}>Add a task</Button><Button onPress={() => setTasks(SAMPLE)}>Use the example</Button></EmptyActions>
    </Empty>
  );
}
