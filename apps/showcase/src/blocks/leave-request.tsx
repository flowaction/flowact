/** Ask for days off, and see at once who else is away and how many days are left. */
import { Alert, AlertDescription, AlertTitle, Avatar, Button, Card, CardContent, CardHeader, CardTitle, DatePicker, Field, FieldGroup, Form, Select, Stack, Text, Textarea, toast, type DateRange } from '@flowact/ui-react';
import { useState } from 'react';

const LEFT = 12;
const DAY = 86_400_000;
const AWAY = [{ who: 'Ola Berg', start: '2027-02-08', end: '2027-02-12' }, { who: 'Ruth Okafor', start: '2027-02-11', end: '2027-02-19' }];
const KINDS = [{ value: 'holiday', label: 'Holiday' }, { value: 'family', label: 'Family' }, { value: 'other', label: 'Something else' }];
const workdays = (range: DateRange | null) => {
  if (!range?.start || !range.end) return 0;
  let days = 0;
  for (let at = Date.parse(range.start); at <= Date.parse(range.end); at += DAY) if (new Date(at).getUTCDay() % 6) days++;
  return days;
};

export default function LeaveRequest() {
  const [range, setRange] = useState<DateRange | null>({ start: '2027-02-10', end: '2027-02-12' });
  const days = workdays(range);
  const also = AWAY.filter((one) => range?.start && range.end && one.start <= range.end && one.end >= range.start);
  return (
    <Card style={{ maxInlineSize: 520, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Ask for days off</CardTitle></CardHeader>
      <CardContent>
        <Form onSubmit={() => void toast.success(`Hana has your request for ${days} days`)}>
          <FieldGroup>
            <Field label="Days" name="days" required><DatePicker range min="2027-01-20" value={range} onChange={setRange} /></Field>
            <Text size="sm" tone="muted" role="status">{days ? `${days} working days. ${LEFT - days} of ${LEFT} are left after that.` : 'Choose the first and the last day.'}</Text>
            {also.length > 0 && <Alert tone="warning"><AlertTitle>{also.length === 1 ? 'One other person is' : `${also.length} others are`} away then</AlertTitle><AlertDescription><Stack direction="row" gap={3} wrap>{also.map(({ who }) => <Stack key={who} direction="row" gap={1} align="center"><Avatar name={who} size="xs" decorative />{who}</Stack>)}</Stack></AlertDescription></Alert>}
            <Field label="Kind" name="kind"><Select items={KINDS} defaultValue="holiday" /></Field>
            <Field label="A word for Hana" name="note"><Textarea rows={2} /></Field>
            <Button type="submit" variant="primary" disabled={!days || days > LEFT}>Ask</Button>
          </FieldGroup>
        </Form>
      </CardContent>
    </Card>
  );
}
