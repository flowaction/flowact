/** A task that takes over the page: its name, how far you are, and a way out that asks first. */
import { AlertDialog, Button, Empty, EmptyActions, EmptyDescription, EmptyTitle, Heading, IconButton, Progress, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const STEPS = [{ title: 'Which rooms?', text: 'Count every room with a window.' }, { title: 'How old is the house?', text: 'A guess is fine.' }, { title: 'When can we come?', text: 'Any morning in the next two weeks.' }, { title: 'All done', text: 'You get an offer by Friday.' }];

export default function StepHeader() {
  const [at, setAt] = useState(1);
  const [left, setLeft] = useState(false);
  const { title, text } = STEPS[at]!;
  if (left) return <Empty style={{ marginInline: 'auto' }}><EmptyTitle>Your answers are kept</EmptyTitle><EmptyDescription>You stopped at step {at + 1} of {STEPS.length}.</EmptyDescription><EmptyActions><Button variant="primary" onPress={() => setLeft(false)}>Go on</Button></EmptyActions></Empty>;
  return (
    <Stack gap={0} style={{ border: '1px solid var(--fs-border)', borderRadius: 8, overflow: 'hidden' }}>
      <Stack as="header" direction="row" gap={3} align="center" style={{ padding: 12 }}>
        <AlertDialog title="Leave the offer?" description="Your answers are kept for a week." onConfirm={() => setLeft(true)} messages={{ confirm: 'Leave', cancel: 'Stay' }} trigger={<IconButton label="Leave" variant="ghost"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></IconButton>} />
        <Text weight="medium" style={{ marginInlineEnd: 'auto' }}>New offer</Text><Text size="sm" tone="muted">Step {at + 1} of {STEPS.length}</Text>
      </Stack>
      <Progress label="How far you are" hideLabel size="sm" value={at + 1} max={STEPS.length} />
      <Stack gap={5} align="center" style={{ padding: '56px 20px' }}>
        <Stack gap={2} align="center"><Heading as="h3" size={2}>{title}</Heading><Text tone="muted">{text}</Text></Stack>
        <Stack direction="row" gap={2}><Button disabled={!at} onPress={() => setAt(at - 1)}>Back</Button><Button variant="primary" disabled={at === STEPS.length - 1} onPress={() => setAt(at + 1)}>Next</Button></Stack>
      </Stack>
    </Stack>
  );
}
