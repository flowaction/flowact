<!-- Comments under a record, with answers, and a way to close the matter. -->
<script lang="ts">
  import {
    Avatar,
    Badge,
    Button,
    Card,
    CardContent,
    Heading,
    PromptInput,
    Separator,
    Stack,
    Text,
  } from '@flowact/ui-svelte';

  interface Said {
    readonly who: string;
    readonly when: string;
    readonly text: string;
  }
  const FIRST: readonly Said[] = [
    {
      who: 'Hana Seo',
      when: 'Yesterday, 09:12',
      text: 'Can the glass come a week earlier? The crew is free from Monday.',
    },
    {
      who: 'Kenji Arai',
      when: 'Yesterday, 11:40',
      text: 'Porto can send it on Monday, for 180 euros more.',
    },
  ];

  let said = $state.raw(FIRST);
  let closed = $state(false);
</script>

<Card style="max-inline-size: 620px; margin-inline: auto">
  <CardContent>
    <Stack gap={4}>
      <Stack direction="row" gap={2} align="center">
        <Heading as="h3" size={4} style="flex: 1">Delivery of the glass</Heading>
        {#if closed}
          <Badge tone="success">Settled</Badge>
        {/if}
        <Button
          size="sm"
          onPress={() => {
            closed = !closed;
          }}
        >
          {closed ? 'Open again' : 'Settle'}
        </Button>
      </Stack>
      <Stack as="ul" gap={4} style="margin: 0; padding: 0; list-style: none">
        {#each said as one, i (i)}
          <Stack as="li" direction="row" gap={3}>
            <Avatar name={one.who} size="sm" decorative />
            <Stack gap={1} style="min-inline-size: 0">
              <Stack direction="row" gap={2} align="center" wrap>
                <Text as="strong" weight="medium">{one.who}</Text>
                <Text tone="muted" size="sm">{one.when}</Text>
              </Stack>
              <Text>{one.text}</Text>
            </Stack>
          </Stack>
        {/each}
      </Stack>
      <Separator />
      {#if closed}
        <Text tone="muted" size="sm">Open it again to write.</Text>
      {:else}
        <PromptInput
          label="Your answer"
          placeholder="Write an answer"
          onSubmit={({ text }) => {
            said = [...said, { who: 'You', when: 'Now', text }];
          }}
        />
      {/if}
    </Stack>
  </CardContent>
</Card>
