<!-- Write a task in one line. The day and the person are read out of it as you type. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Stack,
  Text,
} from '@flowact/ui-vue';

const PEOPLE = ['Hana', 'Ola', 'Kenji', 'Ruth', 'Ines'];
const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'today',
  'tomorrow',
];
interface Task {
  readonly name: string;
  readonly who?: string | undefined;
  readonly day?: string | undefined;
  readonly soon: boolean;
}
/** `Call Porto friday @kenji !` is a name, a day, a person, and a hurry. */
function read(line: string): Task {
  const words = line.trim().split(/\s+/);
  const who = words
    .map((word) =>
      PEOPLE.find((name) => word.toLowerCase() === `@${name.toLowerCase()}`)
    )
    .find(Boolean);
  const day = words.find((word) => DAYS.includes(word.toLowerCase()));
  const name = words
    .filter(
      (word) =>
        word !== day && word !== '!' && word.toLowerCase() !== `@${who?.toLowerCase()}`
    )
    .join(' ');
  return {
    name,
    who,
    day: day && day[0]!.toUpperCase() + day.slice(1).toLowerCase(),
    soon: words.includes('!'),
  };
}

const line = ref('Call Porto Glass friday @kenji !');
const tasks = shallowRef<readonly Task[]>([
  { name: 'Order the door', who: 'Ola', day: 'Monday', soon: false },
]);
const task = computed(() => read(line.value));
const add = () => {
  if (!task.value.name) return;
  tasks.value = [task.value, ...tasks.value];
  line.value = '';
};
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 600px; margin-inline: auto">
    <Form @submit="add">
      <Stack :gap="2">
        <Stack direction="row" :gap="2" align="end">
          <div style="flex: 1">
            <Field
              label="New task"
              description="A day, @ and a name, ! when it is soon"
            >
              <Input v-model="line" autocomplete="off" />
            </Field>
          </div>
        </Stack>
        <Stack
          direction="row"
          :gap="2"
          align="center"
          wrap
          style="min-block-size: 34px"
        >
          <Text style="flex: 1" :tone="!task.name ? ('muted' as const) : undefined">
            {{ task.name || 'Write what has to be done' }}
          </Text>
          <Badge v-if="task.day" size="sm" tone="info">{{ task.day }}</Badge>
          <Badge v-if="task.who" size="sm" tone="primary">{{ task.who }}</Badge>
          <Badge v-if="task.soon" size="sm" tone="danger">Soon</Badge>
          <Button type="submit" size="sm" variant="primary" :disabled="!task.name">
            Add
          </Button>
        </Stack>
      </Stack>
    </Form>
    <ItemList divided aria-label="Tasks">
      <li v-for="(one, i) in tasks" :key="tasks.length - i">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{{ one.name }}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Badge v-if="one.day" size="sm" tone="info">{{ one.day }}</Badge>
            <Badge v-if="one.who" size="sm" tone="primary">{{ one.who }}</Badge>
            <Badge v-if="one.soon" size="sm" tone="danger">Soon</Badge>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
  </Stack>
</template>
