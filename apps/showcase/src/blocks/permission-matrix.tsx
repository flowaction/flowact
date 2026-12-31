/** What each role may do, as boxes. Turning on a right that needs another turns on both. */
import { Badge, Button, Checkbox, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const ROLES = ['Owner', 'Lead', 'Member', 'Guest'];
const RIGHTS = [{ id: 'read', name: 'See the plan' }, { id: 'write', name: 'Change tasks', needs: 'read' }, { id: 'people', name: 'Give work to people', needs: 'write' }, { id: 'delete', name: 'Delete a project', needs: 'write' }];
const FIRST: Readonly<Record<string, readonly string[]>> = { Owner: RIGHTS.map(({ id }) => id), Lead: ['read', 'write', 'people'], Member: ['read', 'write'], Guest: ['read'] };
const needed = (id: string): string[] => { const up = RIGHTS.find((one) => one.id === id)?.needs; return up ? [up, ...needed(up)] : []; };

export default function PermissionMatrix() {
  const [may, setMay] = useState(FIRST);
  const [saved, setSaved] = useState(FIRST);
  const turn = (role: string, id: string, on: boolean) => setMay({ ...may, [role]: on ? [...new Set([...may[role]!, id, ...needed(id)])] : may[role]!.filter((one) => one !== id && !needed(one).includes(id)) });
  const count = ROLES.reduce((sum, role) => sum + RIGHTS.filter(({ id }) => may[role]!.includes(id) !== saved[role]!.includes(id)).length, 0);
  return (
    <Stack gap={3}>
      <TableScroll label="Rights of each role"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>Right</TableHead>{ROLES.map((role) => <TableHead key={role} align="center">{role}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{RIGHTS.map(({ id, name }) => <TableRow key={id}><TableCell>{name}</TableCell>{ROLES.map((role) => <TableCell key={role} align="center"><Checkbox aria-label={`${role}: ${name}`} checked={may[role]!.includes(id)} disabled={role === 'Owner'} onChange={(on) => turn(role, id, on)} /></TableCell>)}</TableRow>)}</TableBody>
      </Table></TableScroll>
      <Stack direction="row" gap={2} align="center" justify="between" wrap><Text tone="muted" size="sm">An owner can always do everything.</Text><Stack direction="row" gap={2} align="center">{count > 0 && <Badge tone="warning" role="status">{count} changed</Badge>}<Button disabled={!count} onPress={() => setMay(saved)}>Undo</Button><Button variant="primary" disabled={!count} onPress={() => (setSaved(may), toast.success('Rights saved'))}>Save</Button></Stack></Stack>
    </Stack>
  );
}
