/** Six digits from an email: a wrong code says so, and a new one can be sent after a while. */
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, OtpInput, Stack, Text } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

const RIGHT = '482917';

export default function VerificationCode() {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'open' | 'wrong' | 'in'>('open');
  const [wait, setWait] = useState(20);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const check = (typed: string) => setStatus(typed === RIGHT ? 'in' : 'wrong');
  return (
    <Card style={{ maxInlineSize: 400, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">{status === 'in' ? 'You are in' : 'Check your email'}</CardTitle><CardDescription>{status === 'in' ? 'This device stays signed in for 30 days.' : `We sent six digits to clara@example.com. Here they are ${RIGHT}.`}</CardDescription></CardHeader>
      <CardContent>
        {status === 'in' ? <Button onPress={() => (setStatus('open'), setCode(''))}>Start again</Button> : (
          <Stack gap={4}>
            <OtpInput aria-label="Code from the email" groups={[3, 3]} length={6} value={code} onChange={(next) => (setCode(next), setStatus('open'))} onComplete={check} invalid={status === 'wrong'} />
            {status === 'wrong' && <Text tone="danger" size="sm" role="alert">That code is not right. Look for the newest email.</Text>}
            <Stack direction="row" gap={2} align="center" wrap><Button size="sm" disabled={wait > 0} onPress={() => (setWait(20), setCode(''), setStatus('open'))}>Send a new code</Button>{wait > 0 && <Text tone="muted" size="sm">in {wait} seconds</Text>}</Stack>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
