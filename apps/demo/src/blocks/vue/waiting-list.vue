<!-- A free place, and the requests that fit it. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Alert,
  AlertActions,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Switch,
} from '@flowact/ui-vue';

const FREE = { day: 'Thursday, January 21', time: '14:00', hours: 2 };
const WAITING = [
  {
    id: 1,
    who: 'Clara Mendes',
    what: 'Measure the door',
    hours: 1,
    since: 6,
    near: true,
  },
  { id: 2, who: 'Tomas Berg', what: 'Look at a leak', hours: 2, since: 4, near: false },
  {
    id: 3,
    who: 'Sara Costa',
    what: 'New window, first visit',
    hours: 2,
    since: 9,
    near: true,
  },
  {
    id: 4,
    who: 'Oscar Lind',
    what: 'Paint the frames',
    hours: 6,
    since: 12,
    near: true,
  },
];

const given = ref<number>();
const all = ref(false);
const fits = (one: (typeof WAITING)[number]) => one.hours <= FREE.hours;
const shown = computed(() =>
  WAITING.filter((one) => all.value || fits(one)).sort(
    (a, b) =>
      Number(fits(b)) - Number(fits(a)) ||
      Number(b.near) - Number(a.near) ||
      b.since - a.since
  )
);
const got = computed(() => WAITING.find(({ id }) => id === given.value));
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 640px; margin-inline: auto">
    <Alert :tone="got ? 'success' : 'info'" live="polite">
      <AlertTitle>{{ FREE.day }}, {{ FREE.time }}</AlertTitle>
      <AlertDescription>
        {{
          got
            ? `${got.who} has it now, and gets a message.`
            : `${FREE.hours} hours are free, because a visit was called off.`
        }}
      </AlertDescription>
      <AlertActions v-if="got">
        <Button size="sm" @press="given = undefined">Undo</Button>
      </AlertActions>
    </Alert>
    <Switch label="Also those that need more time" v-model="all" />
    <ItemList divided>
      <li v-for="one in shown" :key="one.id">
        <Item size="sm" style="flex-wrap: wrap">
          <ItemContent style="flex: 1 1 200px">
            <ItemTitle>{{ one.who }}</ItemTitle>
            <ItemDescription>
              {{ one.what }}, {{ one.hours }} {{ one.hours === 1 ? 'hour' : 'hours' }},
              waiting for {{ one.since }} days
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Badge v-if="one.near" size="sm">Near by</Badge>
            <Button
              size="sm"
              :disabled="!fits(one) || given !== undefined"
              :aria-label="`Offer it to ${one.who}`"
              @press="given = one.id"
            >
              Offer it
            </Button>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
  </Stack>
</template>
