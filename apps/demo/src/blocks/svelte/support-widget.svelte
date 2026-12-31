<!-- Help at the edge of a page: an answer at once, and a person when it is not enough. -->
<script lang="ts">
  import {
    Bubble,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Message,
    MessageContent,
    MessageHeader,
    MessageName,
    MessageScroller,
    PromptInput,
    Stack,
  } from '@flowact/ui-svelte';

  interface Said {
    readonly from: 'me' | 'bot' | 'Ines Moreau';
    readonly text: string;
  }
  const HELLO: readonly Said[] = [{ from: 'bot', text: 'Hello. What is it about?' }];
  const ANSWERS: Readonly<Record<string, string>> = {
    'My delivery': 'It leaves on Monday and is with you on Tuesday before noon.',
    'A bill': 'You find every bill under Account, then Bills.',
  };

  let open = $state(true);
  let said = $state.raw(HELLO);
  let person = $state(false);
  const ask = (text: string) => {
    said = [
      ...said,
      { from: 'me', text },
      person
        ? { from: 'Ines Moreau', text: 'I am looking at it.' }
        : {
            from: 'bot',
            text: ANSWERS[text] ?? 'I am not sure. Shall I get a person?',
          },
    ];
  };
</script>

<Stack
  gap={3}
  align="end"
  style="max-inline-size: 380px; min-block-size: 460px; margin-inline: auto; justify-content: end"
>
  {#if open}
    <Card style="inline-size: 100%">
      <CardHeader>
        <CardTitle as="h3">{person ? 'Ines Moreau' : 'Help'}</CardTitle>
        <CardDescription>
          {person ? 'Answers in a minute' : 'Answers at once'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap={3}>
          <div style="display: grid; block-size: 200px">
            <MessageScroller messages={{ label: 'What was said' }}>
              {#each said as { from, text }, i (i)}
                <Message side={from === 'me' ? 'end' : 'start'}>
                  <MessageContent>
                    {#if from === 'Ines Moreau'}
                      <MessageHeader><MessageName>{from}</MessageName></MessageHeader>
                    {/if}
                    <Bubble variant={from === 'me' ? ('primary' as const) : undefined}>
                      {text}
                    </Bubble>
                  </MessageContent>
                </Message>
              {/each}
            </MessageScroller>
          </div>
          <Stack direction="row" gap={2} wrap>
            {#each Object.keys(ANSWERS) as text (text)}
              <Button size="xs" onPress={() => ask(text)}>{text}</Button>
            {/each}
            {#if !person}
              <Button
                size="xs"
                onPress={() => {
                  person = true;
                  said = [
                    ...said,
                    {
                      from: 'Ines Moreau',
                      text: 'Hello, this is Ines. I have read what you wrote.',
                    },
                  ];
                }}
              >
                Get a person
              </Button>
            {/if}
          </Stack>
          <PromptInput
            label="Your question"
            placeholder="Write a message"
            onSubmit={({ text }) => ask(text)}
          />
        </Stack>
      </CardContent>
    </Card>
  {/if}
  <Button
    variant="primary"
    aria-expanded={open}
    onPress={() => {
      open = !open;
    }}
  >
    {open ? 'Close the help' : 'Help'}
  </Button>
</Stack>
