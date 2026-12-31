/** A talk with an assistant: it shows what it reads, and gives an answer that can be taken or refused. The answers are written beforehand. */
import { Alert, AlertActions, AlertDescription, AlertTitle, Avatar, Bubble, Button, Heading, Message, MessageAvatar, MessageContent, MessageScroller, PromptInput, Shimmer, Stack, Text, toast, Trace, TraceStep } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';

const ASKS = ['Which task is late?', 'Who is free next week?', 'Can the glass come earlier?'];
const SAYS: Readonly<Record<string, string>> = {
  [ASKS[0]!]: 'Connect the heating is two days late. It waits for a valve that comes on Thursday.',
  [ASKS[1]!]: 'Ruth is free from Tuesday, and Ola on Friday. Kenji has no free day.',
  [ASKS[2]!]: 'Yes. The supplier in Porto can send it on Monday, four days earlier, for 180 euros more.',
};
const STEPS = ['Read 42 tasks', 'Look at the calendars', 'Write the answer'];
interface Turn { readonly ask: string; readonly say: string; readonly taken?: boolean }

export function Assistant() {
  const [turns, setTurns] = useState<readonly Turn[]>([{ ask: ASKS[0]!, say: SAYS[ASKS[0]!]! }]);
  const [busy, setBusy] = useState<{ ask: string; step: number }>();
  const clock = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!busy) return;
    clock.current = setTimeout(() => {
      if (busy.step < STEPS.length - 1) return setBusy({ ...busy, step: busy.step + 1 });
      setTurns((all) => [...all, { ask: busy.ask, say: SAYS[busy.ask] ?? 'I only know three answers here. Try one of the questions on the side.' }]);
      setBusy(undefined);
    }, 700);
    return () => clearTimeout(clock.current);
  }, [busy]);
  const last = turns.at(-1)!;
  return (
    <div className="room assistant">
      <section aria-label="Talk">
        <MessageScroller messages={{ label: 'Messages' }} className="assistant-lines">
          {[...turns, ...(busy ? [{ ask: busy.ask, say: '' }] : [])].flatMap(({ ask, say }, i) => [
            <Message key={`a${i}`} side="end"><MessageContent><Bubble variant="primary">{ask}</Bubble></MessageContent></Message>,
            <Message key={`s${i}`} side="start"><MessageAvatar><Avatar name="Plan" size="sm" decorative /></MessageAvatar><MessageContent>{say ? <Bubble>{say}</Bubble> : <Shimmer>Looking at the plan</Shimmer>}</MessageContent></Message>,
          ])}
        </MessageScroller>
        <PromptInput label="Your question" placeholder="Ask about the plan" onSubmit={({ text }) => void (busy || setBusy({ ask: text, step: 0 }))} />
      </section>
      <aside aria-label="What it does">
        <Heading as="h1" size={2}>Plan assistant</Heading>
        <Text tone="muted">It reads the plan, and changes nothing until you say so.</Text>
        <Trace>{STEPS.map((label, i) => <TraceStep key={label} label={label} state={!busy || i < busy.step ? 'done' : i === busy.step ? 'running' : 'pending'} />)}</Trace>
        {!busy && last.ask === ASKS[2] && !last.taken && <Alert tone="info"><AlertTitle>Order from Porto?</AlertTitle><AlertDescription>The crew starts on Monday, not on Friday.</AlertDescription><AlertActions><Button size="sm" variant="primary" onPress={() => (setTurns([...turns.slice(0, -1), { ...last, taken: true }]), toast.success('The glass comes on Monday'))}>Order it</Button></AlertActions></Alert>}
        <Heading as="h2" size={4}>Ask this</Heading>
        <Stack gap={2} align="start">{ASKS.map((ask) => <Button key={ask} size="sm" disabled={!!busy} onPress={() => setBusy({ ask, step: 0 })}>{ask}</Button>)}</Stack>
      </aside>
    </div>
  );
}
