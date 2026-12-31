<!-- A field for a longer question: what the assistant may look at, how it thinks, and files. -->
<script lang="ts">
  import {
    Bubble,
    Button,
    DropdownMenu,
    Heading,
    Message,
    MessageContent,
    MessageFooter,
    PromptInput,
    Stack,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  const LOOKS = [
    { value: 'plan', label: 'The plan' },
    { value: 'orders', label: 'Orders' },
    { value: 'web', label: 'The web' },
  ];
  const WAYS = [
    { value: 'fast', label: 'Fast' },
    { value: 'deep', label: 'Thorough' },
  ];

  let looks = $state.raw<readonly string[]>(['plan']);
  let way = $state('fast');
  let asked = $state<{ text: string; with: string }>();
  const names = $derived(
    LOOKS.filter(({ value }) => looks.includes(value)).map(({ label }) =>
      label.toLowerCase()
    )
  );
</script>

<Stack gap={4} style="max-inline-size: 640px; margin-inline: auto">
  {#if asked}
    <Message side="end">
      <MessageContent>
        <Bubble variant="primary">{asked.text}</Bubble>
        <MessageFooter>{asked.with}</MessageFooter>
      </MessageContent>
    </Message>
  {:else}
    <Heading as="h3" size={3} style="text-align: center">
      What do you want to know?
    </Heading>
  {/if}
  <PromptInput
    label="Your question"
    placeholder="Which task is most likely to be late?"
    attach
    minRows={3}
    onSubmit={({ text, files }) => {
      asked = {
        text,
        with: [
          way === 'fast' ? 'Fast' : 'Thorough',
          names.length ? `looks at ${names.join(' and ')}` : 'looks at nothing',
          ...(files.length ? [`${files.length} files`] : []),
        ].join(', '),
      };
    }}
  >
    <DropdownMenu
      items={LOOKS.map(({ value, label }) => ({
        type: 'checkbox' as const,
        value,
        label,
        checked: looks.includes(value),
        closeOnSelect: false,
        onCheckedChange: (on: boolean) => {
          looks = on ? [...looks, value] : looks.filter((one) => one !== value);
        },
      }))}
    >
      {#snippet trigger(props)}
        <Button size="sm" variant="ghost" {...props}>Look at {looks.length}</Button>
      {/snippet}
    </DropdownMenu>
    <ToggleGroup
      label="How it thinks"
      size="sm"
      items={WAYS}
      value={[way]}
      onChange={([next]) => {
        if (next) way = next;
      }}
      variant="segmented"
      emptiable={false}
    />
  </PromptInput>
  <Text role="status" size="sm" tone="muted">
    {names.length
      ? `It looks at ${names.join(' and ')}.`
      : 'It answers from what it knows.'}
  </Text>
</Stack>
