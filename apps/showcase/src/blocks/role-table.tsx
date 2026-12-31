/** The people of a workspace: change a role in the row, invite again, or take someone out. The last owner stays. */
import { Avatar, Badge, Button, DropdownMenu, SearchInput, Select, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = [{ name: 'Hana Seo', mail: 'hana@example.com', role: 'owner', seen: 'Now' }, { name: 'Ola Berg', mail: 'ola@example.com', role: 'lead', seen: 'Yesterday' }, { name: 'Kenji Arai', mail: 'kenji@example.com', role: 'member', seen: '3 days ago' }, { name: 'Ines Moreau', mail: 'ines@example.com', role: 'member', seen: '' }];
const ROLES = [{ value: 'owner', label: 'Owner' }, { value: 'lead', label: 'Lead' }, { value: 'member', label: 'Member' }];

export default function RoleTable() {
  const [people, setPeople] = useState(FIRST);
  const [word, setWord] = useState('');
  const owners = people.filter(({ role }) => role === 'owner').length;
  const shown = people.filter(({ name, mail }) => `${name} ${mail}`.toLowerCase().includes(word.trim().toLowerCase()));
  const remove = (name: string) => {
    setPeople(people.filter((one) => one.name !== name));
    toast(`${name} is out`, { action: { label: 'Undo', onPress: () => setPeople(people) } });
  };
  return (
    <Stack gap={3}>
      <Stack direction="row" gap={3} align="center" wrap><div style={{ inlineSize: 240 }}><SearchInput aria-label="Search people" placeholder="Name or email" value={word} onChange={setWord} /></div><Text tone="muted" size="sm" role="status">{shown.length} of {people.length}</Text></Stack>
      <TableScroll label="People"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>Person</TableHead><TableHead>Role</TableHead><TableHead>Last here</TableHead><TableHead align="end">Action</TableHead></TableRow></TableHeader>
        <TableBody>{shown.map(({ name, mail, role, seen }) => {
          const last = role === 'owner' && owners === 1;
          return <TableRow key={name}><TableCell><Stack direction="row" gap={3} align="center"><Avatar name={name} size="sm" decorative /><Stack gap={0}>{name}<Text size="sm" tone="muted">{mail}</Text></Stack></Stack></TableCell><TableCell><Select aria-label={`Role of ${name}`} size="sm" items={ROLES} disabled={last} value={role} onChange={(next) => next && setPeople(people.map((one) => (one.name === name ? { ...one, role: next } : one)))} /></TableCell><TableCell>{seen ? seen : <Badge size="sm" tone="warning">Invited</Badge>}</TableCell><TableCell align="end"><DropdownMenu align="end" items={[...(seen ? [] : [{ value: 'again', label: 'Invite again' }]), { value: 'out', label: 'Take out', tone: 'danger', disabled: last }]} onSelect={(what) => (what === 'out' ? remove(name) : void toast.success(`${mail} has a new invitation`))} trigger={<Button size="sm" aria-label={`More for ${name}`}>More</Button>} /></TableCell></TableRow>;
        })}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
