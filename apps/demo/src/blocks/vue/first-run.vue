<!-- What to do first in a new workspace: four steps, one open at a time, and gone when all are done. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Collapsible,
  Progress,
  Stack,
  Text,
} from '@flowact/ui-vue';

const STEPS = [
  {
    id: 'project',
    name: 'Make your first project',
    text: 'Give it a name and the day it starts.',
    does: 'Make a project',
  },
  {
    id: 'people',
    name: 'Invite two people',
    text: 'They see the plan and what is theirs.',
    does: 'Invite people',
  },
  {
    id: 'tasks',
    name: 'Bring your tasks',
    text: 'From a table, a calendar, or by hand.',
    does: 'Choose a file',
  },
  {
    id: 'phone',
    name: 'Get the app on your phone',
    text: 'It works without a connection too.',
    does: 'Send me the link',
  },
];

const done = shallowRef<readonly string[]>(['project']);
const open = ref<string | undefined>('people');
const away = ref(false);
const finish = (id: string) => {
  const now = [...done.value, id];
  done.value = now;
  open.value = STEPS.find((one) => !now.includes(one.id))?.id;
};
const all = computed(() => done.value.length === STEPS.length);
</script>

<template>
  <Stack v-if="away" align="center">
    <Button variant="ghost" @press="away = false">Show the first steps again</Button>
  </Stack>
  <Card v-else style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">{{ all ? 'You are ready' : 'First steps' }}</CardTitle>
      <CardDescription role="status">
        {{ done.length }} of {{ STEPS.length }} done
      </CardDescription>
      <CardAction>
        <Button size="sm" variant="ghost" @press="away = true">Hide</Button>
      </CardAction>
    </CardHeader>
    <CardContent>
      <Stack :gap="3">
        <Progress
          label="First steps"
          hide-label
          size="sm"
          :value="done.length"
          :max="STEPS.length"
          :tone="all ? 'success' : 'primary'"
        />
        <Collapsible
          v-for="{ id, name, text, does } in STEPS"
          :key="id"
          :label="done.includes(id) ? `${name}, done` : name"
          :open="open === id"
          @update:open="
            (on) => {
              open = on ? id : undefined;
            }
          "
        >
          <Stack :gap="3">
            <Text tone="muted">{{ text }}</Text>
            <Stack direction="row">
              <Button
                size="sm"
                variant="primary"
                :disabled="done.includes(id)"
                @press="finish(id)"
              >
                {{ does }}
              </Button>
            </Stack>
          </Stack>
        </Collapsible>
      </Stack>
    </CardContent>
  </Card>
</template>
