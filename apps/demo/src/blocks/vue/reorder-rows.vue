<!-- Rows in an order people choose, with a grip to drag and buttons for the keyboard. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemMedia,
  ItemTitle,
  Stack,
  Text,
} from '@flowact/ui-vue';

const FIRST = [
  'Order the glass',
  'Remove old frames',
  'Install the glass',
  'Connect the heating',
  'Hang the lights',
];

const rows = shallowRef(FIRST);
const held = ref<string>();
const said = ref('');
const move = (name: string, to: number) => {
  const next = rows.value.filter((one) => one !== name);
  next.splice(to, 0, name);
  rows.value = next;
  said.value = `${name} is number ${to + 1}`;
};
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 560px; margin-inline: auto">
    <ItemList divided>
      <li
        v-for="(name, i) in rows"
        :key="name"
        draggable
        @dragstart="
          (event) => {
            event.dataTransfer!.setData('text/plain', name);
            event.dataTransfer!.effectAllowed = 'move';
            held = name;
          }
        "
        @dragend="held = undefined"
        @dragover="(event) => held && event.preventDefault()"
        @dragenter="held && held !== name && move(held, i)"
        @drop="(event) => event.preventDefault()"
        :style="{ opacity: held === name ? 0.45 : 1, cursor: 'grab' }"
      >
        <Item size="sm">
          <ItemMedia>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="8" cy="5" r="2" />
              <circle cx="16" cy="5" r="2" />
              <circle cx="8" cy="12" r="2" />
              <circle cx="16" cy="12" r="2" />
              <circle cx="8" cy="19" r="2" />
              <circle cx="16" cy="19" r="2" />
            </svg>
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{{ i + 1 }}. {{ name }}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Button
              size="sm"
              variant="ghost"
              :disabled="!i"
              :aria-label="`Up: ${name}`"
              @press="move(name, i - 1)"
            >
              Up
            </Button>
            <Button
              size="sm"
              variant="ghost"
              :disabled="i === rows.length - 1"
              :aria-label="`Down: ${name}`"
              @press="move(name, i + 1)"
            >
              Down
            </Button>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Stack direction="row" :gap="3" align="center" justify="between">
      <Text role="status" size="sm" tone="muted">
        {{ said || 'Drag a row, or use its buttons' }}
      </Text>
      <Button
        size="sm"
        variant="ghost"
        :disabled="rows === FIRST"
        @press="
          rows = FIRST;
          said = 'As before';
        "
      >
        As before
      </Button>
    </Stack>
  </Stack>
</template>
