/** Help at the edge of a page: an answer at once, and a person when it is not enough. */
import { Bubble, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Message, MessageContent, MessageHeader, MessageName, MessageScroller, PromptInput, Stack } from '@flowact/ui-react';
import { useState } from 'react';

interface Said { readonly from: 'me' | 'bot' | 'Ines Moreau'; readonly text: string }
const HELLO: readonly Said[] = [{ from: 'bot', text: 'Hello. What is it about?' }];
const ANSWERS: Readonly<Record<string, string>> = { 'My delivery': 'It leaves on Monday and is with you on Tuesday before noon.', 'A bill': 'You find every bill under Account, then Bills.' };

export default function SupportWidget() {
  const [open, setOpen] = useState(true);
  const [said, setSaid] = useState(HELLO);
  const [person, setPerson] = useState(false);
  const ask = (text: string) => setSaid([...said, { from: 'me', text }, person ? { from: 'Ines Moreau', text: 'I am looking at it.' } : { from: 'bot', text: ANSWERS[text] ?? 'I am not sure. Shall I get a person?' }]);
  return (
    <Stack gap={3} align="end" style={{ maxInlineSize: 380, minBlockSize: 460, marginInline: 'auto', justifyContent: 'end' }}>
      {open && <Card style={{ inlineSize: '100%' }}><CardHeader><CardTitle as="h3">{person ? 'Ines Moreau' : 'Help'}</CardTitle><CardDescription>{person ? 'Answers in a minute' : 'Answers at once'}</CardDescription></CardHeader><CardContent><Stack gap={3}>
        <div style={{ display: 'grid', blockSize: 200 }}><MessageScroller messages={{ label: 'What was said' }}>{said.map(({ from, text }, i) => <Message key={i} side={from === 'me' ? 'end' : 'start'}><MessageContent>{from === 'Ines Moreau' && <MessageHeader><MessageName>{from}</MessageName></MessageHeader>}<Bubble {...(from === 'me' && { variant: 'primary' as const })}>{text}</Bubble></MessageContent></Message>)}</MessageScroller></div>
        <Stack direction="row" gap={2} wrap>{Object.keys(ANSWERS).map((text) => <Button key={text} size="xs" onPress={() => ask(text)}>{text}</Button>)}{!person && <Button size="xs" onPress={() => (setPerson(true), setSaid([...said, { from: 'Ines Moreau', text: 'Hello, this is Ines. I have read what you wrote.' }]))}>Get a person</Button>}</Stack>
        <PromptInput label="Your question" placeholder="Write a message" onSubmit={({ text }) => ask(text)} />
      </Stack></CardContent></Card>}
      <Button variant="primary" aria-expanded={open} onPress={() => setOpen(!open)}>{open ? 'Close the help' : 'Help'}</Button>
    </Stack>
  );
}
