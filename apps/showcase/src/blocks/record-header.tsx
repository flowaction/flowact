/** The top of one record: its name, its state, and the facts people look for first. */
import { AvatarGroup, Badge, Button, Columns, DataList, DataListItem, DataListLabel, DataListValue, Heading, IconButton, Progress, Select, Stack, toast } from '@flowact/ui-react';
import { useState } from 'react';

const STATES = [{ value: 'Planned', label: 'Planned' }, { value: 'Running', label: 'Running' }, { value: 'Done', label: 'Done' }];
const TONE: Readonly<Record<string, 'info' | 'warning' | 'success'>> = { Planned: 'info', Running: 'warning', Done: 'success' };
const FACTS = [['Starts', 'January 21'], ['Ends', 'January 28'], ['Place', 'Lisbon, west side'], ['Waits for', 'Remove old frames']];
const PEOPLE = [{ name: 'Kenji Arai' }, { name: 'Ola Berg' }, { name: 'Hana Seo' }];

export default function RecordHeader() {
  const [status, setStatus] = useState('Running');
  const [follow, setFollow] = useState(false);
  return (
    <Stack gap={5}>
      <Stack direction="row" gap={3} justify="between" align="center" wrap>
        <Stack direction="row" gap={2} align="center" wrap><Heading as="h3" size={2}>Install the glass</Heading><Badge tone={TONE[status]!}>{status}</Badge></Stack>
        <Stack direction="row" gap={2} align="center">
          <AvatarGroup label="People" items={PEOPLE} max={3} size="sm" />
          <IconButton variant="ghost" label={follow ? 'Stop following' : 'Follow'} aria-pressed={follow} onPress={() => (setFollow(!follow), toast(follow ? 'You get no more news' : 'You get news of this task'))}><svg viewBox="0 0 24 24" fill={follow ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2"><path d="M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z" /></svg></IconButton>
          <Select aria-label="State" items={STATES} value={status} onChange={(next) => next && setStatus(next)} />
          <Button variant="primary" onPress={() => void toast('The form opens')}>Edit</Button>
        </Stack>
      </Stack>
      <Progress label="Done" value={status === 'Done' ? 100 : status === 'Planned' ? 0 : 40} showValue />
      <Columns columns={{ base: 1, sm: 2, md: 4 }} gap={4}>{FACTS.map(([label, value]) => <DataList key={label} orientation="vertical"><DataListItem><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem></DataList>)}</Columns>
    </Stack>
  );
}
