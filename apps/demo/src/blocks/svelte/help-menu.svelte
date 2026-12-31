<!-- Help where you are: an answer to look up, and a person when there is none. -->
<script lang="ts">
  import {
    Accordion,
    AccordionItem,
    Button,
    Field,
    Form,
    Popover,
    SearchInput,
    Stack,
    Text,
    Textarea,
    toast,
  } from '@flowact/ui-svelte';

  const ANSWERS = [
    {
      title: 'Move a task',
      text: 'Drag its bar, or change its first day in the panel.',
    },
    { title: 'Undo a change', text: 'Press Ctrl and Z, or Undo over the plan.' },
    { title: 'Invite someone', text: 'People, then Invite. They get an email.' },
    { title: 'Print a plan', text: 'Export, then PDF. Choose the paper first.' },
  ];

  let word = $state('');
  let ask = $state(false);
  const found = $derived(
    ANSWERS.filter(({ title, text }) =>
      `${title} ${text}`.toLowerCase().includes(word.trim().toLowerCase())
    )
  );
</script>

<Stack direction="row" gap={3} align="center" justify="between">
  <Text weight="medium">Greenhouse retrofit</Text>
  <Popover
    title="Help"
    align="end"
    onOpenChange={(open) => {
      if (!open) ask = false;
    }}
  >
    {#snippet trigger(props)}
      <Button {...props}>Help</Button>
    {/snippet}
    {#snippet children(close)}
      <Stack gap={3} style="inline-size: min(340px, 80vw)">
        {#if ask}
          <Form onSubmit={() => (close(), void toast.success('We answer in an hour'))}>
            <Stack gap={3}>
              <Field label="Your question" name="question" required>
                <Textarea rows={4} defaultValue={word} />
              </Field>
              <Stack direction="row" gap={2} justify="end">
                <Button
                  variant="ghost"
                  onPress={() => {
                    ask = false;
                  }}
                >
                  Back
                </Button>
                <Button type="submit" variant="primary">Send it</Button>
              </Stack>
            </Stack>
          </Form>
        {:else}
          <SearchInput
            aria-label="Search the help"
            placeholder="What do you want to do?"
            value={word}
            onChange={(next: string) => {
              word = next;
            }}
          />
          {#if found.length}
            <Accordion>
              {#each found as { title, text } (title)}
                <AccordionItem value={title} label={title}>{text}</AccordionItem>
              {/each}
            </Accordion>
          {:else}
            <Text tone="muted">No answer for that yet.</Text>
          {/if}
          <Button
            onPress={() => {
              ask = true;
            }}
          >
            Ask a person
          </Button>
        {/if}
      </Stack>
    {/snippet}
  </Popover>
</Stack>
