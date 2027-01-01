<!-- A page of everything that happened: by kind, by day, read or kept for later. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Avatar,
  Button,
  Empty,
  EmptyTitle,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Switch,
  Tabs,
} from '@flowact/ui-vue';

const FIRST = [
  {
    id: 1,
    kind: 'Tasks',
    who: 'Hana Seo',
    text: 'gave you Install the glass',
    day: 'Today',
    fresh: true,
    later: false,
  },
  {
    id: 2,
    kind: 'Talk',
    who: 'Ola Berg',
    text: 'asked you about the old frames',
    day: 'Today',
    fresh: true,
    later: false,
  },
  {
    id: 3,
    kind: 'Tasks',
    who: 'Ruth Okafor',
    text: 'moved Connect the heating',
    day: 'Yesterday',
    fresh: false,
    later: false,
  },
  {
    id: 4,
    kind: 'Bills',
    who: 'Clara Mendes',
    text: 'paid invoice 014',
    day: 'Yesterday',
    fresh: true,
    later: false,
  },
];
const KINDS = ['All', 'Tasks', 'Talk', 'Bills'];

const news = shallowRef(FIRST);
const kind = ref('All');
const later = ref(false);
const shown = computed(() =>
  news.value.filter(
    (one) =>
      one.later === later.value && (kind.value === 'All' || one.kind === kind.value)
  )
);
const put = (ids: readonly number[], next: Partial<(typeof FIRST)[number]>) => {
  news.value = news.value.map((one) =>
    ids.includes(one.id) ? { ...one, ...next } : one
  );
};
const fresh = computed(() =>
  shown.value.filter((one) => one.fresh).map(({ id }) => id)
);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 680px; margin-inline: auto">
    <Tabs
      label="Kinds"
      :items="
        KINDS.map((value) => ({
          value,
          label: value,
          count: news.filter(
            (one) => one.fresh && !one.later && (value === 'All' || one.kind === value)
          ).length,
        }))
      "
      v-model="kind"
    />
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Switch label="Kept for later" v-model="later" />
      <Button
        size="sm"
        variant="ghost"
        :disabled="!fresh.length"
        @press="put(fresh, { fresh: false })"
      >
        I read these
      </Button>
    </Stack>
    <template v-if="shown.length">
      <Stack
        v-for="day in [...new Set(shown.map((one) => one.day))]"
        :key="day"
        :gap="2"
      >
        <Heading as="h3" :size="4">{{ day }}</Heading>
        <ItemList divided>
          <li
            v-for="{ id, who, text, fresh: isNew } in shown.filter(
              (one) => one.day === day
            )"
            :key="id"
          >
            <Item size="sm" style="flex-wrap: wrap">
              <ItemMedia><Avatar :name="who" size="sm" decorative /></ItemMedia>
              <ItemContent style="flex: 1 1 180px">
                <ItemTitle
                  :style="{ whiteSpace: 'normal', fontWeight: isNew ? 700 : 400 }"
                >
                  {{ who }} {{ text }}
                </ItemTitle>
              </ItemContent>
              <ItemActions>
                <Button
                  size="xs"
                  variant="ghost"
                  :aria-label="`${isNew ? 'Read' : 'Not read'}: ${who} ${text}`"
                  @press="put([id], { fresh: !isNew })"
                >
                  {{ isNew ? 'Read' : 'Not read' }}
                </Button>
                <Button
                  size="xs"
                  :aria-label="`${later ? 'Back' : 'Later'}: ${who} ${text}`"
                  @press="put([id], { later: !later })"
                >
                  {{ later ? 'Back' : 'Later' }}
                </Button>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
      </Stack>
    </template>
    <Empty v-else style="margin-inline: auto">
      <EmptyTitle>{{ later ? 'Nothing is kept' : 'Nothing new here' }}</EmptyTitle>
    </Empty>
  </Stack>
</template>
