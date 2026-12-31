/** A note that saves itself, says when it did, and keeps the text when it could not. */
import { Badge, Button, Field, Stack, Switch, Text, Textarea } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

const LOOK = { saved: ['Saved', 'success'], waiting: ['Not saved yet', 'warning'], saving: ['Saving', 'info'], failed: ['Not saved, no connection', 'danger'] } as const;

export default function AutosaveNote() {
  const [text, setText] = useState('The old frames come out on Thursday. Ola needs a second pair of hands.');
  const [status, setStatus] = useState<keyof typeof LOOK>('saved');
  const [online, setOnline] = useState(true);
  // Stands in for your request: it starts when nobody has typed for a moment.
  useEffect(() => {
    if (status !== 'waiting' && status !== 'saving') return;
    const timer = setTimeout(() => setStatus(status === 'waiting' ? 'saving' : online ? 'saved' : 'failed'), 700);
    return () => clearTimeout(timer);
  }, [status, text, online]);
  return (
    <Stack gap={3} style={{ maxInlineSize: 600, marginInline: 'auto' }}>
      <Field label="Note on the job"><Textarea rows={5} value={text} onChange={(next) => (setText(next), setStatus('waiting'))} /></Field>
      <Stack direction="row" gap={3} align="center" wrap><Badge role="status" tone={LOOK[status][1]}>{LOOK[status][0]}</Badge>{status === 'failed' && <Button size="sm" onPress={() => setStatus('saving')}>Try again</Button>}<Text size="sm" tone="muted" style={{ marginInlineEnd: 'auto' }}>{text.trim() ? text.trim().split(/\s+/).length : 0} words</Text><Switch label="Connected" checked={online} onChange={setOnline} /></Stack>
    </Stack>
  );
}
