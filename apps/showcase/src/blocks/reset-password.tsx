/** Three small steps back into an account: the address, the mail, and a new password. */
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Form, Input, Stack } from '@flowact/ui-react';
import { useState } from 'react';

export default function ResetPassword() {
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [one, setOne] = useState('');
  const [two, setTwo] = useState('');
  const short = one.length > 0 && one.length < 10, differ = two.length > 0 && one !== two;
  return (
    <Card style={{ maxInlineSize: 400, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">{['Forgot your password?', 'Look at your mail', 'A new password', 'That worked'][step]}</CardTitle><CardDescription role="status">{['We send you a link.', `If ${email} has an account, a link is there.`, 'At least 10 characters.', 'You can sign in with it now.'][step]}</CardDescription></CardHeader>
      <CardContent>
        {step === 0 && <Form onSubmit={() => setStep(1)}><Stack gap={4}><Field label="Email" required><Input type="email" autoComplete="email" value={email} onChange={setEmail} /></Field><Button type="submit" variant="primary">Send the link</Button></Stack></Form>}
        {step === 1 && <Stack gap={3}><Button variant="primary" onPress={() => setStep(2)}>Open the link</Button><Button variant="ghost" onPress={() => setStep(0)}>Another address</Button></Stack>}
        {step === 2 && <Form onSubmit={() => { if (one.length >= 10 && one === two) setStep(3); }}><Stack gap={4}><Field label="New password" required error={short ? `${10 - one.length} more characters` : undefined}><Input type="password" autoComplete="new-password" value={one} onChange={setOne} /></Field><Field label="Once more" required error={differ ? 'The two are not the same' : undefined}><Input type="password" autoComplete="new-password" value={two} onChange={setTwo} /></Field><Button type="submit" variant="primary">Keep it</Button></Stack></Form>}
        {step === 3 && <Button variant="primary" onPress={() => (setStep(0), setOne(''), setTwo(''))}>Sign in</Button>}
      </CardContent>
    </Card>
  );
}
