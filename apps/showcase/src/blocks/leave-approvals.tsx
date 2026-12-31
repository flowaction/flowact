/** Requests that wait for you: say yes, or no with a reason. */
import { Avatar, Badge, Button, Dialog, Empty, EmptyActions, EmptyTitle, Field, Form, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Stack, Tabs, Textarea, toast } from '@flowact/ui-react';
import { useState } from 'react';

interface Ask { readonly who: string; readonly days: string; readonly note: string; readonly said?: 'yes' | 'no'; readonly why?: string }
const FIRST: readonly Ask[] = [{ who: 'Ola Berg', days: 'February 8 to 12', note: 'Nobody else is away' }, { who: 'Ruth Okafor', days: 'February 11 to 19', note: 'Ola is away for two of the days' }, { who: 'Kenji Arai', days: 'January 28', note: 'The glass is due that day' }];

export default function LeaveApprovals() {
  const [asks, setAsks] = useState(FIRST);
  const [tab, setTab] = useState('open');
  const [no, setNo] = useState<string>();
  const say = (who: string, said: 'yes' | 'no', why?: string) => {
    setAsks(asks.map((one) => (one.who === who ? { ...one, said, ...(why && { why }) } : one)));
    toast(`${who} gets your answer`, { action: { label: 'Undo', onPress: () => setAsks(asks) } });
  };
  const shown = asks.filter((one) => (tab === 'open' ? !one.said : one.said));
  return (
    <Stack gap={3}>
      <Tabs label="Requests" items={[{ value: 'open', label: 'Waiting', count: asks.filter((one) => !one.said).length }, { value: 'done', label: 'Answered', count: asks.filter((one) => one.said).length }]} value={tab} onChange={setTab} />
      {shown.length ? (
        <ItemList divided>{shown.map((one) => (
          <li key={one.who}><Item style={{ flexWrap: 'wrap' }}><ItemMedia><Avatar name={one.who} decorative /></ItemMedia><ItemContent style={{ flex: '1 1 180px' }}><ItemTitle>{one.who}, {one.days}</ItemTitle><ItemDescription>{one.why ?? one.note}</ItemDescription></ItemContent><ItemActions>{one.said ? <Badge tone={one.said === 'yes' ? 'success' : 'danger'}>{one.said === 'yes' ? 'Approved' : 'Refused'}</Badge> : <><Button size="sm" variant="primary" onPress={() => say(one.who, 'yes')} aria-label={`Approve ${one.who}`}>Approve</Button><Button size="sm" onPress={() => setNo(one.who)} aria-label={`Refuse ${one.who}`}>Refuse</Button></>}</ItemActions></Item></li>
        ))}</ItemList>
      ) : <Empty style={{ marginInline: 'auto' }}><EmptyTitle>{tab === 'open' ? 'Nothing waits for you' : 'No answers yet'}</EmptyTitle><EmptyActions><Button onPress={() => (setAsks(FIRST), setTab('open'))}>Start again</Button></EmptyActions></Empty>}
      <Dialog title={`Refuse ${no ?? ''}?`} size="sm" open={!!no} onOpenChange={(open) => !open && setNo(undefined)}>
        <Form onSubmit={({ why }) => (say(no!, 'no', String(why)), setNo(undefined))}><Stack gap={4}><Field label="Reason" name="why" required description="They read this word for word."><Textarea rows={3} /></Field><Button type="submit" variant="primary" tone="danger">Refuse</Button></Stack></Form>
      </Dialog>
    </Stack>
  );
}
