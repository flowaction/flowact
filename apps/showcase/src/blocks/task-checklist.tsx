/** The small steps of a task, how many are done, and a line to write the next one. */
import { Button, Card, CardContent, CardHeader, CardTitle, Checkbox, Form, IconButton, Input, Progress, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

interface Step { readonly id: number; readonly text: string; readonly done: boolean }
const FIRST: readonly Step[] = ['Measure the five openings', 'Order the crane for Thursday', 'Cover the floor', 'Set in the first pane'].map((text, i) => ({ id: i, text, done: i < 2 }));

export default function TaskChecklist() {
  const [steps, setSteps] = useState(FIRST);
  const [text, setText] = useState('');
  const [hide, setHide] = useState(false);
  const done = steps.filter((one) => one.done).length;
  const add = () => {
    if (!text.trim()) return;
    setSteps([...steps, { id: Math.max(-1, ...steps.map(({ id }) => id)) + 1, text: text.trim(), done: false }]);
    setText('');
  };
  return (
    <Card style={{ maxInlineSize: 520, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Install the glass</CardTitle></CardHeader>
      <CardContent>
        <Stack gap={4}>
          <Stack gap={2}><Stack direction="row" gap={2} align="center" justify="between"><Text size="sm" tone="muted" role="status">{done} of {steps.length} done</Text><Button size="sm" variant="ghost" aria-pressed={hide} onPress={() => setHide(!hide)}>Hide what is done</Button></Stack><Progress label="Steps done" hideLabel size="sm" value={done} max={Math.max(1, steps.length)} tone={done === steps.length ? 'success' : 'primary'} /></Stack>
          <Stack as="ul" gap={2} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {steps.filter((one) => !hide || !one.done).map((one) => <Stack as="li" key={one.id} direction="row" gap={2} align="center" justify="between"><Checkbox label={one.text} checked={one.done} onChange={(on) => setSteps(steps.map((is) => (is === one ? { ...is, done: on } : is)))} /><IconButton size="sm" variant="ghost" label={`Remove: ${one.text}`} onPress={() => setSteps(steps.filter((is) => is !== one))}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg></IconButton></Stack>)}
          </Stack>
          <Form onSubmit={add}><Stack direction="row" gap={2}><Input aria-label="Next step" placeholder="Next step" value={text} onChange={setText} style={{ flex: 1 }} /><Button type="submit">Add</Button></Stack></Form>
        </Stack>
      </CardContent>
    </Card>
  );
}
