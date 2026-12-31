<!-- Choose a day and how many you are, then a room and a time that is still free. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  DatePicker,
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
  NumberInput,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const ROOMS = [
  { name: 'Garden', seats: 4, busy: [9, 10, 14] },
  { name: 'Harbor', seats: 8, busy: [9, 11, 13, 15] },
  { name: 'Library', seats: 14, busy: [10, 11, 12] },
];
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16];
const text = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

const day = ref('2027-01-20');
const people = ref(5);
const mine = shallowRef<readonly string[]>([]);
const pick = ref<{ room: string; hour: string }>();
const key = (room: string, hour: string) => `${day.value} ${room} ${hour}`;
// Another day has other meetings.
const shift = computed(() => Number(day.value.slice(-2)) % 4);
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="3" align="center" wrap>
      <DatePicker
        aria-label="Day"
        min="2027-01-20"
        :clearable="false"
        :model-value="day"
        @update:model-value="
          (next) => {
            if (next) {
              day = next;
              pick = undefined;
            }
          }
        "
      />
      <div style="inline-size: 150px">
        <NumberInput
          aria-label="People"
          :min="1"
          :max="14"
          suffix="people"
          :model-value="people"
          @update:model-value="
            (next) => {
              people = next ?? 1;
              pick = undefined;
            }
          "
        />
      </div>
    </Stack>
    <Item
      v-for="{ name, seats, busy } in ROOMS"
      :key="name"
      variant="outline"
      style="flex-wrap: wrap"
    >
      <ItemContent style="flex: 1 1 130px">
        <ItemTitle>{{ name }}</ItemTitle>
        <ItemDescription>{{ seats }} seats</ItemDescription>
      </ItemContent>
      <Badge v-if="seats < people" tone="warning">Too small</Badge>
      <Stack
        v-else
        role="group"
        :aria-label="`Times in ${name}`"
        direction="row"
        :gap="1"
        wrap
      >
        <Button
          v-for="(hour, i) in HOURS.map(text)"
          :key="hour"
          size="sm"
          :variant="pick?.room === name && pick.hour === hour ? 'primary' : 'outline'"
          :aria-pressed="pick?.room === name && pick.hour === hour"
          :disabled="
            busy.includes(9 + ((i + shift) % 8)) || mine.includes(key(name, hour))
          "
          @press="pick = { room: name, hour }"
        >
          {{ hour }}
        </Button>
      </Stack>
    </Item>
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text tone="muted" role="status">
        {{
          pick ? `${pick.room}, ${pick.hour}, one hour` : 'Pick a time that is free.'
        }}
      </Text>
      <Button
        variant="primary"
        :disabled="!pick"
        @press="
          () => {
            const pickBefore = pick;
            mine = [...mine, key(pickBefore!.room, pickBefore!.hour)];
            pick = undefined;
            toast.success(`${pickBefore!.room} is yours at ${pickBefore!.hour}`);
          }
        "
      >
        Book
      </Button>
    </Stack>
  </Stack>
</template>
