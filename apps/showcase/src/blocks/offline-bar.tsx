/** The connection is gone. Work goes on, and what waits is sent when it is back. */
import { Alert, AlertDescription, AlertTitle, Badge, Button, Field, Form, Input, Item, ItemActions, ItemContent, ItemList, ItemTitle, Stack, Switch } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

export default function OfflineBar() {
  const [online, setOnline] = useState(false);
  const [notes, setNotes] = useState<readonly { text: string; sent: boolean }[]>([{ text: 'Three frames are out', sent: true }, { text: 'The fourth is stuck', sent: false }]);
  const [text, setText] = useState('');
  const waiting = notes.filter(({ sent }) => !sent).length;
  // Stands in for your queue: with a connection, one note goes out after the other.
  useEffect(() => {
    if (!online || !waiting) return;
    const timer = setTimeout(() => setNotes((all) => { const at = all.findIndex(({ sent }) => !sent); return all.map((one, i) => (i === at ? { ...one, sent: true } : one)); }), 600);
    return () => clearTimeout(timer);
  }, [online, waiting, notes]);
  return (
    <Stack gap={4} style={{ maxInlineSize: 600, marginInline: 'auto' }}>
      <Alert tone={!online ? 'warning' : waiting ? 'info' : 'success'} live="polite"><AlertTitle>{!online ? 'No connection' : waiting ? 'Sending' : 'Everything is sent'}</AlertTitle><AlertDescription>{online ? `${waiting} still to go` : `Go on working. ${waiting} ${waiting === 1 ? 'note waits' : 'notes wait'} on this device.`}</AlertDescription></Alert>
      <Switch label="Connected" checked={online} onChange={setOnline} />
      <Form onSubmit={() => (setNotes([...notes, { text, sent: false }]), setText(''))}><Stack direction="row" gap={2} align="end"><div style={{ flex: 1 }}><Field label="Note" required><Input autoComplete="off" value={text} onChange={setText} /></Field></div><Button type="submit">Add</Button></Stack></Form>
      <ItemList divided aria-label="Notes">{notes.map(({ text, sent }, i) => <li key={i}><Item size="sm"><ItemContent><ItemTitle>{text}</ItemTitle></ItemContent><ItemActions><Badge size="sm" tone={sent ? 'success' : 'warning'}>{sent ? 'Sent' : 'Waits'}</Badge></ItemActions></Item></li>)}</ItemList>
    </Stack>
  );
}
