/** News for everyone over a page, one at a time, that stays away once it is closed. */
import { Alert, AlertActions, AlertDescription, AlertTitle, Button, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const NEWS = [{ id: 'stop', tone: 'warning', title: 'Closed for an hour on Sunday', text: 'From 06:00 to 07:00 nobody can sign in.', act: 'Remind me' }, { id: 'new', tone: 'info', title: 'Plans can be printed', text: 'Open a plan, then Export.', act: 'Try it' }, { id: 'end', tone: 'danger', title: 'Your trial ends in three days', text: 'After that you can read, but not change.', act: 'Choose a plan' }] as const;

export default function PageBanner() {
  const [left, setLeft] = useState<readonly string[]>(NEWS.map(({ id }) => id));
  const [at, setAt] = useState(0);
  const shown = NEWS.filter(({ id }) => left.includes(id));
  const one = shown[Math.min(at, shown.length - 1)];
  const close = () => (setLeft(left.filter((id) => id !== one!.id)), setAt(0));
  return (
    <Stack gap={0} style={{ border: '1px solid var(--fs-border)', borderRadius: 10, overflow: 'hidden' }}>
      {one && <Alert tone={one.tone} style={{ borderRadius: 0 }}><AlertTitle>{one.title}</AlertTitle><AlertDescription>{one.text}</AlertDescription><AlertActions>{shown.length > 1 && <Button size="sm" variant="ghost" onPress={() => setAt((at + 1) % shown.length)}>{Math.min(at, shown.length - 1) + 1} of {shown.length}, next</Button>}<Button size="sm" onPress={() => void toast(one.title)}>{one.act}</Button><Button size="sm" variant="ghost" onPress={close}>Close</Button></AlertActions></Alert>}
      <Stack gap={3} align="center" style={{ padding: '48px 20px' }}><Text tone="muted">Your page goes on here.</Text>{!shown.length && <Button size="sm" onPress={() => setLeft(NEWS.map(({ id }) => id))}>Show the news again</Button>}</Stack>
    </Stack>
  );
}
