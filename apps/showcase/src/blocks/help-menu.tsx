/** Help where you are: an answer to look up, and a person when there is none. */
import { Accordion, AccordionItem, Button, Field, Form, Popover, SearchInput, Stack, Text, Textarea, toast } from '@flowact/ui-react';
import { useState } from 'react';

const ANSWERS = [{ title: 'Move a task', text: 'Drag its bar, or change its first day in the panel.' }, { title: 'Undo a change', text: 'Press Ctrl and Z, or Undo over the plan.' }, { title: 'Invite someone', text: 'People, then Invite. They get an email.' }, { title: 'Print a plan', text: 'Export, then PDF. Choose the paper first.' }];

export default function HelpMenu() {
  const [word, setWord] = useState('');
  const [ask, setAsk] = useState(false);
  const found = ANSWERS.filter(({ title, text }) => `${title} ${text}`.toLowerCase().includes(word.trim().toLowerCase()));
  return (
    <Stack direction="row" gap={3} align="center" justify="between">
      <Text weight="medium">Greenhouse retrofit</Text>
      <Popover title="Help" align="end" trigger={<Button>Help</Button>} onOpenChange={(open) => !open && setAsk(false)}>{(close) => (
        <Stack gap={3} style={{ inlineSize: 'min(340px, 80vw)' }}>
          {ask ? (
            <Form onSubmit={() => (close(), void toast.success('We answer in an hour'))}><Stack gap={3}><Field label="Your question" name="question" required><Textarea rows={4} defaultValue={word} /></Field><Stack direction="row" gap={2} justify="end"><Button variant="ghost" onPress={() => setAsk(false)}>Back</Button><Button type="submit" variant="primary">Send it</Button></Stack></Stack></Form>
          ) : (
            <><SearchInput aria-label="Search the help" placeholder="What do you want to do?" value={word} onChange={setWord} />
              {found.length ? <Accordion>{found.map(({ title, text }) => <AccordionItem key={title} value={title} label={title}>{text}</AccordionItem>)}</Accordion> : <Text tone="muted">No answer for that yet.</Text>}
              <Button onPress={() => setAsk(true)}>Ask a person</Button></>
          )}
        </Stack>
      )}</Popover>
    </Stack>
  );
}
