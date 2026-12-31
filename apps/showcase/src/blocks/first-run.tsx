/** What to do first in a new workspace: four steps, one open at a time, and gone when all are done. */
import { Button, Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle, Collapsible, Progress, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const STEPS = [{ id: 'project', name: 'Make your first project', text: 'Give it a name and the day it starts.', does: 'Make a project' }, { id: 'people', name: 'Invite two people', text: 'They see the plan and what is theirs.', does: 'Invite people' }, { id: 'tasks', name: 'Bring your tasks', text: 'From a table, a calendar, or by hand.', does: 'Choose a file' }, { id: 'phone', name: 'Get the app on your phone', text: 'It works without a connection too.', does: 'Send me the link' }];

export default function FirstRun() {
  const [done, setDone] = useState<readonly string[]>(['project']);
  const [open, setOpen] = useState<string | undefined>('people');
  const [away, setAway] = useState(false);
  const finish = (id: string) => {
    const now = [...done, id];
    setDone(now);
    setOpen(STEPS.find((one) => !now.includes(one.id))?.id);
  };
  if (away) return <Stack align="center"><Button variant="ghost" onPress={() => setAway(false)}>Show the first steps again</Button></Stack>;
  const all = done.length === STEPS.length;
  return (
    <Card style={{ maxInlineSize: 520, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">{all ? 'You are ready' : 'First steps'}</CardTitle><CardDescription role="status">{done.length} of {STEPS.length} done</CardDescription><CardAction><Button size="sm" variant="ghost" onPress={() => setAway(true)}>Hide</Button></CardAction></CardHeader>
      <CardContent>
        <Stack gap={3}>
          <Progress label="First steps" hideLabel size="sm" value={done.length} max={STEPS.length} tone={all ? 'success' : 'primary'} />
          {STEPS.map(({ id, name, text, does }) => <Collapsible key={id} label={done.includes(id) ? `${name}, done` : name} open={open === id} onOpenChange={(on) => setOpen(on ? id : undefined)}><Stack gap={3}><Text tone="muted">{text}</Text><Stack direction="row"><Button size="sm" variant="primary" disabled={done.includes(id)} onPress={() => finish(id)}>{does}</Button></Stack></Stack></Collapsible>)}
        </Stack>
      </CardContent>
    </Card>
  );
}
