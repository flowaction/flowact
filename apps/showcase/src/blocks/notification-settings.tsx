/** What you hear about, and where. A switch takes effect at once, and all of a kind can be silenced. */
import { Heading, Select, Stack, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableScroll, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const WHAT = [['given', 'A task is given to me'], ['late', 'A task of mine is late'], ['comment', 'Someone answers me'], ['report', 'The report of the week']] as const;
const WHERE = ['Email', 'App'] as const;
const OFTEN = [{ value: 'now', label: 'At once' }, { value: 'hour', label: 'Every hour' }, { value: 'day', label: 'Once a day' }];

export default function NotificationSettings() {
  const [on, setOn] = useState<readonly string[]>(['given Email', 'given App', 'late Email', 'late App', 'comment App', 'report Email']);
  const [quiet, setQuiet] = useState(false);
  const flip = (key: string) => (setOn(on.includes(key) ? on.filter((one) => one !== key) : [...on, key]), toast('Saved', { id: 'news' }));
  return (
    <Stack gap={5} style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      <Stack direction="row" justify="between" align="center" gap={3} wrap><Stack gap={1}><Heading as="h3" size={3}>Notifications</Heading><Text tone="muted" size="sm">{quiet ? 'You hear nothing until you turn this off.' : 'Changes are saved as you make them.'}</Text></Stack><Switch label="Quiet" checked={quiet} onChange={setQuiet} /></Stack>
      <TableScroll label="Notifications"><Table>
        <TableHeader><TableRow><TableHead>What</TableHead>{WHERE.map((where) => <TableHead key={where}>{where}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{WHAT.map(([key, text]) => <TableRow key={key}><TableCell>{text}</TableCell>{WHERE.map((where) => <TableCell key={where}><Switch aria-label={`${text}, ${where}`} disabled={quiet} checked={!quiet && on.includes(`${key} ${where}`)} onChange={() => flip(`${key} ${where}`)} /></TableCell>)}</TableRow>)}</TableBody>
      </Table></TableScroll>
      <Stack direction="row" justify="between" align="center" gap={3} wrap><Text>Send emails</Text><Select aria-label="Send emails" items={OFTEN} defaultValue="hour" disabled={quiet} /></Stack>
    </Stack>
  );
}
