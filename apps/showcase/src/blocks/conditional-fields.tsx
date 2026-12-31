/** Each answer decides what is asked next. What does not apply is not there. */
import { Alert, AlertDescription, AlertTitle, Button, DatePicker, Empty, EmptyActions, EmptyTitle, Field, Form, Input, RadioGroup, Select, Stack, Switch, Textarea } from '@flowact/ui-react';
import { useState } from 'react';

const KINDS = [{ value: 'repair', label: 'Something is broken' }, { value: 'visit', label: 'I want a visit' }, { value: 'bill', label: 'A question about a bill' }];
const PARTS = ['Window', 'Door', 'Heating', 'Light'].map((value) => ({ value, label: value }));

export default function ConditionalFields() {
  const [kind, setKind] = useState('repair');
  const [part, setPart] = useState<string | null>(null);
  const [danger, setDanger] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  if (sent) return <Empty style={{ marginInline: 'auto' }}><EmptyTitle>{danger && kind === 'repair' ? 'We call you in ten minutes' : 'We answer today'}</EmptyTitle><EmptyActions><Button onPress={() => setSent(false)}>Ask something else</Button></EmptyActions></Empty>;
  return (
    <Form style={{ maxInlineSize: 520, marginInline: 'auto' }} onSubmit={() => setSent(true)}>
      <Stack gap={4}>
        <RadioGroup label="What is it about?" items={KINDS} value={kind} onChange={setKind} />
        {kind === 'repair' && <><Field label="What is broken?" required><Select items={PARTS} placeholder="Choose one" value={part} onChange={setPart} /></Field><Switch label="Somebody could get hurt" checked={danger} onChange={setDanger} />{danger && <Alert tone="warning"><AlertTitle>Keep people away from it</AlertTitle><AlertDescription>Leave a number, and we call you first.</AlertDescription></Alert>}</>}
        {kind === 'repair' && danger && <Field label="Your number" name="phone" required><Input type="tel" autoComplete="tel" /></Field>}
        {kind === 'visit' && <Field label="Which day suits you?" required><DatePicker min="2027-01-19" value={day} onChange={setDay} /></Field>}
        {kind === 'bill' && <Field label="Number of the bill" name="bill" required description="At the top right, like 2027-014"><Input /></Field>}
        <Field label="Anything else?" name="more"><Textarea rows={2} /></Field>
        <Stack direction="row" justify="end"><Button type="submit" variant="primary">Send</Button></Stack>
      </Stack>
    </Form>
  );
}
