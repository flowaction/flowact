<!-- Put together a page of numbers: add a card, change its width, move it, or take it out. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  DropdownMenu,
  Stack,
  Stat,
  StatLabel,
  StatValue,
  Text,
} from '@flowact/ui-vue';

const CARDS = {
  sales: ['Sales', '€11,352'],
  orders: ['Orders', '24'],
  late: ['Late', '5'],
  hours: ['Hours', '182'],
  people: ['People', '18'],
} as const;
type Id = keyof typeof CARDS;
interface Place {
  readonly id: Id;
  readonly wide: boolean;
}
const FIRST: readonly Place[] = [
  { id: 'sales', wide: true },
  { id: 'orders', wide: false },
  { id: 'late', wide: false },
  { id: 'hours', wide: true },
];

const places = shallowRef(FIRST);
const edit = ref(true);
const rest = computed(() =>
  (Object.keys(CARDS) as Id[]).filter(
    (id) => !places.value.some((one) => one.id === id)
  )
);
const move = (i: number, by: number) => {
  const next = [...places.value];
  [next[i], next[i + by]] = [next[i + by]!, next[i]!];
  places.value = next;
};
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="2" align="center" justify="end" wrap>
      <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
        {{ places.length }} cards
      </Text>
      <DropdownMenu
        v-if="edit"
        align="end"
        :items="rest.map((id) => ({ value: id, label: CARDS[id][0] }))"
        @select="
          (id) => {
            places = [...places, { id: id as Id, wide: false }];
          }
        "
      >
        <template #trigger="props">
          <Button size="sm" :disabled="!rest.length" v-bind="props">Add a card</Button>
        </template>
      </DropdownMenu>
      <Button size="sm" :variant="edit ? 'primary' : 'outline'" @press="edit = !edit">
        {{ edit ? 'Done' : 'Change the page' }}
      </Button>
    </Stack>
    <Columns :columns="{ base: 1, sm: 2, lg: 4 }" :gap="3">
      <Column
        v-for="({ id, wide }, i) in places"
        :key="id"
        :span="{ base: 1, sm: wide ? 2 : 1 }"
      >
        <Card :style="{ blockSize: '100%', borderStyle: edit ? 'dashed' : undefined }">
          <CardContent>
            <Stack :gap="3">
              <Stat>
                <StatLabel>{{ CARDS[id][0] }}</StatLabel>
                <StatValue>{{ CARDS[id][1] }}</StatValue>
              </Stat>
              <Stack v-if="edit" direction="row" :gap="1" wrap>
                <Button
                  size="xs"
                  :disabled="!i"
                  :aria-label="`Back: ${CARDS[id][0]}`"
                  @press="move(i, -1)"
                >
                  Back
                </Button>
                <Button
                  size="xs"
                  :disabled="i === places.length - 1"
                  :aria-label="`On: ${CARDS[id][0]}`"
                  @press="move(i, 1)"
                >
                  On
                </Button>
                <Button
                  size="xs"
                  :aria-label="`${wide ? 'Narrow' : 'Wide'}: ${CARDS[id][0]}`"
                  @press="
                    places = places.map((one) =>
                      one.id === id ? { id, wide: !wide } : one
                    )
                  "
                >
                  {{ wide ? 'Narrow' : 'Wide' }}
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  :aria-label="`Take out ${CARDS[id][0]}`"
                  @press="places = places.filter((one) => one.id !== id)"
                >
                  Take out
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Column>
    </Columns>
  </Stack>
</template>
