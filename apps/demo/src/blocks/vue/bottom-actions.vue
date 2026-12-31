<!-- Actions that wait at the lower edge while the page scrolls, and say what they count. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Button,
  Checkbox,
  Heading,
  Progress,
  ScrollArea,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const ROOMS = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  name: `Room ${i + 1}`,
  panes: 2 + ((i * 5) % 4),
}));

const done = shallowRef<readonly number[]>([1, 2]);
const panes = computed(() =>
  ROOMS.filter(({ id }) => done.value.includes(id)).reduce(
    (sum, one) => sum + one.panes,
    0
  )
);
</script>

<template>
  <div
    style="
      display: grid;
      grid-template-rows: minmax(0, 1fr) auto;
      block-size: 380px;
      max-inline-size: 520px;
      margin-inline: auto;
      border: 1px solid var(--fs-border);
      border-radius: 10px;
      overflow: hidden;
    "
  >
    <ScrollArea label="Rooms">
      <Stack :gap="3" style="padding: 16px">
        <Heading as="h3" :size="4">Which rooms are measured?</Heading>
        <Checkbox
          v-for="{ id, name, panes: n } in ROOMS"
          :key="id"
          :label="`${name}, ${n} panes`"
          :model-value="done.includes(id)"
          @update:model-value="
            (on) => {
              done = on ? [...done, id] : done.filter((one) => one !== id);
            }
          "
        />
      </Stack>
    </ScrollArea>
    <Stack
      :gap="2"
      style="padding: 12px; border-block-start: 1px solid var(--fs-border)"
    >
      <Progress
        label="Rooms measured"
        hide-label
        size="sm"
        :value="done.length"
        :max="ROOMS.length"
      />
      <Stack direction="row" :gap="2" align="center" wrap>
        <Text role="status" size="sm" style="margin-inline-end: auto">
          {{ done.length }} of {{ ROOMS.length }} rooms, {{ panes }} panes
        </Text>
        <Button
          size="sm"
          @press="done = done.length === ROOMS.length ? [] : ROOMS.map(({ id }) => id)"
        >
          {{ done.length === ROOMS.length ? 'None' : 'All' }}
        </Button>
        <Button
          size="sm"
          variant="primary"
          :disabled="!done.length"
          @press="toast.success(`${panes} panes are ordered`)"
        >
          Order the glass
        </Button>
      </Stack>
    </Stack>
  </div>
</template>
