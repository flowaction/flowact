/** A new account in one card: what is needed, and what happens after. */
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, Empty, EmptyActions, EmptyDescription, EmptyTitle, Field, Form, Input, Stack, toast } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

const strong = (is: string) => is.length >= 10;

export default function SignUp() {
  const [email, setEmail] = useState('');
  const [word, setWord] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const taken = email.trim().toLowerCase() === 'hana@example.com';
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => (setBusy(false), setSent(true)), 900);
    return () => clearTimeout(timer);
  }, [busy]);
  return (
    <Card style={{ maxInlineSize: 400, marginInline: 'auto' }}>
      {sent ? <CardContent><Empty style={{ marginInline: 'auto' }}><EmptyTitle>Look at your mail</EmptyTitle><EmptyDescription>We wrote to {email}. The link works for one hour.</EmptyDescription><EmptyActions><Button onPress={() => void toast('Sent again')}>Send it again</Button><Button variant="ghost" onPress={() => setSent(false)}>Another address</Button></EmptyActions></Empty></CardContent> : <>
        <CardHeader><CardTitle as="h3">Make an account</CardTitle><CardDescription>Free for thirty days. No card needed.</CardDescription></CardHeader>
        <CardContent><Form onSubmit={() => setBusy(!taken && strong(word))}><Stack gap={4}>
          <Field label="Your name" name="name" required><Input autoComplete="name" /></Field>
          <Field label="Email" required error={taken ? 'This address has an account. Sign in instead.' : undefined}><Input type="email" autoComplete="email" value={email} onChange={setEmail} /></Field>
          <Field label="Password" required error={word && !strong(word) ? `${10 - word.length} more characters` : undefined} description="At least 10 characters"><Input type="password" autoComplete="new-password" value={word} onChange={setWord} /></Field>
          <Checkbox label="I have read the terms" required checked={agreed} onChange={setAgreed} />
          <Button type="submit" variant="primary" loading={busy} disabled={!agreed}>Make the account</Button>
        </Stack></Form></CardContent>
      </>}
    </Card>
  );
}
