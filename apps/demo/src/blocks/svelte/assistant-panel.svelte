<!-- An assistant beside your page: it shows what it reads, and can be stopped. The answers are written beforehand. -->
<script lang="ts">
  import {
    Avatar,
    Bubble,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Message,
    MessageAvatar,
    MessageContent,
    MessageScroller,
    PromptInput,
    Shimmer,
    Stack,
    Trace,
    TraceStep,
  } from '@flowact/ui-svelte';

  const ANSWERS: Readonly<Record<string, string>> = {
    'Which task is late?':
      'Connect the heating is two days late. It waits for a valve that comes on Thursday.',
    'Who is free next week?': 'Ruth is free from Tuesday, and Ola on Friday.',
  };
  const STEPS = ['Read 42 tasks', 'Look at the calendars'];
  interface Turn {
    readonly ask: string;
    readonly say: string;
  }

  let turns = $state.raw<readonly Turn[]>([
    { ask: 'Which task is late?', say: ANSWERS['Which task is late?']! },
  ]);
  let busy = $state<{ ask: string; step: number }>();
  // Stands in for the answer of your model: a step at a time.
  $effect(() => {
    if (!busy) return;
    const { ask, step } = busy;
    const timer = setTimeout(() => {
      if (step < STEPS.length) {
        busy = { ask, step: step + 1 };
        return;
      }
      turns = [
        ...turns,
        {
          ask,
          say:
            ANSWERS[ask] ?? 'I only know two answers here. Press one of the questions.',
        },
      ];
      busy = undefined;
    }, 700);
    return () => clearTimeout(timer);
  });
  const ask = (text: string) => {
    busy = { ask: text, step: 0 };
  };
  const stop = () => {
    turns = [...turns, { ask: busy!.ask, say: 'Stopped.' }];
    busy = undefined;
  };
</script>

<Card style="max-inline-size: 460px; margin-inline: auto">
  <CardHeader><CardTitle as="h3">Plan assistant</CardTitle></CardHeader>
  <CardContent>
    <Stack gap={3}>
      <div style="display: grid; block-size: 300px">
        <MessageScroller messages={{ label: 'Messages' }}>
          {#each [...turns, ...(busy ? [{ ask: busy.ask, say: '' }] : [])] as { ask: asked, say }, i (i)}
            <Message side="end">
              <MessageContent>
                <Bubble variant="primary">{asked}</Bubble>
              </MessageContent>
            </Message>
            <Message side="start">
              <MessageAvatar><Avatar name="Plan" size="sm" decorative /></MessageAvatar>
              <MessageContent>
                {#if say}
                  <Bubble>{say}</Bubble>
                {:else}
                  <Shimmer>Looking at the plan</Shimmer>
                  <Trace>
                    {#each STEPS as label, n (label)}
                      <TraceStep
                        {label}
                        state={n < busy!.step
                          ? 'done'
                          : n === busy!.step
                            ? 'running'
                            : 'pending'}
                      />
                    {/each}
                  </Trace>
                {/if}
              </MessageContent>
            </Message>
          {/each}
        </MessageScroller>
      </div>
      <Stack direction="row" gap={2} wrap>
        {#each Object.keys(ANSWERS) as text (text)}
          <Button size="sm" disabled={!!busy} onPress={() => ask(text)}>{text}</Button>
        {/each}
      </Stack>
      <PromptInput
        label="Your question"
        placeholder="Ask about the plan"
        busy={!!busy}
        onStop={stop}
        onSubmit={({ text }) => void (busy || ask(text))}
      />
    </Stack>
  </CardContent>
</Card>
