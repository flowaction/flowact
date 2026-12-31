/** The address decides how somebody signs in: by the door of the company, a link, or a password. */
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Form, Input, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

/** Your server knows which company has a door of its own. */
const DOORS: Readonly<Record<string, string>> = { 'portoglass.example': 'Porto Glass', 'city.example': 'City of Lisbon' };

export default function SsoChoice() {
  const [email, setEmail] = useState('kenji@portoglass.example');
  const [asked, setAsked] = useState(false);
  const [way, setWay] = useState<string>();
  const door = DOORS[email.split('@')[1]?.toLowerCase() ?? ''];
  const back = () => (setAsked(false), setWay(undefined));
  return (
    <Card style={{ maxInlineSize: 400, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Sign in</CardTitle><CardDescription>{asked ? email : 'Start with your address at work.'}</CardDescription></CardHeader>
      <CardContent>{!asked ? <Form onSubmit={() => setAsked(true)}><Stack gap={4}><Field label="Email" required><Input type="email" autoComplete="email" value={email} onChange={setEmail} /></Field><Button type="submit" variant="primary">Next</Button></Stack></Form> : <Stack gap={3}>
        {way ? <Text role="status">{way}</Text> : door ? <><Text>{door} signs its people in by itself.</Text><Button variant="primary" onPress={() => setWay(`On to the door of ${door}`)}>Go on with {door}</Button></> : <><Button variant="primary" onPress={() => setWay('Look at your mail')}>Send me a link</Button><Button onPress={() => setWay('Now your password')}>Use my password</Button></>}
        <Button variant="ghost" onPress={back}>Another address</Button>
      </Stack>}</CardContent>
    </Card>
  );
}
