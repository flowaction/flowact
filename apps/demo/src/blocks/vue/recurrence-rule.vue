<!-- How often something comes back, in words you can check, with the next dates. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DatePicker,
  NativeSelect,
  NumberInput,
  RadioGroup,
  Separator,
  Stack,
  Tag,
  Text,
} from '@flowact/ui-vue';

const UNITS = [
  { value: 'day', label: 'days' },
  { value: 'week', label: 'weeks' },
];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({
  value: String(i + 1),
  label,
}));
const ENDS = [
  { value: 'never', label: 'Never' },
  { value: 'day', label: 'On a day' },
];
const FIRST = Date.UTC(2027, 0, 18),
  DAY = 86_400_000;
const text = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
/** The first `count` days of the rule, from Monday, January 18. */
function next(
  every: number,
  unit: string,
  days: readonly string[],
  until: string | null,
  count = 5
) {
  const found: number[] = [];
  for (let i = 0; i < 1500 && found.length < count; i++) {
    const at = FIRST + i * DAY;
    if (until && at > Date.parse(until)) break;
    if (
      unit === 'day'
        ? i % every === 0
        : Math.floor(i / 7) % every === 0 && days.includes(String((i % 7) + 1))
    )
      found.push(at);
  }
  return found;
}

const every = ref<number | null>(2);
const unit = ref('week');
const days = shallowRef<readonly string[]>(['1', '4']);
const ends = ref('never');
const until = ref<string | null>('2027-02-28');
const dates = computed(() =>
  next(
    every.value || 1,
    unit.value,
    days.value,
    ends.value === 'day' ? until.value : null
  )
);
</script>

<template>
  <Card style="max-inline-size: 560px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Clean the filters</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack direction="row" :gap="2" align="center" wrap>
          <Text>Every</Text>
          <div style="inline-size: 90px">
            <NumberInput aria-label="How many" :min="1" :max="30" v-model="every" />
          </div>
          <div style="inline-size: 120px">
            <NativeSelect aria-label="Days or weeks" :items="UNITS" v-model="unit" />
          </div>
        </Stack>
        <Stack
          v-if="unit === 'week'"
          role="group"
          aria-label="On these days"
          direction="row"
          :gap="2"
          wrap
        >
          <Tag
            v-for="{ value, label } in WEEK"
            :key="value"
            :label="label"
            selectable
            :selected="days.includes(value)"
            @update:selected="
              (on) => {
                days = on ? [...days, value] : days.filter((one) => one !== value);
              }
            "
          />
        </Stack>
        <RadioGroup
          label="Ends"
          :items="ENDS"
          v-model="ends"
          orientation="horizontal"
        />
        <DatePicker
          v-if="ends === 'day'"
          aria-label="Last day"
          min="2027-01-18"
          v-model="until"
        />
        <Separator />
        <Stack :gap="2" role="status">
          <Text weight="medium">
            {{ dates.length ? 'The next ones' : 'It never happens. Choose a day.' }}
          </Text>
          <Stack direction="row" :gap="2" wrap>
            <Badge v-for="at in dates" :key="at">{{ text.format(at) }}</Badge>
          </Stack>
        </Stack>
      </Stack>
    </CardContent>
  </Card>
</template>
