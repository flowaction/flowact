/** A new team in one go: its name, its people, and what each may do. */
import { Button, Empty, EmptyActions, EmptyDescription, EmptyTitle, Field, Form, Input, NativeSelect, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const ROLES = [{ value: 'lead', label: 'Leads' }, { value: 'member', label: 'Works' }, { value: 'guest', label: 'Reads' }];
const LINKS: Readonly<Record<string, string>> = { ä: 'a', ö: 'o', ü: 'u' };
const short = (name: string) => name.trim().toLowerCase().replace(/[äöü]/g, (is) => LINKS[is]!).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function TeamSetup() {
  const [name, setName] = useState('Glass and roofs');
  const [people, setPeople] = useState([{ mail: 'hana@example.com', role: 'lead' }, { mail: '', role: 'member' }]);
  const [made, setMade] = useState(false);
  const put = (i: number, next: Partial<(typeof people)[number]>) => setPeople(people.map((one, at) => (at === i ? { ...one, ...next } : one)));
  const good = people.filter(({ mail }) => mail.trim()), leads = good.some(({ role }) => role === 'lead');
  if (made) return <Empty style={{ marginInline: 'auto' }}><EmptyTitle>{name} is ready</EmptyTitle><EmptyDescription>{good.length} {good.length === 1 ? 'person gets' : 'people get'} a letter.</EmptyDescription><EmptyActions><Button onPress={() => setMade(false)}>Change it</Button></EmptyActions></Empty>;
  return (
    <Form style={{ maxInlineSize: 560, marginInline: 'auto' }} onSubmit={() => { if (leads) setMade(true); }}><Stack gap={4}>
      <Field label="Name of the team" required description={`Its address: flow.example/${short(name)}`}><Input value={name} onChange={setName} /></Field>
      <Stack gap={2}><Text weight="medium">People</Text>{people.map(({ mail, role }, i) => <Stack key={i} direction="row" gap={2} align="center"><div style={{ flex: 1, minInlineSize: 0 }}><Input type="email" aria-label={`Address ${i + 1}`} placeholder="name@example.com" value={mail} onChange={(next) => put(i, { mail: next })} /></div><div style={{ inlineSize: 100 }}><NativeSelect aria-label={`Role ${i + 1}`} items={ROLES} value={role} onChange={(next) => put(i, { role: next })} /></div></Stack>)}<Stack direction="row"><Button size="sm" onPress={() => setPeople([...people, { mail: '', role: 'member' }])}>One more</Button></Stack></Stack>
      <Stack direction="row" gap={3} align="center" justify="end"><Text role="status" size="sm" tone={leads ? 'muted' : 'danger'} style={{ marginInlineEnd: 'auto' }}>{leads ? `${good.length} of ${people.length} filled in` : 'Somebody has to lead'}</Text><Button type="submit" variant="primary" disabled={!leads}>Make the team</Button></Stack>
    </Stack></Form>
  );
}
