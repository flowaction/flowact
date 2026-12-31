<!-- Who has to say yes, in which order, and where it waits now. -->
<script lang="ts">
  import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    EventTimeline,
    EventTimelineContent,
    EventTimelineDescription,
    EventTimelineItem,
    EventTimelineMarker,
    EventTimelineTitle,
    Field,
    Form,
    Input,
    Stack,
  } from '@flowact/ui-svelte';

  interface Say {
    readonly who: string;
    readonly role: string;
    readonly said?: 'yes' | 'no';
    readonly when?: string;
    readonly why?: string;
  }
  const FIRST: readonly Say[] = [
    { who: 'Ola Berg', role: 'Asked for it', said: 'yes', when: 'Monday, 09:10' },
    { who: 'Hana Seo', role: 'Site lead', said: 'yes', when: 'Monday, 11:42' },
    { who: 'You', role: 'Costs' },
    { who: 'Clara Mendes', role: 'Customer' },
  ];

  let list = $state.raw(FIRST);
  const at = $derived(list.findIndex(({ said }) => said !== 'yes'));
  const here = $derived(list[at]);
  const stopped = $derived(here?.said === 'no');
  const say = (said: 'yes' | 'no', why?: string) => {
    list = list.map((one, i) =>
      i === at ? { ...one, said, when: 'Now', ...(why && { why }) } : one
    );
  };
</script>

<Card style="max-inline-size: 560px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">A crane for two days, €950</CardTitle>
    <CardDescription role="status">
      {stopped
        ? 'Stopped'
        : here
          ? `Waits for ${here.who === 'You' ? 'you' : here.who}`
          : 'Everyone said yes'}
    </CardDescription>
  </CardHeader>
  <CardContent>
    <Stack gap={4}>
      <EventTimeline aria-label="Answers">
        {#each list as { who, role, said, when, why }, i (who)}
          <EventTimelineItem
            tone={said
              ? said === 'yes'
                ? ('success' as const)
                : ('danger' as const)
              : undefined}
          >
            <EventTimelineMarker />
            <EventTimelineContent>
              <EventTimelineTitle>{who}</EventTimelineTitle>
              <EventTimelineDescription>
                {role}{said
                  ? `, ${said === 'yes' ? 'yes' : 'no'}: ${when}`
                  : i === at
                    ? ', has it now'
                    : ', after that'}{why ? `. ${why}` : ''}
              </EventTimelineDescription>
            </EventTimelineContent>
          </EventTimelineItem>
        {/each}
      </EventTimeline>
      {#if here?.who === 'You' && !here.said}
        <Form onSubmit={({ why }) => say('no', String(why))}>
          <Stack gap={3}>
            <Field
              label="Why not?"
              name="why"
              required
              description="Only when you say no"
            >
              <Input />
            </Field>
            <Stack direction="row" gap={2} justify="end">
              <Button type="submit">Say no</Button>
              <Button variant="primary" onPress={() => say('yes')}>Say yes</Button>
            </Stack>
          </Stack>
        </Form>
      {:else}
        <Button
          variant="ghost"
          onPress={() => {
            list = FIRST;
          }}
        >
          Take my answer back
        </Button>
      {/if}
    </Stack>
  </CardContent>
</Card>
