/** Comments under a record, with answers, and a way to close the matter. */
import { Avatar, Badge, Button, Card, CardContent, Heading, PromptInput, Separator, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

interface Said { readonly who: string; readonly when: string; readonly text: string }
const FIRST: readonly Said[] = [{ who: 'Hana Seo', when: 'Yesterday, 09:12', text: 'Can the glass come a week earlier? The crew is free from Monday.' }, { who: 'Kenji Arai', when: 'Yesterday, 11:40', text: 'Porto can send it on Monday, for 180 euros more.' }];

export default function CommentThread() {
  const [said, setSaid] = useState(FIRST);
  const [closed, setClosed] = useState(false);
  return (
    <Card style={{ maxInlineSize: 620, marginInline: 'auto' }}><CardContent>
      <Stack gap={4}>
        <Stack direction="row" gap={2} align="center"><Heading as="h3" size={4} style={{ flex: 1 }}>Delivery of the glass</Heading>{closed && <Badge tone="success">Settled</Badge>}<Button size="sm" onPress={() => setClosed(!closed)}>{closed ? 'Open again' : 'Settle'}</Button></Stack>
        <Stack as="ul" gap={4} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {said.map((one, i) => <Stack as="li" key={i} direction="row" gap={3}><Avatar name={one.who} size="sm" decorative /><Stack gap={1} style={{ minInlineSize: 0 }}><Stack direction="row" gap={2} align="center" wrap><Text as="strong" weight="medium">{one.who}</Text><Text tone="muted" size="sm">{one.when}</Text></Stack><Text>{one.text}</Text></Stack></Stack>)}
        </Stack>
        <Separator />
        {closed ? <Text tone="muted" size="sm">Open it again to write.</Text> : <PromptInput label="Your answer" placeholder="Write an answer" onSubmit={({ text }) => setSaid([...said, { who: 'You', when: 'Now', text }])} />}
      </Stack>
    </CardContent></Card>
  );
}
