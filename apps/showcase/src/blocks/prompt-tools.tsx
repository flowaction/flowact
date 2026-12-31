/** A field for a longer question: what the assistant may look at, how it thinks, and files. */
import { Bubble, Button, DropdownMenu, Heading, Message, MessageContent, MessageFooter, PromptInput, Stack, Text, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';

const LOOKS = [{ value: 'plan', label: 'The plan' }, { value: 'orders', label: 'Orders' }, { value: 'web', label: 'The web' }];
const WAYS = [{ value: 'fast', label: 'Fast' }, { value: 'deep', label: 'Thorough' }];

export default function PromptTools() {
  const [looks, setLooks] = useState<readonly string[]>(['plan']);
  const [way, setWay] = useState('fast');
  const [asked, setAsked] = useState<{ text: string; with: string }>();
  const names = LOOKS.filter(({ value }) => looks.includes(value)).map(({ label }) => label.toLowerCase());
  return (
    <Stack gap={4} style={{ maxInlineSize: 640, marginInline: 'auto' }}>
      {asked ? <Message side="end"><MessageContent><Bubble variant="primary">{asked.text}</Bubble><MessageFooter>{asked.with}</MessageFooter></MessageContent></Message> : <Heading as="h3" size={3} style={{ textAlign: 'center' }}>What do you want to know?</Heading>}
      <PromptInput label="Your question" placeholder="Which task is most likely to be late?" attach minRows={3} onSubmit={({ text, files }) => setAsked({ text, with: [way === 'fast' ? 'Fast' : 'Thorough', names.length ? `looks at ${names.join(' and ')}` : 'looks at nothing', ...(files.length ? [`${files.length} files`] : [])].join(', ') })}>
        <DropdownMenu items={LOOKS.map(({ value, label }) => ({ type: 'checkbox' as const, value, label, checked: looks.includes(value), closeOnSelect: false, onCheckedChange: (on: boolean) => setLooks(on ? [...looks, value] : looks.filter((one) => one !== value)) }))} trigger={<Button size="sm" variant="ghost">Look at {looks.length}</Button>} />
        <ToggleGroup label="How it thinks" size="sm" items={WAYS} value={[way]} onChange={([next]) => next && setWay(next)} variant="segmented" emptiable={false} />
      </PromptInput>
      <Text role="status" size="sm" tone="muted">{names.length ? `It looks at ${names.join(' and ')}.` : 'It answers from what it knows.'}</Text>
    </Stack>
  );
}
