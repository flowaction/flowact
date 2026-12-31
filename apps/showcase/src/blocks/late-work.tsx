/** What is late, by how much, and one press to ask or to give it a new day. */
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DropdownMenu, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle } from '@flowact/ui-react';
import { useState } from 'react';

const LATE = [{ id: 1, name: 'Old mill valves', who: 'Ruth Okafor', days: 9 }, { id: 2, name: 'Pier 3 drawings', who: 'Ola Berg', days: 4 }, { id: 3, name: 'Order the door', who: 'Kenji Arai', days: 2 }, { id: 4, name: 'Send the permit', who: 'Hana Seo', days: 1 }];

export default function LateWork() {
  const [asked, setAsked] = useState<readonly number[]>([]);
  const [moved, setMoved] = useState<Readonly<Record<number, string>>>({});
  const left = LATE.filter(({ id }) => !moved[id]);
  return (
    <Card style={{ maxInlineSize: 680, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Late work</CardTitle><CardDescription role="status">{left.length ? `${left.length} tasks, ${left.reduce((sum, one) => sum + one.days, 0)} days in all` : 'Nothing is late'}</CardDescription></CardHeader>
      <CardContent><ItemList divided>{LATE.map(({ id, name, who, days }) => (
        <li key={id}><Item size="sm" style={{ flexWrap: 'wrap' }}><ItemContent style={{ flex: '1 1 180px' }}><ItemTitle>{name}</ItemTitle><ItemDescription>{who}</ItemDescription></ItemContent>
          <ItemActions>{moved[id] ? <Badge tone="success">New day: {moved[id]}</Badge> : <><Badge tone={days > 3 ? 'danger' : 'warning'}>{days} {days === 1 ? 'day' : 'days'}</Badge><Button size="sm" disabled={asked.includes(id)} aria-label={`${asked.includes(id) ? 'Asked' : 'Ask'}: ${who} about ${name}`} onPress={() => setAsked([...asked, id])}>{asked.includes(id) ? 'Asked' : 'Ask'}</Button><DropdownMenu align="end" items={['Tomorrow', 'Friday', 'Next Monday'].map((label) => ({ value: label, label }))} onSelect={(to) => setMoved({ ...moved, [id]: to })} trigger={<Button size="sm" aria-label={`New day for ${name}`}>New day</Button>} /></>}</ItemActions></Item></li>
      ))}</ItemList></CardContent>
    </Card>
  );
}
