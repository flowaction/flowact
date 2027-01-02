<!-- The assistant lacks something. It asks, and goes on with your answer. -->
<script lang="ts">
  import {
    Bubble,
    Button,
    Card,
    CardContent,
    Message,
    MessageContent,
    MessageFooter,
    type Question,
    Questionnaire,
    type QuestionnaireAnswers,
    Stack,
    Trace,
    TraceStep,
  } from '@flowact/ui-svelte';

  const QUESTIONS: readonly Question[] = [
    {
      name: 'glass',
      title: 'Which glass should the offer have?',
      required: true,
      choices: [
        { value: 'double', label: 'Two panes' },
        { value: 'triple', label: 'Three panes' },
      ],
    },
    {
      name: 'days',
      title: 'Which days can we work?',
      required: true,
      multiple: true,
      choices: [
        { value: 'week', label: 'Monday to Friday' },
        { value: 'saturday', label: 'Saturday' },
      ],
    },
    { name: 'note', title: 'Anything Clara should read first?', text: true },
  ];

  let answers = $state<QuestionnaireAnswers>();
  let done = $state(false);
  const chose = (question: string, choice: string) =>
    answers?.[question]?.choices.includes(choice);
  $effect(() => {
    if (!answers || done) return;
    const timer = setTimeout(() => {
      done = true;
    }, 1500);
    return () => clearTimeout(timer);
  });
</script>

<Stack gap={4} style="max-inline-size: 600px; margin-inline: auto">
  <Message side="end">
    <MessageContent>
      <Bubble variant="primary">Write the offer for Clara.</Bubble>
    </MessageContent>
  </Message>
  <Trace>
    <TraceStep label="Read the last three offers" state="done" time="0.8 s" />
    <TraceStep label="Ask what is missing" state={answers ? 'done' : 'running'} />
    {#if answers}
      <TraceStep label="Write the offer" state={done ? 'done' : 'running'} />
    {/if}
  </Trace>
  {#if !answers}
    <Card>
      <CardContent>
        <Questionnaire
          questions={QUESTIONS}
          onSubmit={(next) => {
            answers = next;
          }}
        />
      </CardContent>
    </Card>
  {:else if done}
    <Message side="start">
      <MessageContent>
        <Bubble>
          The offer is ready: {chose('glass', 'triple')
            ? 'three panes, 14,200 euros'
            : 'two panes, 12,600 euros'}. {chose('days', 'saturday')
            ? 'It takes five days, with a Saturday.'
            : 'It takes six days.'}
        </Bubble>
        <MessageFooter>
          <Button
            size="sm"
            variant="ghost"
            onPress={() => {
              answers = undefined;
              done = false;
            }}
          >
            Answer again
          </Button>
        </MessageFooter>
      </MessageContent>
    </Message>
  {/if}
</Stack>
