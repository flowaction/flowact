<!-- The menus of an editor: every command by name, with its keys, its state, and what is not possible. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { Menubar, Stack, Text, Textarea } from '@flowact/ui-vue';

const START = 'Order the glass.\nSet it in.';

const text = shallowRef(START);
const past = shallowRef<readonly string[]>([]);
const wide = ref(false);
const size = ref('14');
const change = (next: string) => {
  past.value = [...past.value, text.value];
  text.value = next;
};
const act = (what: string) => {
  if (what === 'new') change('');
  if (what === 'undo') {
    text.value = past.value.at(-1)!;
    past.value = past.value.slice(0, -1);
  }
  if (what === 'date') change(`${text.value}\nJanuary 19, 2027`);
  if (what === 'list')
    change(
      text.value
        .split('\n')
        .map((line, i) => `${i + 1}. ${line}`)
        .join('\n')
    );
};
const menus = computed(() => [
  {
    label: 'File',
    items: [
      { value: 'new', label: 'New' },
      { value: 'print', label: 'Print', onSelect: () => print() },
    ],
  },
  {
    label: 'Edit',
    items: [{ value: 'undo', label: 'Undo', disabled: !past.value.length }],
  },
  {
    label: 'Insert',
    items: [
      { value: 'date', label: 'Today' },
      { value: 'list', label: 'Numbers before the lines', disabled: !text.value },
    ],
  },
  {
    label: 'View',
    items: [
      {
        type: 'checkbox' as const,
        label: 'Wide lines',
        checked: wide.value,
        onCheckedChange: (next: boolean) => {
          wide.value = next;
        },
      },
      { type: 'separator' as const },
      {
        type: 'radio' as const,
        value: size.value,
        onChange: (next: string) => {
          size.value = next;
        },
        options: [
          { value: '14', label: 'Small letters' },
          { value: '18', label: 'Large letters' },
        ],
      },
    ],
  },
]);
</script>

<template>
  <Stack :gap="3">
    <Menubar label="Note" :menus="menus" @select="act" />
    <Textarea
      aria-label="Note"
      :rows="6"
      :model-value="text"
      @update:model-value="change"
      :style="{
        inlineSize: '100%',
        maxInlineSize: wide ? 'none' : 520,
        marginInline: 'auto',
        fontSize: `${Number(size)}px`,
      }"
    />
    <Text role="status" size="sm" tone="muted">
      {{ text ? text.split('\n').length : 0 }} lines
    </Text>
  </Stack>
</template>
