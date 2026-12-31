<!-- Who changed what and when, with the value before and after. Narrow it to a person or to some days. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Avatar,
  Button,
  DatePicker,
  type DateRange,
  Empty,
  EmptyActions,
  EmptyTitle,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
} from '@flowact/ui-vue';

const LOG = [
  {
    at: '2027-01-19T16:20',
    who: 'Hana Seo',
    what: 'Role of Ola Berg',
    from: 'Member',
    to: 'Lead',
  },
  {
    at: '2027-01-19T11:04',
    who: 'Kenji Arai',
    what: 'Price of the glass',
    from: '12,900',
    to: '12,600',
  },
  {
    at: '2027-01-18T15:40',
    who: 'Hana Seo',
    what: 'Hand over',
    from: 'Jan 29',
    to: 'Feb 5',
  },
  {
    at: '2027-01-18T09:12',
    who: 'Ola Berg',
    what: 'Remove old frames',
    from: '40%',
    to: '60%',
  },
  {
    at: '2027-01-15T17:01',
    who: 'Kenji Arai',
    what: 'Order the glass',
    from: 'Open',
    to: 'Done',
  },
  {
    at: '2027-01-13T12:30',
    who: 'Hana Seo',
    what: 'Site survey',
    from: 'Open',
    to: 'Done',
  },
];
const PEOPLE = [...new Set(LOG.map(({ who }) => who))].map((value) => ({
  value,
  label: value,
}));
const time = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

const who = ref<string | null>(null);
const days = ref<DateRange | null>(null);
const found = computed(() =>
  LOG.filter(
    (one) =>
      (!who.value || one.who === who.value) &&
      (!days.value?.start || one.at.slice(0, 10) >= days.value.start) &&
      (!days.value?.end || one.at.slice(0, 10) <= days.value.end)
  )
);
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="2" wrap>
      <Select
        aria-label="Person"
        :items="PEOPLE"
        placeholder="Everyone"
        clearable
        v-model="who"
      />
      <DatePicker
        range
        aria-label="Days"
        min="2027-01-01"
        max="2027-01-19"
        v-model="days"
      />
    </Stack>
    <TableScroll v-if="found.length" label="Changes">
      <Table size="sm" style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Who</TableHead>
            <TableHead>What</TableHead>
            <TableHead>Before</TableHead>
            <TableHead>After</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="one in found" :key="one.at">
            <TableCell>
              <time :datetime="one.at">
                {{ time.format(Date.parse(`${one.at}Z`)) }}
              </time>
            </TableCell>
            <TableCell>
              <Stack direction="row" :gap="2" align="center">
                <Avatar :name="one.who" size="xs" decorative />
                {{ one.who }}
              </Stack>
            </TableCell>
            <TableCell>{{ one.what }}</TableCell>
            <TableCell>
              <del>{{ one.from }}</del>
            </TableCell>
            <TableCell>
              <strong>{{ one.to }}</strong>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Empty v-else style="margin-inline: auto">
      <EmptyTitle>Nobody changed anything then</EmptyTitle>
      <EmptyActions>
        <Button
          @press="
            who = null;
            days = null;
          "
        >
          Show every change
        </Button>
      </EmptyActions>
    </Empty>
  </Stack>
</template>
