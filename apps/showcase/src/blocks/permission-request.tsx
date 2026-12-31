/** Before the browser asks, say what for. And what to do when the answer was no. */
import { Badge, Button, Card, CardContent, Dialog, Heading, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

type State = 'ask' | 'yes' | 'no';
const WORDS = { ask: ['Hear when a task is yours', 'We send a message when somebody gives you a task, and at no other time. Your browser asks once.'], yes: ['Messages are on', 'You hear about new tasks, even when this page is closed.'], no: ['Your browser said no', 'It does not ask twice. Open the lock beside the address, choose Notifications, then Allow.'] } as const;

export default function PermissionRequest() {
  const [state, setState] = useState<State>('ask');
  const [asking, setAsking] = useState(false);
  const [title, text] = WORDS[state];
  const answer = (next: State) => (setState(next), setAsking(false));
  return (
    <Card style={{ maxInlineSize: 460, marginInline: 'auto' }}><CardContent><Stack gap={4}>
      <Stack gap={2} role="status"><Stack direction="row" gap={2} align="center"><Heading as="h3" size={3}>{title}</Heading>{state !== 'ask' && <Badge tone={state === 'yes' ? 'success' : 'danger'}>{state === 'yes' ? 'On' : 'Off'}</Badge>}</Stack><Text>{text}</Text></Stack>
      <Stack direction="row" gap={2} wrap>
        {state === 'ask' && <><Dialog title="The browser asks" description="Here your app calls Notification.requestPermission()." size="sm" open={asking} onOpenChange={setAsking} trigger={<Button variant="primary">Turn messages on</Button>}><Stack direction="row" gap={2} justify="end"><Button onPress={() => answer('no')}>Block</Button><Button variant="primary" onPress={() => answer('yes')}>Allow</Button></Stack></Dialog><Button variant="ghost" onPress={() => void toast('We ask again next week')}>Not now</Button></>}
        {state !== 'ask' && <Button onPress={() => setState('ask')}>{state === 'yes' ? 'Turn them off' : 'I have changed it'}</Button>}
      </Stack>
    </Stack></CardContent></Card>
  );
}
