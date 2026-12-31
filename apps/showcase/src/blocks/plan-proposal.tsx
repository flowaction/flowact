/** The assistant proposes a change to a plan. Before and after stand on one line of time. */
import { Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Checkbox, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const TASKS = [{ id: 1, name: 'Install the glass', was: [0, 6], is: [0, 6], why: '' }, { id: 2, name: 'Connect the heating', was: [0, 4], is: [2, 6], why: 'Ruth is away on Monday' }, { id: 3, name: 'Hang the lights', was: [6, 9], is: [4, 7], why: 'Can start in the west bay' }, { id: 4, name: 'Final check', was: [9, 12], is: [7, 10], why: 'Follows the lights' }] as const;
const DAYS = 12;
const bar = ([from, to]: readonly [number, number]) => ({ position: 'absolute' as const, insetInlineStart: `${(from / DAYS) * 100}%`, inlineSize: `${((to - from) / DAYS) * 100}%`, borderRadius: 3 });

export default function PlanProposal() {
  const [taken, setTaken] = useState<readonly number[]>([2, 3, 4]);
  const [said, setSaid] = useState(false);
  const end = Math.max(...TASKS.map((one) => (taken.includes(one.id) ? one.is : one.was)[1]));
  return (
    <Card style={{ maxInlineSize: 680, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Two days earlier, with the same people</CardTitle><CardDescription>Take what you like. Nothing has moved yet.</CardDescription></CardHeader>
      <CardContent><Stack gap={4}>{TASKS.map(({ id, name, was, is, why }) => {
        const moves = was[0] !== is[0], on = taken.includes(id);
        return (
          <Stack key={id} gap={1}>
            <Stack direction="row" gap={2} align="center" justify="between">{moves ? <Checkbox label={name} disabled={said} checked={on} onChange={(next) => setTaken(next ? [...taken, id] : taken.filter((one) => one !== id))} /> : <Text>{name}</Text>}<Text size="sm" tone="muted">{why || 'Stays'}</Text></Stack>
            <div role="img" aria-label={on && moves ? `Day ${was[0] + 1} becomes day ${is[0] + 1}` : `Starts on day ${was[0] + 1}`} style={{ position: 'relative', blockSize: 18, background: 'var(--fs-item-active-bg)', borderRadius: 3 }}>{on && moves && <div style={{ ...bar(was), insetBlock: 2, border: '1px dashed var(--fs-muted-fg)', boxSizing: 'border-box' }} />}<div style={{ ...bar(on ? is : was), insetBlock: 5, background: 'var(--fs-primary)' }} /></div>
          </Stack>
        );
      })}</Stack></CardContent>
      <CardFooter style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><Text role="status" style={{ marginInlineEnd: 'auto' }}>{said ? 'Moved. ' : ''}{end < DAYS ? `Done ${DAYS - end} ${DAYS - end === 1 ? 'day' : 'days'} earlier` : 'Done on the same day'}</Text>{said ? <Button onPress={() => setSaid(false)}>Undo</Button> : <Button variant="primary" disabled={!taken.length} onPress={() => setSaid(true)}>Move {taken.length} {taken.length === 1 ? 'task' : 'tasks'}</Button>}</CardFooter>
    </Card>
  );
}
