<!-- A page before its first record: what will be here, and two ways to start. -->
<script setup lang="ts">
import { shallowRef } from 'vue';
import { line } from '@flowact/theme/icons/line';
import {
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyIcon,
  EmptyTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  toast,
} from '@flowact/ui-vue';

const SAMPLE = [
  ['Site survey', 'January 11 to 13'],
  ['Order the glass', 'January 14 to 15'],
  ['Install the glass', 'January 21 to 28'],
];

const tasks = shallowRef<readonly string[][]>([]);
</script>

<template>
  <Stack v-if="tasks.length" :gap="3">
    <ItemList divided>
      <li v-for="[name, days] in tasks" :key="name">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{{ name }}</ItemTitle>
            <ItemDescription>{{ days }}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button
              size="sm"
              variant="ghost"
              @press="tasks = tasks.filter((one) => one[0] !== name)"
              :aria-label="`Delete ${name}`"
            >
              Delete
            </Button>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
  </Stack>
  <Empty v-else style="margin-inline: auto">
    <EmptyIcon>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path :d="line.icons.calendar!" />
      </svg>
    </EmptyIcon>
    <EmptyTitle>No tasks yet</EmptyTitle>
    <EmptyDescription>
      Add the first one, or look around in a plan we made up.
    </EmptyDescription>
    <EmptyActions>
      <Button
        variant="primary"
        @press="
          tasks = [['New task', 'No date yet']];
          toast.success('New task added');
        "
      >
        Add a task
      </Button>
      <Button @press="tasks = SAMPLE">Use the example</Button>
    </EmptyActions>
  </Empty>
</template>
