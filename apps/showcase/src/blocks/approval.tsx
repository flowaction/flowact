/** An assistant wants to do something. You see what changes, and it waits for your word. */
import { Badge, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, DataList, DataListItem, DataListLabel, DataListValue, Stack, Text, VisuallyHidden } from '@flowact/ui-react';
import { useState } from 'react';

const CHANGES = [['Supplier', 'Lyon', 'Porto'], ['Delivery', 'January 22', 'January 18'], ['Price', '1,640 euros', '1,820 euros']] as const;

export default function Approval() {
  const [said, setSaid] = useState<'yes' | 'no'>();
  return (
    <Card style={{ maxInlineSize: 520, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Order the glass from Porto?</CardTitle><CardDescription>The assistant found an earlier delivery. Nothing is ordered yet.</CardDescription></CardHeader>
      <CardContent><DataList divided>{CHANGES.map(([label, from, to]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue><Stack direction="row" gap={2} wrap><Text as="s" tone="muted"><VisuallyHidden>Was </VisuallyHidden>{from}</Text><Text weight="medium"><VisuallyHidden>Becomes </VisuallyHidden>{to}</Text></Stack></DataListValue></DataListItem>)}</DataList></CardContent>
      <CardFooter role="status" style={{ gap: 8 }}>
        {said ? <><Badge tone={said === 'yes' ? 'success' : 'info'}>{said === 'yes' ? 'Ordered' : 'Not ordered'}</Badge><Button variant="ghost" onPress={() => setSaid(undefined)}>Ask me again</Button></> : <><Button variant="primary" onPress={() => setSaid('yes')}>Order it</Button><Button onPress={() => setSaid('no')}>Keep Lyon</Button></>}
      </CardFooter>
    </Card>
  );
}
