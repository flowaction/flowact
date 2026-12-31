/** Who can open this, what each of them may do, and a link for the rest. */
import { Avatar, Button, CopyButton, Dialog, Field, Form, Input, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Select, Separator, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const RIGHTS = [{ value: 'write', label: 'Can change it' }, { value: 'read', label: 'Can read it' }, { value: 'none', label: 'Take out' }];
const LINK = [{ value: 'closed', label: 'Only people in the list' }, { value: 'team', label: 'Everyone in the team' }, { value: 'all', label: 'Anyone with the link' }];

export default function ShareDialog() {
  const [people, setPeople] = useState([{ name: 'Ola Berg', mail: 'ola@example.com', right: 'write' }, { name: 'Kenji Arai', mail: 'kenji@example.com', right: 'read' }]);
  const [link, setLink] = useState('closed');
  const [mail, setMail] = useState('');
  const add = () => (setPeople([...people, { name: mail.split('@')[0]!, mail, right: 'read' }]), setMail(''));
  return (
    <Item variant="outline" style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <ItemContent><ItemTitle>Offer Porto.pdf</ItemTitle><ItemDescription>{people.length + 1} people, {LINK.find(({ value }) => value === link)!.label.toLowerCase()}</ItemDescription></ItemContent>
      <ItemActions>
        <Dialog title="Share Offer Porto.pdf" trigger={<Button variant="primary">Share</Button>}>
          <Stack gap={4}>
            <Form onSubmit={add}><Stack direction="row" gap={2} align="end"><Field label="Add someone" style={{ flex: 1 }}><Input type="email" placeholder="name@example.com" required value={mail} onChange={setMail} /></Field><Button type="submit" disabled={!mail.includes('@') || people.some((one) => one.mail === mail)}>Add</Button></Stack></Form>
            <ItemList>
              <li><Item size="xs"><ItemMedia><Avatar name="Hana Seo" size="sm" decorative /></ItemMedia><ItemContent><ItemTitle>Hana Seo, you</ItemTitle></ItemContent><ItemActions><Text tone="muted" size="sm">Owner</Text></ItemActions></Item></li>
              {people.map((one) => <li key={one.mail}><Item size="xs"><ItemMedia><Avatar name={one.name} size="sm" decorative /></ItemMedia><ItemContent><ItemTitle>{one.name}</ItemTitle></ItemContent><ItemActions><Select aria-label={`What ${one.name} may do`} size="sm" items={RIGHTS} value={one.right} onChange={(right) => right && setPeople(right === 'none' ? people.filter((is) => is !== one) : people.map((is) => (is === one ? { ...is, right } : is)))} /></ItemActions></Item></li>)}
            </ItemList>
            <Separator />
            <Field label="Who else can open it"><Select items={LINK} value={link} onChange={(next) => next && setLink(next)} /></Field>
            <Stack direction="row" gap={2} align="center"><Input aria-label="Link" readOnly value="https://example.com/s/offer-porto" style={{ flex: 1 }} /><CopyButton value="https://example.com/s/offer-porto" variant="outline" showLabel /></Stack>
          </Stack>
        </Dialog>
      </ItemActions>
    </Item>
  );
}
