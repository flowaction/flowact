<!-- The dates that matter, how far they are, and whether the work before them is on time. -->
<script setup lang="ts">
import { ref } from 'vue';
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
} from '@flowact/ui-vue';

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

const all = ref(true);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 560px; margin-inline: auto">
    <Switch label="Show the ones we reached" v-model="all" />
    <EventTimeline aria-label="Milestones">
      <EventTimelineItem
        v-for="{ name, day, done } in DATES.filter(({ done }) => all || done < 100)"
        :key="name"
        :tone="
          done === 100
            ? 'success'
            : Math.round((Date.parse(day) - TODAY) / 86_400_000) < 3
              ? 'warning'
              : 'info'
        "
      >
        <EventTimelineMarker />
        <EventTimelineContent>
          <EventTimelineTitle>
            <Stack direction="row" :gap="2" align="center" wrap>
              {{ name }}
              <Badge
                size="sm"
                :tone="
                  done === 100
                    ? 'success'
                    : Math.round((Date.parse(day) - TODAY) / 86_400_000) < 3
                      ? 'warning'
                      : 'info'
                "
              >
                {{
                  done === 100
                    ? 'Reached'
                    : Math.round((Date.parse(day) - TODAY) / 86_400_000) === 1
                      ? 'Tomorrow'
                      : `In ${Math.round((Date.parse(day) - TODAY) / 86_400_000)} days`
                }}
              </Badge>
            </Stack>
          </EventTimelineTitle>
          <EventTimelineTime :datetime="day">
            {{ text.format(Date.parse(day)) }}
          </EventTimelineTime>
          <EventTimelineDescription v-if="done < 100" as="div">
            <Progress
              :label="`Work before ${name}`"
              hide-label
              :value="done"
              size="sm"
            />
          </EventTimelineDescription>
        </EventTimelineContent>
      </EventTimelineItem>
    </EventTimeline>
  </Stack>
</template>
