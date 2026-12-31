<!-- Proposed moves that take the load off people. Take each one or leave it. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Column,
  Columns,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Progress,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-vue';

const MOVES = [
  { id: 1, what: 'Repair at Pier 3', from: 'Kenji Arai', to: 'Lena Voss', hours: 12 },
  { id: 2, what: 'New frames, east', from: 'Ola Berg', to: 'Tomas Berg', hours: 8 },
  { id: 3, what: 'Order the lamps', from: 'Kenji Arai', to: 'Ines Moreau', hours: 6 },
];
const LOAD: Readonly<Record<string, number>> = {
  'Kenji Arai': 52,
  'Ola Berg': 48,
  'Lena Voss': 20,
  'Tomas Berg': 30,
  'Ines Moreau': 32,
};

const taken = shallowRef<readonly number[]>([1, 2, 3]);
const done = ref(false);
const after = (who: string) =>
  LOAD[who]! +
  MOVES.filter(({ id }) => taken.value.includes(id)).reduce(
    (sum, one) =>
      sum + (one.to === who ? one.hours : one.from === who ? -one.hours : 0),
    0
  );
const over = computed(() => Object.keys(LOAD).filter((who) => after(who) > 40).length);
</script>

<template>
  <Columns :columns="{ base: 1, md: 2 }" :gap="5">
    <Column>
      <Stack :gap="3">
        <Heading as="h3" :size="4">Three moves</Heading>
        <ItemList divided>
          <li v-for="{ id, what, from, to, hours } in MOVES" :key="id">
            <Item size="sm">
              <ItemContent>
                <ItemTitle>{{ what }}, {{ hours }} hours</ItemTitle>
                <ItemDescription>From {{ from }} to {{ to }}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Switch
                  :aria-label="`Move ${what}`"
                  :disabled="done"
                  :model-value="taken.includes(id)"
                  @update:model-value="
                    (on) => {
                      taken = on ? [...taken, id] : taken.filter((one) => one !== id);
                    }
                  "
                />
              </ItemActions>
            </Item>
          </li>
        </ItemList>
        <Stack direction="row" :gap="2" justify="end">
          <Button v-if="done" @press="done = false">Undo</Button>
          <Button
            v-else
            variant="primary"
            :disabled="!taken.length"
            @press="done = true"
          >
            Move {{ taken.length }}
          </Button>
        </Stack>
      </Stack>
    </Column>
    <Column>
      <Stack :gap="3">
        <Text role="status" weight="medium">
          {{ done ? 'Moved. ' : ''
          }}{{
            over
              ? `${over} ${over === 1 ? 'person has' : 'people have'} too much`
              : 'Nobody has too much'
          }}
        </Text>
        <Stack v-for="[who, now] in Object.entries(LOAD)" :key="who" :gap="1">
          <Stack direction="row" justify="between">
            <Text size="sm">{{ who }}</Text>
            <Text size="sm" tone="muted">
              {{
                after(who) === now ? `${now} hours` : `${now}, then ${after(who)} hours`
              }}
            </Text>
          </Stack>
          <Progress
            :label="`Hours of ${who}`"
            hide-label
            size="sm"
            :value="Math.min(after(who), 56)"
            :max="56"
            :tone="after(who) > 40 ? 'danger' : 'primary'"
          />
        </Stack>
      </Stack>
    </Column>
  </Columns>
</template>
