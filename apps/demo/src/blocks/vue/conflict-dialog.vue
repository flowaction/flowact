<!-- Two tasks want the same person. The dialog says so before anything moves, and offers three ways out. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  RadioGroup,
  Stack,
  toast,
} from '@flowact/ui-vue';

const TASKS = [
  {
    id: 'glass',
    name: 'Install the glass',
    days: 'Jan 21 to Jan 28',
    who: 'Kenji Arai',
  },
  {
    id: 'repair',
    name: 'Repair at Pier 3',
    days: 'Jan 25 to Jan 26',
    who: 'Kenji Arai',
  },
];
const WAYS = [
  {
    value: 'person',
    label: 'Give the repair to Ola',
    description: 'Ola is free on both days.',
  },
  {
    value: 'later',
    label: 'Move the repair to January 29',
    description: 'It is due on February 1.',
  },
  {
    value: 'both',
    label: 'Keep both',
    description: 'Kenji has 16 hours of work on two days.',
  },
];

const way = ref('person');
const done = ref<string>();
const open = ref(false);
const tasks = computed(() =>
  TASKS.map((one) =>
    one.id !== 'repair'
      ? one
      : done.value === 'person'
        ? { ...one, who: 'Ola Berg' }
        : done.value === 'later'
          ? { ...one, days: 'Jan 29 to Feb 1' }
          : one
  )
);
const clash = computed(() => !done.value || done.value === 'both');
</script>

<template>
  <Stack :gap="3">
    <ItemList divided>
      <li v-for="one in tasks" :key="one.id">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{{ one.name }}</ItemTitle>
            <ItemDescription>{{ one.days }}, {{ one.who }}</ItemDescription>
          </ItemContent>
          <ItemActions v-if="clash">
            <Badge size="sm" tone="warning">Same person</Badge>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Stack direction="row" :gap="2">
      <Dialog title="Kenji is booked twice" size="sm" v-model:open="open">
        <template #trigger="props">
          <Button variant="primary" :disabled="!clash" v-bind="props">Solve it</Button>
        </template>
        <template #default>
          <Stack :gap="4">
            <Alert tone="warning">
              <AlertTitle>January 25 and 26</AlertTitle>
              <AlertDescription>
                Install the glass and Repair at Pier 3 are on the same days.
              </AlertDescription>
            </Alert>
            <RadioGroup label="What to do" :items="WAYS" v-model="way" variant="card" />
            <Stack direction="row" :gap="2" justify="end">
              <Button variant="ghost" @press="open = false">Not now</Button>
              <Button
                variant="primary"
                @press="
                  done = way;
                  open = false;
                  toast.success(
                    way === 'both' ? 'Both stay with Kenji' : 'Nobody is booked twice'
                  );
                "
              >
                Do it
              </Button>
            </Stack>
          </Stack>
        </template>
      </Dialog>
      <Button v-if="done" variant="ghost" @press="done = undefined">Start again</Button>
    </Stack>
  </Stack>
</template>
