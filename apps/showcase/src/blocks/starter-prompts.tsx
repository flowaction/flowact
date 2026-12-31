/** An empty talk with an assistant: questions that fit, by what you want to do. */
import { Bubble, Button, Heading, Message, MessageContent, PromptInput, Stack, ToggleGroup, Trace, TraceStep } from '@flowact/ui-react';
import { useState } from 'react';

const KINDS = { Plan: ['Which task can wait?', 'What if the glass is a week late?', 'Who has too much in February?'], Write: ['A letter to Clara about the delay', 'The minutes of Monday', 'An offer for three panes'], Count: ['What has the glass cost so far?', 'Hours of each person in January', 'Orders that are not paid'] } as const;

export default function StarterPrompts() {
  const [kind, setKind] = useState<keyof typeof KINDS>('Plan');
  const [text, setText] = useState('');
  const [asked, setAsked] = useState<string>();
  if (asked) return <Stack gap={4} style={{ maxInlineSize: 600, marginInline: 'auto' }}><Message side="end"><MessageContent><Bubble variant="primary">{asked}</Bubble></MessageContent></Message><Trace><TraceStep label="Read the plan" state="running" /></Trace><Stack direction="row"><Button size="sm" onPress={() => (setAsked(undefined), setText(''))}>New talk</Button></Stack></Stack>;
  return (
    <Stack gap={4} style={{ maxInlineSize: 600, marginInline: 'auto' }}>
      <Heading as="h3" size={2} style={{ textAlign: 'center' }}>What can I do for you, Hana?</Heading>
      <PromptInput label="Your question" placeholder="Ask anything about the project" value={text} onChange={setText} onSubmit={({ text: is }) => setAsked(is)} />
      <Stack align="center"><ToggleGroup label="What for" size="sm" items={Object.keys(KINDS).map((value) => ({ value, label: value }))} value={[kind]} onChange={([next]) => next && setKind(next as keyof typeof KINDS)} variant="segmented" emptiable={false} /></Stack>
      <Stack gap={2}>{KINDS[kind].map((one) => <Button key={one} variant="outline" style={{ justifyContent: 'start' }} onPress={() => setText(one)}>{one}</Button>)}</Stack>
    </Stack>
  );
}
