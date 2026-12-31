/** Several addresses at once, one role for all, and a list of who has not answered yet. */
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Field, Form, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Select, Stack, TagsInput, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const ROLES = [{ value: 'Lead', label: 'Lead', description: 'Changes everything but the bill' }, { value: 'Member', label: 'Member', description: 'Changes tasks' }, { value: 'Guest', label: 'Guest', description: 'Only reads' }];
const isMail = (text: string) => /^\S+@\S+\.\S+$/.test(text) || 'This is not an email address';
const PLACES = 5;

export default function InvitePeople() {
  const [mails, setMails] = useState<readonly string[]>(['ruth@example.com']);
  const [role, setRole] = useState('Member');
  const [open, setOpen] = useState<readonly { mail: string; role: string }[]>([{ mail: 'ines@example.com', role: 'Member' }]);
  const left = PLACES - open.length;
  const send = () => {
    setOpen([...open, ...mails.map((mail) => ({ mail, role }))]);
    setMails([]);
    toast.success(mails.length === 1 ? `${mails[0]} is invited` : `${mails.length} people are invited`);
  };
  return (
    <Card style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Invite people</CardTitle></CardHeader>
      <CardContent>
        <Stack gap={5}>
          <Form onSubmit={send}>
            <Stack gap={4}>
              <Field label="Email addresses" description="Press Enter or a comma after each one."><TagsInput separators={[',', ' ']} validate={(mail) => (open.some((one) => one.mail === mail) ? 'Already invited' : isMail(mail))} max={left} value={mails} onChange={setMails} /></Field>
              <Field label="Role"><Select items={ROLES} value={role} onChange={(next) => next && setRole(next)} /></Field>
              <Stack direction="row" gap={3} align="center" justify="between" wrap><Text tone="muted" size="sm" role="status">{left - mails.length} of {PLACES} places are free</Text><Button type="submit" variant="primary" disabled={!mails.length}>Invite {mails.length || ''}</Button></Stack>
            </Stack>
          </Form>
          <ItemList divided aria-label="Not answered yet">{open.map((one) => <li key={one.mail}><Item size="sm" style={{ flexWrap: 'wrap' }}><ItemContent style={{ flex: '1 1 170px' }}><ItemTitle>{one.mail}</ItemTitle><ItemDescription>{one.role}</ItemDescription></ItemContent><ItemActions><Badge size="sm" tone="warning">Waiting</Badge><Button size="sm" variant="ghost" onPress={() => setOpen(open.filter(({ mail }) => mail !== one.mail))} aria-label={`Take back the invitation of ${one.mail}`}>Take back</Button></ItemActions></Item></li>)}</ItemList>
        </Stack>
      </CardContent>
    </Card>
  );
}
