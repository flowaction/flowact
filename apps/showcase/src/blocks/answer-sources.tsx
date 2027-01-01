/** An answer with a number at every claim. The number opens the place it comes from. */
import { Badge, Bubble, Button, Card, CardContent, CopyButton, Item, ItemContent, ItemDescription, ItemList, ItemMedia, ItemTitle, Message, MessageContent, Popover, Stack, Text, toast, ToggleGroup } from '@flowact/ui-react';
import { useState } from 'react';

const SOURCES = [{ title: 'Offer Porto.pdf, page 2', text: 'Delivery on Monday is possible for a further 180 euros.' }, { title: 'Plan, Install the glass', text: 'January 21 to January 28, Kenji Arai.' }, { title: 'Crane booking 118', text: 'Thursday, 08:00 to 13:00.' }];
const ANSWER: readonly (readonly [string, number])[] = [['Yes. Porto can send the glass on Monday for 180 euros more', 0], ['Kenji is free from January 21, so the work can start two days earlier', 1], ['The crane is only booked for Thursday, and someone has to move it', 2]];
const HELPED = [{ value: 'yes', label: 'It helped' }, { value: 'no', label: 'It did not' }];

export default function AnswerSources() {
  const [helped, setHelped] = useState<readonly string[]>([]);
  return (
    <Card style={{ maxInlineSize: 620, marginInline: 'auto' }}><CardContent>
      <Stack gap={4}>
        <Message side="end"><MessageContent><Bubble variant="primary">Can we start with the glass earlier?</Bubble></MessageContent></Message>
        <Text as="div" style={{ lineHeight: 1.8 }}>{ANSWER.map(([text, i]) => <span key={i}>{text}{"\u00a0"}<Popover title={SOURCES[i]!.title} arrow trigger={<Button size="xs" variant="outline" aria-label={`${i + 1}, source: ${SOURCES[i]!.title}`}>{i + 1}</Button>}><Text style={{ maxInlineSize: 260 }}>{SOURCES[i]!.text}</Text></Popover>.{" "}</span>)}</Text>
        <ItemList divided aria-label="Sources">{SOURCES.map(({ title, text }, i) => <li key={title}><Item size="xs"><ItemMedia><Badge size="sm">{i + 1}</Badge></ItemMedia><ItemContent><ItemTitle>{title}</ItemTitle><ItemDescription>{text}</ItemDescription></ItemContent></Item></li>)}</ItemList>
        <Stack direction="row" gap={2} align="center" wrap><ToggleGroup label="Did it help?" size="sm" items={HELPED} value={helped} onChange={(next) => (setHelped(next), next.length && toast('Thank you. It makes the next answer better.'))} variant="outline" /><CopyButton size="sm" showLabel value={ANSWER.map(([text, i]) => `${text} [${i + 1}].`).join(' ')} /></Stack>
      </Stack>
    </CardContent></Card>
  );
}
