/** Work that takes minutes: how far, how long still, what it does now, and a way to leave it. */
import { Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Progress, ProgressCircle, Stack, Text, Trace, TraceStep } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

const STEPS = ['Read the file', 'Check 2,400 rows', 'Look for doubles', 'Write the customers'];

export default function LongJob() {
  const [done, setDone] = useState(8);
  const [status, setStatus] = useState<'runs' | 'stopped' | 'away'>('runs');
  const over = done >= 100;
  // Stands in for the news from your server.
  useEffect(() => {
    if (status === 'stopped' || over) return;
    const timer = setTimeout(() => setDone(Math.min(100, done + 4)), 500);
    return () => clearTimeout(timer);
  }, [done, status, over]);
  const at = Math.min(STEPS.length - 1, Math.floor(done / 25)), left = Math.ceil((100 - done) / 8);
  const again = () => (setDone(0), setStatus('runs'));
  if (status === 'away' && !over) return <Stack direction="row" gap={3} align="center" style={{ maxInlineSize: 520, marginInline: 'auto', padding: 12, border: '1px solid var(--fs-border)', borderRadius: 8 }}><ProgressCircle label="Import of the customers" size="sm" value={done} /><Text style={{ flex: 1 }}>Importing, {done}%</Text><Button size="sm" onPress={() => setStatus('runs')}>Show it</Button></Stack>;
  return (
    <Card style={{ maxInlineSize: 520, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Import of the customers</CardTitle><CardDescription role="status">{over ? '2,388 are in, 12 were there already' : status === 'stopped' ? 'Stopped. Nothing was changed.' : `About ${left} ${left === 1 ? 'second' : 'seconds'} left`}</CardDescription></CardHeader>
      <CardContent><Stack gap={4}><Progress label="How far it is" value={done} showValue tone={over ? 'success' : status === 'stopped' ? 'danger' : 'primary'} /><Trace>{STEPS.map((label, i) => <TraceStep key={label} label={label} state={over || i < at ? 'done' : i > at || status === 'stopped' ? 'pending' : 'running'} />)}</Trace></Stack></CardContent>
      <CardFooter style={{ gap: 8, justifyContent: 'flex-end' }}>{over || status === 'stopped' ? <Button onPress={again}>Run it again</Button> : <><Button variant="ghost" onPress={() => setStatus('stopped')}>Stop</Button><Button onPress={() => setStatus('away')}>Go on in the background</Button></>}</CardFooter>
    </Card>
  );
}
