/** A page that did not load: what happened, what still works, and what to tell the people who help. */
import { Button, CopyButton, Empty, EmptyActions, EmptyDescription, EmptyTitle, Kbd, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const CODE = 'plan-504-7f21';

export default function PageError() {
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const again = async () => {
    setBusy(true);
    await new Promise((done) => setTimeout(done, 700));
    setBusy(false);
    setTries(tries + 1);
  };
  if (tries > 1) return <Empty style={{ marginInline: 'auto' }}><EmptyTitle>The plan is here again</EmptyTitle><EmptyDescription>Nothing you wrote was lost.</EmptyDescription><EmptyActions><Button onPress={() => setTries(0)}>Break it again</Button></EmptyActions></Empty>;
  return (
    <Empty role="alert" style={{ marginInline: 'auto' }}>
      <EmptyTitle>The plan did not load</EmptyTitle>
      <EmptyDescription>{tries ? 'The server still does not answer. Try once more.' : 'The server took too long to answer. Your changes are kept on this device.'}</EmptyDescription>
      <EmptyActions><Button variant="primary" loading={busy} onPress={again}>Try again</Button><Button onPress={() => void toast('The copy of 14:10 opens')}>Open the last copy</Button></EmptyActions>
      <Stack direction="row" gap={2} align="center" justify="center"><Text tone="muted" size="sm">Tell us this code</Text><Kbd>{CODE}</Kbd><CopyButton value={CODE} size="sm" /></Stack>
    </Empty>
  );
}
