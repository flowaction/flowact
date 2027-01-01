<!-- The dates that matter, how far they are, and whether the work before them is on time. -->
<script lang="ts">
  import {
    Badge,
    EventTimeline,
    EventTimelineContent,
    EventTimelineDescription,
    EventTimelineItem,
    EventTimelineMarker,
    EventTimelineTime,
    EventTimelineTitle,
    Progress,
    Stack,
    Switch,
  } from '@flowact/ui-svelte';

  const TODAY = Date.UTC(2027, 0, 19);
  const DATES = [
    { name: 'Survey signed', day: '2027-01-13', done: 100 },
    { name: 'Old frames out', day: '2027-01-20', done: 60 },
    { name: 'Roof is closed', day: '2027-01-28', done: 10 },
    { name: 'Hand over', day: '2027-02-05', done: 0 },
  ];
  const text = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

  let all = $state(true);
</script>

<Stack gap={4} style="max-inline-size: 560px; margin-inline: auto">
  <Switch
    label="Show the ones we reached"
    checked={all}
    onChange={(next: boolean) => {
      all = next;
    }}
  />
  <EventTimeline aria-label="Milestones">
    {#each DATES.filter(({ done }) => all || done < 100) as { name, day, done } (name)}
      {@const days = Math.round((Date.parse(day) - TODAY) / 86_400_000)}
      {@const tone = done === 100 ? 'success' : days < 3 ? 'warning' : 'info'}
      <EventTimelineItem {tone}>
        <EventTimelineMarker />
        <EventTimelineContent>
          <EventTimelineTitle>
            <Stack direction="row" gap={2} align="center" wrap>
              {name}<Badge size="sm" {tone}>
                {done === 100 ? 'Reached' : days === 1 ? 'Tomorrow' : `In ${days} days`}
              </Badge>
            </Stack>
          </EventTimelineTitle>
          <EventTimelineTime datetime={day}>
            {text.format(Date.parse(day))}
          </EventTimelineTime>
          {#if done < 100}
            <EventTimelineDescription as="div">
              <Progress
                label={`Work before ${name}`}
                hideLabel
                value={done}
                size="sm"
              />
            </EventTimelineDescription>
          {/if}
        </EventTimelineContent>
      </EventTimelineItem>
    {/each}
  </EventTimeline>
</Stack>
