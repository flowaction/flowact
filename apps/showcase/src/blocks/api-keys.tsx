/** Keys for other programs: made with a name, shown once, and taken away with a question first. */
import { Alert, AlertDescription, AlertTitle, AlertDialog, Badge, Button, CopyButton, Dialog, Field, Form, Input, Select, Stack, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text } from '@flowact/ui-react';
import { useState } from 'react';

const RIGHTS = [{ value: 'Read', label: 'Read' }, { value: 'Read and write', label: 'Read and write' }];
const FIRST = [{ name: 'Nightly export', end: 'k31f', right: 'Read', used: 'Today' }, { name: 'Shop', end: '9ab2', right: 'Read and write', used: '2 hours ago' }, { name: 'Old website', end: '77c0', right: 'Read', used: 'In June' }];

export default function ApiKeys() {
  const [keys, setKeys] = useState(FIRST);
  const [open, setOpen] = useState(false);
  const [made, setMade] = useState<string>();
  const make = ({ name, right }: { name?: unknown; right?: unknown }) => {
    const end = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
    setKeys([{ name: String(name), end, right: String(right), used: 'Never' }, ...keys]);
    setMade(`example_only_${end}`);
    setOpen(false);
  };
  return (
    <Stack gap={4}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Text tone="muted">A key acts in your name. Give each program its own.</Text>
        <Dialog title="New key" size="sm" open={open} onOpenChange={setOpen} trigger={<Button variant="primary">New key</Button>}><Form onSubmit={make}><Stack gap={4}><Field label="What is it for?" name="name" required><Input /></Field><Field label="What may it do?" name="right"><Select items={RIGHTS} defaultValue="Read" /></Field><Button type="submit" variant="primary">Make the key</Button></Stack></Form></Dialog>
      </Stack>
      {made && <Alert tone="success"><AlertTitle>Copy it now. You will not see it again.</AlertTitle><AlertDescription><Stack direction="row" gap={2} align="center" wrap><code>{made}</code><CopyButton value={made} size="sm" /><Button size="sm" onPress={() => setMade(undefined)}>I have it</Button></Stack></AlertDescription></Alert>}
      <TableScroll label="Keys"><Table style={{ whiteSpace: 'nowrap' }}>
        <TableHeader><TableRow><TableHead>For</TableHead><TableHead>Ends with</TableHead><TableHead>May</TableHead><TableHead>Last used</TableHead><TableHead align="end">Action</TableHead></TableRow></TableHeader>
        <TableBody>{keys.map((key) => <TableRow key={key.end}><TableCell>{key.name}</TableCell><TableCell><code>{key.end}</code></TableCell><TableCell>{key.right}</TableCell><TableCell>{key.used === 'In June' ? <Badge size="sm" tone="warning">In June</Badge> : key.used}</TableCell><TableCell align="end"><AlertDialog title={`Take away the key of ${key.name}?`} description="The program stops working at once." tone="danger" onConfirm={() => setKeys((all) => all.filter((one) => one !== key))} trigger={<Button size="sm" aria-label={`Take away the key of ${key.name}`}>Take away</Button>} /></TableCell></TableRow>)}</TableBody>
      </Table></TableScroll>
    </Stack>
  );
}
