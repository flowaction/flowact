/** An assistant beside your page: it shows what it reads, and can be stopped. The answers are written beforehand. */
import { Avatar, Bubble, Button, Card, CardContent, CardHeader, CardTitle, Message, MessageAvatar, MessageContent, MessageScroller, PromptInput, Shimmer, Stack, Trace, TraceStep } from '@flowact/ui-react';
import { Fragment, useEffect, useState } from 'react';

const ANSWERS: Readonly<Record<string, string>> = { 'Which task is late?': 'Connect the heating is two days late. It waits for a valve that comes on Thursday.', 'Who is free next week?': 'Ruth is free from Tuesday, and Ola on Friday.' };
const STEPS = ['Read 42 tasks', 'Look at the calendars'];
interface Turn { readonly ask: string; readonly say: string }

export default function AssistantPanel() {
  const [turns, setTurns] = useState<readonly Turn[]>([{ ask: 'Which task is late?', say: ANSWERS['Which task is late?']! }]);
  const [busy, setBusy] = useState<{ ask: string; step: number }>();
  // Stands in for the answer of your model: a step at a time.
  useEffect(() => {
    if (!busy) return;
    const { ask, step } = busy;
    const timer = setTimeout(() => {
      if (step < STEPS.length) return setBusy({ ask, step: step + 1 });
      setTurns((all) => [...all, { ask, say: ANSWERS[ask] ?? 'I only know two answers here. Press one of the questions.' }]);
      setBusy(undefined);
    }, 700);
    return () => clearTimeout(timer);
  }, [busy]);
  const ask = (text: string) => setBusy({ ask: text, step: 0 });
  const stop = () => (setTurns([...turns, { ask: busy!.ask, say: 'Stopped.' }]), setBusy(undefined));
  return (
    <Card style={{ maxInlineSize: 460, marginInline: 'auto' }}>
      <CardHeader><CardTitle as="h3">Plan assistant</CardTitle></CardHeader>
      <CardContent>
        <Stack gap={3}>
          <div style={{ display: 'grid', blockSize: 300 }}>
            <MessageScroller messages={{ label: 'Messages' }}>
              {[...turns, ...(busy ? [{ ask: busy.ask, say: '' }] : [])].map(({ ask: asked, say }, i) => <Fragment key={i}>
                <Message side="end"><MessageContent><Bubble variant="primary">{asked}</Bubble></MessageContent></Message>
                <Message side="start"><MessageAvatar><Avatar name="Plan" size="sm" decorative /></MessageAvatar><MessageContent>{say ? <Bubble>{say}</Bubble> : <><Shimmer>Looking at the plan</Shimmer><Trace>{STEPS.map((label, n) => <TraceStep key={label} label={label} state={n < busy!.step ? 'done' : n === busy!.step ? 'running' : 'pending'} />)}</Trace></>}</MessageContent></Message>
              </Fragment>)}
            </MessageScroller>
          </div>
          <Stack direction="row" gap={2} wrap>{Object.keys(ANSWERS).map((text) => <Button key={text} size="sm" disabled={!!busy} onPress={() => ask(text)}>{text}</Button>)}</Stack>
          <PromptInput label="Your question" placeholder="Ask about the plan" busy={!!busy} onStop={stop} onSubmit={({ text }) => void (busy || ask(text))} />
        </Stack>
      </CardContent>
    </Card>
  );
}
