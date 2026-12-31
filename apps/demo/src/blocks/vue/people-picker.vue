<!-- Choose several people by name or by team, and see who is chosen. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { Checkbox, SearchInput, Stack, Tag, Text } from '@flowact/ui-vue';

const PEOPLE = [
  { name: 'Hana Seo', team: 'Office' },
  { name: 'Clara Mendes', team: 'Office' },
  { name: 'Kenji Arai', team: 'Glass' },
  { name: 'Mei Tanaka', team: 'Glass' },
  { name: 'Ola Berg', team: 'Wood' },
  { name: 'Lena Voss', team: 'Wood' },
];
const TEAMS = [...new Set(PEOPLE.map(({ team }) => team))];

const chosen = shallowRef<readonly string[]>(['Hana Seo', 'Kenji Arai']);
const word = ref('');
const shown = computed(() =>
  PEOPLE.filter(({ name, team }) =>
    `${name} ${team}`.toLowerCase().includes(word.value.trim().toLowerCase())
  )
);
const put = (names: readonly string[], on: boolean) => {
  chosen.value = on
    ? [...new Set([...chosen.value, ...names])]
    : chosen.value.filter((name) => !names.includes(name));
};
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 480px; margin-inline: auto">
    <Stack
      direction="row"
      :gap="2"
      wrap
      role="group"
      aria-label="Chosen"
      style="min-block-size: 28px"
    >
      <template v-if="chosen.length">
        <Tag
          v-for="name in chosen"
          :key="name"
          :label="name"
          removable
          @remove="put([name], false)"
        />
      </template>
      <Text v-else tone="muted">Nobody yet</Text>
    </Stack>
    <SearchInput aria-label="Find people" placeholder="Name or team" v-model="word" />
    <template v-for="team in TEAMS" :key="team">
      <Stack
        v-if="
          shown.filter((one) => one.team === team).map(({ name }) => name).length > 0
        "
        :gap="2"
      >
        <Checkbox
          :label="`${team}, ${
            shown
              .filter((one) => one.team === team)
              .map(({ name }) => name)
              .filter((name) => chosen.includes(name)).length
          } of ${shown.filter((one) => one.team === team).map(({ name }) => name).length}`"
          :model-value="
            shown
              .filter((one) => one.team === team)
              .map(({ name }) => name)
              .filter((name) => chosen.includes(name)).length ===
            shown.filter((one) => one.team === team).map(({ name }) => name).length
          "
          :indeterminate="
            shown
              .filter((one) => one.team === team)
              .map(({ name }) => name)
              .filter((name) => chosen.includes(name)).length > 0 &&
            shown
              .filter((one) => one.team === team)
              .map(({ name }) => name)
              .filter((name) => chosen.includes(name)).length <
              shown.filter((one) => one.team === team).map(({ name }) => name).length
          "
          @update:model-value="
            (next) =>
              put(
                shown.filter((one) => one.team === team).map(({ name }) => name),
                next
              )
          "
        />
        <Stack :gap="2" style="padding-inline-start: 26px">
          <Stack
            v-for="name in shown
              .filter((one) => one.team === team)
              .map(({ name }) => name)"
            :key="name"
            direction="row"
            :gap="2"
            align="center"
          >
            <Checkbox
              :label="name"
              :model-value="chosen.includes(name)"
              @update:model-value="(next) => put([name], next)"
            />
          </Stack>
        </Stack>
      </Stack>
    </template>
    <Text v-if="!shown.length" role="status" tone="muted">Nobody has that name.</Text>
  </Stack>
</template>
