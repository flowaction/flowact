<!-- Everything you changed in this plan, newest first. Go back to any of them. -->
<script setup lang="ts">
import { computed, onUnmounted, shallowRef } from 'vue';
import { Gantt } from '@flowact/vue';
import {
  Badge,
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Popover,
  Stack,
  Text,
} from '@flowact/ui-vue';
import { calendar, columns, DAY, fields, makePlan, at as minute } from './plan.ts';

const TODAY = minute(1, 19, 8);

const { store, scheduler } = makePlan();
const past = shallowRef<{ readonly steps: readonly string[]; readonly at: number }>({
  steps: [],
  at: 0,
});
const steps = computed(() => past.value.steps);
const at = computed(() => past.value.at);
let moving = false;
// The store tells what changed; the list keeps a name for each step.
onUnmounted(
  store.subscribe((change) => {
    if (moving) return;
    const name = change.changes[0]?.after?.name ?? 'The plan';
    past.value = {
      steps: [...past.value.steps.slice(0, past.value.at), `${name} changed`],
      at: past.value.at + 1,
    };
  })
);
const go = async (to: number) => {
  moving = true;
  for (let i = at.value; i > to; i--) await store.undo();
  for (let i = at.value; i < to; i++) await store.redo();
  moving = false;
  past.value = { steps: steps.value, at: to };
};
const longer = (id: string) =>
  store.transact((draft) =>
    draft.update(id, { duration: store.get(id)!.duration! + DAY })
  );
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 780px; margin-inline: auto">
    <Stack direction="row" :gap="2" wrap>
      <Button @press="longer('glass')">Glass, a day longer</Button>
      <Button @press="longer('heating')">Heating, a day longer</Button>
      <Popover title="What you changed" align="end">
        <template #trigger="props">
          <Button :disabled="!steps.length" v-bind="props">
            History, {{ at }} of {{ steps.length }}
          </Button>
        </template>
        <template #default>
          <ItemList
            divided
            style="inline-size: min(300px, 76vw); max-block-size: 280px; overflow: auto"
          >
            <li v-for="i in [...steps.keys()].reverse()" :key="i">
              <Item size="xs">
                <ItemContent>
                  <ItemTitle>{{ steps[i] }}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Badge v-if="i + 1 === at" size="sm">Now</Badge>
                  <Button
                    v-else
                    size="sm"
                    variant="ghost"
                    @press="go(i + 1)"
                    :aria-label="`Go to step ${i + 1}, ${steps[i]}`"
                  >
                    Go here
                  </Button>
                </ItemActions>
              </Item>
            </li>
            <li>
              <Item size="xs">
                <ItemContent><ItemTitle>As you opened it</ItemTitle></ItemContent>
                <ItemActions>
                  <Badge v-if="at === 0" size="sm">Now</Badge>
                  <Button v-else size="sm" variant="ghost" @press="go(0)">
                    Go here
                  </Button>
                </ItemActions>
              </Item>
            </li>
          </ItemList>
        </template>
      </Popover>
    </Stack>
    <div style="height: 330px">
      <Gantt
        :store="store"
        :fields="fields"
        :scheduler="scheduler"
        :calendar="calendar"
        :columns="columns"
        tree-column="name"
        :grid-width="180"
        zoom="week"
        :now="() => TODAY"
        zone="UTC"
        locale="en-US"
        label="Greenhouse retrofit"
      />
    </div>
    <Text tone="muted" size="sm">
      Drag a bar, or press a button, then open the history.
    </Text>
  </Stack>
</template>
