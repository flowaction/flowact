<!-- Two lists, and what you tick moves from one to the other. -->
<script setup lang="ts">
import { shallowRef } from 'vue';
import { Column, Columns } from '@flowact/ui-vue';
import Side from './transfer-list-side.vue';

const ALL = [
  'Order',
  'Customer',
  'State',
  'Region',
  'Sum',
  'Day',
  'Paid',
  'Sent by',
  'Weight',
  'Note',
];
const FIRST = ['Order', 'Customer', 'Sum'];

const inside = shallowRef<readonly string[]>(FIRST);
</script>

<template>
  <Columns
    :columns="{ base: 1, sm: 2 }"
    :gap="4"
    style="max-inline-size: 680px; margin-inline: auto"
  >
    <Column>
      <Side
        title="Left out"
        :items="ALL.filter((one) => !inside.includes(one))"
        does="Put in the export"
        @move="
          (items) => {
            inside = [...inside, ...items];
          }
        "
      />
    </Column>
    <Column>
      <Side
        title="In the export"
        :items="inside"
        does="Leave out"
        @move="
          (items) => {
            inside = inside.filter((one) => !items.includes(one));
          }
        "
      />
    </Column>
  </Columns>
</template>
