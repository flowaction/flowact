<!-- The small steps of a task, how many are done, and a line to write the next one. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Form,
  IconButton,
  Input,
  Progress,
  Stack,
  Text,
} from '@flowact/ui-vue';

interface Step {
  readonly id: number;
  readonly text: string;
  readonly done: boolean;
}
const FIRST: readonly Step[] = [
  'Measure the five openings',
  'Order the crane for Thursday',
  'Cover the floor',
  'Set in the first pane',
].map((text, i) => ({ id: i, text, done: i < 2 }));

const steps = shallowRef(FIRST);
const text = ref('');
const hide = ref(false);
const done = computed(() => steps.value.filter((one) => one.done).length);
const add = () => {
  if (!text.value.trim()) return;
  steps.value = [
    ...steps.value,
    {
      id: Math.max(-1, ...steps.value.map(({ id }) => id)) + 1,
      text: text.value.trim(),
      done: false,
    },
  ];
  text.value = '';
};
</script>

<template>
  <Card style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Install the glass</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack :gap="2">
          <Stack direction="row" :gap="2" align="center" justify="between">
            <Text size="sm" tone="muted" role="status">
              {{ done }} of {{ steps.length }} done
            </Text>
            <Button
              size="sm"
              variant="ghost"
              :aria-pressed="hide"
              @press="hide = !hide"
            >
              Hide what is done
            </Button>
          </Stack>
          <Progress
            label="Steps done"
            hide-label
            size="sm"
            :value="done"
            :max="Math.max(1, steps.length)"
            :tone="done === steps.length ? 'success' : 'primary'"
          />
        </Stack>
        <Stack as="ul" :gap="2" style="margin: 0; padding: 0; list-style: none">
          <Stack
            v-for="one in steps.filter((one) => !hide || !one.done)"
            :key="one.id"
            as="li"
            direction="row"
            :gap="2"
            align="center"
            justify="between"
          >
            <Checkbox
              :label="one.text"
              :model-value="one.done"
              @update:model-value="
                (on) => {
                  steps = steps.map((is) => (is === one ? { ...is, done: on } : is));
                }
              "
            />
            <IconButton
              size="sm"
              variant="ghost"
              :label="`Remove: ${one.text}`"
              @press="steps = steps.filter((is) => is !== one)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </IconButton>
          </Stack>
        </Stack>
        <Form @submit="add">
          <Stack direction="row" :gap="2">
            <Input
              aria-label="Next step"
              placeholder="Next step"
              v-model="text"
              style="flex: 1"
            />
            <Button type="submit">Add</Button>
          </Stack>
        </Form>
      </Stack>
    </CardContent>
  </Card>
</template>
