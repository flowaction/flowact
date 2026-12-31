<!-- What happened to a record, newest first, by kind, and older ones on demand. -->
<script lang="ts">
  import {
    Button,
    EventTimeline,
    EventTimelineContent,
    EventTimelineDescription,
    EventTimelineItem,
    EventTimelineMarker,
    EventTimelineTime,
    EventTimelineTitle,
    Stack,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  const KINDS = [
    { value: 'all', label: 'All' },
    { value: 'change', label: 'Changes' },
    { value: 'file', label: 'Files' },
  ];
  const EVENTS = [
    {
      kind: 'change',
      title: 'Kenji moved the end to January 28',
      time: '2027-01-20T14:10',
      said: 'It was January 26.',
      tone: 'warning',
    },
    {
      kind: 'file',
      title: 'Hana added Offer Porto.pdf',
      time: '2027-01-19T09:32',
      said: '240 KB',
    },
    {
      kind: 'change',
      title: 'Ola finished Remove old frames',
      time: '2027-01-18T16:45',
      said: 'Two days early.',
      tone: 'success',
    },
    {
      kind: 'change',
      title: 'Hana gave the task to Kenji',
      time: '2027-01-15T11:20',
      said: 'Half of each day.',
    },
    {
      kind: 'file',
      title: 'Ruth added Heating.pdf',
      time: '2027-01-14T08:05',
      said: '960 KB',
    },
    {
      kind: 'change',
      title: 'Hana made the task',
      time: '2027-01-11T09:00',
      said: 'Six days, from January 21.',
    },
  ] as const;
  const text = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });

  let kind = $state('all');
  let many = $state(3);
  const all = $derived(EVENTS.filter((one) => kind === 'all' || one.kind === kind));
</script>

<Stack gap={4} style="max-inline-size: 620px; margin-inline: auto">
  <ToggleGroup
    label="Kind"
    items={KINDS}
    value={[kind]}
    onChange={([next]) => {
      if (next) {
        kind = next;
        many = 3;
      }
    }}
    variant="segmented"
    emptiable={false}
    style="align-self: start"
  />
  <EventTimeline aria-label="Activity">
    {#each all.slice(0, many) as one (one.time)}
      <EventTimelineItem tone={'tone' in one ? one.tone : undefined}>
        <EventTimelineMarker />
        <EventTimelineContent>
          <EventTimelineTitle>{one.title}</EventTimelineTitle>
          <EventTimelineTime datetime={one.time}>
            {text.format(Date.parse(`${one.time}Z`))}
          </EventTimelineTime>
          <EventTimelineDescription>{one.said}</EventTimelineDescription>
        </EventTimelineContent>
      </EventTimelineItem>
    {/each}
  </EventTimeline>
  {#if all.length > many}
    <Button
      onPress={() => {
        many = many + 3;
      }}
    >
      Show {Math.min(3, all.length - many)} older
    </Button>
  {:else}
    <Text tone="muted" size="sm">That is everything.</Text>
  {/if}
</Stack>
