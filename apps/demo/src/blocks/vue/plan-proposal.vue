<!-- The assistant proposes a change to a plan. Before and after stand on one line of time. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  Stack,
  Text,
} from '@flowact/ui-vue';

const TASKS = [
  { id: 1, name: 'Install the glass', was: [0, 6], is: [0, 6], why: '' },
  {
    id: 2,
    name: 'Connect the heating',
    was: [0, 4],
    is: [2, 6],
    why: 'Ruth is away on Monday',
  },
  {
    id: 3,
    name: 'Hang the lights',
    was: [6, 9],
    is: [4, 7],
    why: 'Can start in the west bay',
  },
  { id: 4, name: 'Final check', was: [9, 12], is: [7, 10], why: 'Follows the lights' },
] as const;
const DAYS = 12;

const taken = shallowRef<readonly number[]>([2, 3, 4]);
const said = ref(false);
const end = computed(() =>
  Math.max(...TASKS.map((one) => (taken.value.includes(one.id) ? one.is : one.was)[1]))
);
</script>

<template>
  <Card style="max-inline-size: 680px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Two days earlier, with the same people</CardTitle>
      <CardDescription>Take what you like. Nothing has moved yet.</CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack v-for="{ id, name, was, is, why } in TASKS" :key="id" :gap="1">
          <Stack direction="row" :gap="2" align="center" justify="between">
            <Checkbox
              v-if="was[0] !== is[0]"
              :label="name"
              :disabled="said"
              :model-value="taken.includes(id)"
              @update:model-value="
                (next) => {
                  taken = next ? [...taken, id] : taken.filter((one) => one !== id);
                }
              "
            />
            <Text v-else>{{ name }}</Text>
            <Text size="sm" tone="muted">{{ why || 'Stays' }}</Text>
          </Stack>
          <div
            role="img"
            :aria-label="
              taken.includes(id) && was[0] !== is[0]
                ? `Day ${was[0] + 1} becomes day ${is[0] + 1}`
                : `Starts on day ${was[0] + 1}`
            "
            style="
              position: relative;
              block-size: 18px;
              background: var(--fs-item-active-bg);
              border-radius: 3px;
            "
          >
            <div
              v-if="taken.includes(id) && was[0] !== is[0]"
              :style="{
                position: 'absolute' as const,
                insetInlineStart: `${(was[0] / DAYS) * 100}%`,
                inlineSize: `${((was[1] - was[0]) / DAYS) * 100}%`,
                borderRadius: '3px',
                insetBlock: '2px',
                border: '1px dashed var(--fs-muted-fg)',
                boxSizing: 'border-box',
              }"
            />
            <div
              :style="{
                position: 'absolute' as const,
                insetInlineStart: `${((taken.includes(id) ? is : was)[0] / DAYS) * 100}%`,
                inlineSize: `${(((taken.includes(id) ? is : was)[1] - (taken.includes(id) ? is : was)[0]) / DAYS) * 100}%`,
                borderRadius: '3px',
                insetBlock: '5px',
                background: 'var(--fs-primary)',
              }"
            />
          </div>
        </Stack>
      </Stack>
    </CardContent>
    <CardFooter style="gap: 8px; flex-wrap: wrap; align-items: center">
      <Text role="status" style="margin-inline-end: auto">
        {{ said ? 'Moved. ' : ''
        }}{{
          end < DAYS
            ? `Done ${DAYS - end} ${DAYS - end === 1 ? 'day' : 'days'} earlier`
            : 'Done on the same day'
        }}
      </Text>
      <Button v-if="said" @press="said = false">Undo</Button>
      <Button v-else variant="primary" :disabled="!taken.length" @press="said = true">
        Move {{ taken.length }} {{ taken.length === 1 ? 'task' : 'tasks' }}
      </Button>
    </CardFooter>
  </Card>
</template>
