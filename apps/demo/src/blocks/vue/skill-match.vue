<!-- Who can do this job: the people in order of what they know and when they are free. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Avatar,
  Badge,
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Tag,
  Text,
} from '@flowact/ui-vue';

const NEEDS = ['Glass', 'Heights', 'Crane'];
const PEOPLE = [
  { name: 'Kenji Arai', knows: ['Glass', 'Heights', 'Crane'], free: 24 },
  { name: 'Ola Berg', knows: ['Heights', 'Crane', 'Wood'], free: 40 },
  { name: 'Lena Voss', knows: ['Glass', 'Heights'], free: 32 },
  { name: 'Ines Moreau', knows: ['Heights', 'Cables'], free: 40 },
];
const HOURS = 24;

const needs = shallowRef<readonly string[]>(NEEDS);
const chosen = ref<string>();
const fit = (one: (typeof PEOPLE)[number]) =>
  needs.value.filter((need) => one.knows.includes(need)).length * 2 +
  Math.min(one.free / HOURS, 1);
const order = computed(() => [...PEOPLE].sort((a, b) => fit(b) - fit(a)));
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 640px; margin-inline: auto">
    <Stack direction="row" :gap="2" align="center" wrap>
      <Text weight="medium">Set the roof glass, {{ HOURS }} hours. Needs</Text>
      <Tag
        v-for="need in NEEDS"
        :key="need"
        :label="need"
        selectable
        :selected="needs.includes(need)"
        @update:selected="
          (on) => {
            needs = on ? [...needs, need] : needs.filter((one) => one !== need);
          }
        "
      />
    </Stack>
    <ItemList divided>
      <li v-for="(one, i) in order" :key="one.name">
        <Item style="flex-wrap: wrap">
          <ItemMedia><Avatar :name="one.name" decorative /></ItemMedia>
          <ItemContent style="flex: 1 1 200px">
            <ItemTitle>
              {{ one.name }}
              <Badge v-if="i === 0" size="sm" tone="success">Best fit</Badge>
            </ItemTitle>
            <ItemDescription>
              {{
                needs.filter((need) => !one.knows.includes(need)).length
                  ? `Does not know ${needs
                      .filter((need) => !one.knows.includes(need))
                      .join(' or ')
                      .toLowerCase()}`
                  : 'Knows all of it'
              }},
              {{
                one.free < HOURS
                  ? `only ${one.free} hours free`
                  : `${one.free} hours free`
              }}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              size="sm"
              :variant="chosen === one.name ? 'primary' : 'outline'"
              :aria-pressed="chosen === one.name"
              :aria-label="`${chosen === one.name ? 'Chosen' : 'Choose'}: ${one.name}`"
              @press="chosen = chosen === one.name ? undefined : one.name"
            >
              {{ chosen === one.name ? 'Chosen' : 'Choose' }}
            </Button>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
  </Stack>
</template>
