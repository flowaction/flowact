/** How the account is kept safe: a second step, and every device that is signed in. */
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, CopyButton, Dialog, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, OtpInput, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const DEVICES = [{ id: 1, name: 'Laptop, Lisbon', when: 'This device', here: true }, { id: 2, name: 'Phone, Lisbon', when: 'An hour ago', here: false }, { id: 3, name: 'Tablet, Porto', when: '12 days ago', here: false }];

export default function SecuritySettings() {
  const [second, setSecond] = useState(false);
  const [asking, setAsking] = useState(false);
  const [devices, setDevices] = useState(DEVICES);
  const [wrong, setWrong] = useState(false);
  return (
    <Stack gap={5} style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      <Card><CardHeader><CardTitle as="h3">A second step</CardTitle><CardDescription>A code from your phone, besides the password.</CardDescription></CardHeader><CardContent><Stack direction="row" gap={3} align="center" justify="between" wrap><Badge role="status" tone={second ? 'success' : 'warning'}>{second ? 'On' : 'Off'}</Badge>
        <Dialog title="Turn on the second step" size="sm" open={asking} onOpenChange={(open) => (setAsking(open), setWrong(false))} trigger={<Button variant={second ? 'outline' : 'primary'} onPress={() => second && setSecond(false)}>{second ? 'Turn it off' : 'Turn it on'}</Button>}>
          <Stack gap={4}><Text>Write this key in the app on your phone, then the six digits it shows.</Text><Stack direction="row" gap={2} align="center"><Text weight="medium">K7QP 2M4X 9TBD</Text><CopyButton value="K7QP2M4X9TBD" size="sm" /></Stack><OtpInput aria-label="Six digits" length={6} invalid={wrong} onComplete={(code) => (code === '123456' ? (setSecond(true), setAsking(false)) : setWrong(true))} /><Text size="sm" role="status" tone={wrong ? 'danger' : 'muted'}>{wrong ? 'That is not the code. Look at the app again.' : 'Here, 123456 works.'}</Text></Stack>
        </Dialog></Stack></CardContent></Card>
      <Card><CardHeader><CardTitle as="h3">Where you are signed in</CardTitle></CardHeader><CardContent><Stack gap={3}>
        <ItemList divided>{devices.map(({ id, name, when, here }) => <li key={id}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{when}</ItemDescription></ItemContent>{!here && <ItemActions><Button size="sm" aria-label={`Sign out: ${name}`} onPress={() => setDevices(devices.filter((one) => one.id !== id))}>Sign out</Button></ItemActions>}</Item></li>)}</ItemList>
        <Button disabled={devices.length < 2} onPress={() => setDevices(devices.filter(({ here }) => here))}>Sign out everywhere else</Button>
      </Stack></CardContent></Card>
    </Stack>
  );
}
