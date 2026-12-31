/** The last look before it goes out: every answer, and a way back to the one that is wrong. */
import { Button, Card, CardContent, CardHeader, CardTitle, Checkbox, DataList, DataListItem, DataListLabel, DataListValue, Heading, Input, Separator, Stack, toast } from '@flowact/ui-react';
import { Fragment, useState } from 'react';

const PARTS = [{ name: 'Who', fields: [['name', 'Name', 'Clara Mendes'], ['mail', 'Email', 'clara@example.com']] }, { name: 'Where', fields: [['street', 'Street', 'Rua das Flores 12'], ['city', 'City', 'Lisbon']] }, { name: 'When', fields: [['day', 'Day', 'January 28'], ['time', 'Time', 'In the morning']] }] as const;

export default function ReviewSend() {
  const [said, setSaid] = useState<Readonly<Record<string, string>>>(Object.fromEntries(PARTS.flatMap(({ fields }) => fields.map(([id, , text]) => [id, text]))));
  const [part, setPart] = useState<string>();
  const [ok, setOk] = useState(false);
  const gaps = PARTS.some(({ fields }) => fields.some(([id]) => !said[id]!.trim()));
  return (
    <Card style={{ maxInlineSize: 540, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Is this right?</CardTitle></CardHeader>
      <CardContent>
        <Stack gap={4}>
          {PARTS.map(({ name, fields }) => (
            <Fragment key={name}>
              <Stack gap={3}>
                <Stack direction="row" gap={2} align="center" justify="between"><Heading as="h4" size={4}>{name}</Heading><Button size="sm" variant="ghost" onPress={() => setPart(part === name ? undefined : name)} aria-label={part === name ? `Done with ${name}` : `Change ${name}`}>{part === name ? 'Done' : 'Change'}</Button></Stack>
                <DataList>{fields.map(([id, label]) => <DataListItem key={id}><DataListLabel>{label}</DataListLabel><DataListValue>{part === name ? <Input aria-label={label} size="sm" value={said[id]!} onChange={(text) => setSaid({ ...said, [id]: text })} /> : said[id] || 'Missing'}</DataListValue></DataListItem>)}</DataList>
              </Stack>
              <Separator />
            </Fragment>
          ))}
          <Checkbox label="Everything above is right" checked={ok} onChange={setOk} />
          <Button variant="primary" disabled={!ok || gaps || !!part} onPress={() => void toast.success('Your request is on its way')}>Send the request</Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
