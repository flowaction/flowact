<!-- The tasks that decide the end of the plan, and how long the others can wait. Move a bar and the list follows. -->
<script setup lang="ts">
import { ref, shallowRef, useTemplateRef, watchEffect } from 'vue';
import { Gantt } from '@flowact/vue';
import {
  Badge,
  Column,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Stack,
  Switch,
} from '@flowact/ui-vue';
import { at, calendar, columns, DAY, fields, isTask, makePlan } from './plan.ts';

const TODAY = at(1, 19, 8);

const { store, scheduler } = makePlan();
const on = ref(true);
const gantt = useTemplateRef<InstanceType<typeof Gantt>>('gantt');
const spare = shallowRef<readonly { name: string; days: number }[]>([]);
watchEffect(
  (onCleanup) => {
    const read = () => {
      const plan = gantt.value?.engine?.getSchedule();
      const tasks = plan?.ok ? plan.tasks : undefined;
      spare.value = store
        .ids()
        .map((id) => store.get(id)!)
        .filter((one) => isTask(one) && (one.progress ?? 0) < 1)
        .map(({ id, name }) => ({
          name,
          days: Math.round((tasks?.get(id)?.totalSlack ?? 0) / DAY),
        }))
        .sort((a, b) => a.days - b.days);
    };
    read();
    onCleanup(store.subscribe(read));
  },
  { flush: 'post' }
);
</script>

<template>
  <Stack :gap="4">
    <Switch label="Show the critical path" v-model="on" />
    <Columns :columns="{ base: 1, md: 3 }" :gap="4">
      <Column :span="{ base: 1, md: 2 }">
        <div style="height: 340px">
          <Gantt
            ref="gantt"
            :store="store"
            :fields="fields"
            :scheduler="scheduler"
            :calendar="calendar"
            :columns="columns"
            tree-column="name"
            :grid-width="180"
            zoom="week"
            :now="() => TODAY"
            :critical="on"
            zone="UTC"
            locale="en-US"
            label="Greenhouse retrofit"
          />
        </div>
      </Column>
      <Column>
        <ItemList divided>
          <li v-for="{ name, days } in spare" :key="name">
            <Item size="sm">
              <ItemContent>
                <ItemTitle>{{ name }}</ItemTitle>
              </ItemContent>
              <ItemActions>
                <Badge v-if="days > 0" size="sm" tone="success">
                  Can wait {{ days }} {{ days === 1 ? 'day' : 'days' }}
                </Badge>
                <Badge v-else size="sm" tone="danger">Cannot wait</Badge>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
      </Column>
    </Columns>
  </Stack>
</template>
