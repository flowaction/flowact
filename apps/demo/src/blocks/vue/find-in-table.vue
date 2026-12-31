<!-- Look for a word in all cells and step from one to the next. -->
<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import {
  Button,
  SearchInput,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
} from '@flowact/ui-vue';
import { euros, type Order, ORDERS } from './orders.ts';

const ROWS = ORDERS.slice(0, 9);
const cells = (one: Order) => [
  one.id,
  one.customer,
  one.region,
  one.state,
  euros(one.sum),
];

const word = ref('no');
const at = ref(0);
const box = useTemplateRef<HTMLDivElement>('box');
const look = computed(() => word.value.trim().toLowerCase());
const found = computed(() =>
  look.value
    ? ROWS.flatMap((one) =>
        cells(one).flatMap((text, i) =>
          text.toLowerCase().includes(look.value) ? [`${one.id} ${i}`] : []
        )
      )
    : []
);
const here = computed(() => found.value[at.value]);
const go = (step: number) => {
  const foundBefore = found.value;
  const next = (at.value + step + foundBefore.length) % foundBefore.length;
  at.value = next;
  box.value
    ?.querySelector(`[data-cell="${foundBefore[next]}"]`)
    ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="2" align="center" wrap>
      <div style="inline-size: 240px">
        <SearchInput
          aria-label="Find in the table"
          :model-value="word"
          @update:model-value="
            (next) => {
              word = next;
              at = 0;
            }
          "
        />
      </div>
      <Text size="sm" tone="muted" role="status">{{
        look ? (found.length ? `${at + 1} of ${found.length}` : 'Not found') : ''
      }}</Text>
      <Button size="sm" :disabled="!found.length" @press="go(-1)">Back</Button
      ><Button size="sm" :disabled="!found.length" @press="go(1)">Next</Button>
    </Stack>
    <div ref="box">
      <TableScroll label="Orders" style="max-block-size: 260px"
        ><Table sticky style="white-space: nowrap">
          <TableHeader
            ><TableRow
              ><TableHead
                v-for="head in ['Order', 'Customer', 'Region', 'State']"
                :key="head"
                >{{ head }}</TableHead
              ><TableHead align="end">Sum</TableHead></TableRow
            ></TableHeader
          >
          <TableBody
            ><TableRow v-for="one in ROWS" :key="one.id"
              ><TableCell
                v-for="(text, i) in cells(one)"
                :key="i"
                :data-cell="`${one.id} ${i}`"
                :align="i === 4 ? 'end' : 'start'"
                ><template v-if="(look ? text.toLowerCase().indexOf(look) : -1) < 0">{{
                  text
                }}</template
                ><template v-else
                  >{{ text.slice(0, look ? text.toLowerCase().indexOf(look) : -1)
                  }}<mark
                    :style="{
                      borderRadius: '2px',
                      color: 'inherit',
                      background: `color-mix(in oklab, var(--fs-primary) ${here === `${one.id} ${i}` ? 45 : 18}%, transparent)`,
                    }"
                    >{{
                      text.slice(
                        look ? text.toLowerCase().indexOf(look) : -1,
                        (look ? text.toLowerCase().indexOf(look) : -1) + look.length
                      )
                    }}</mark
                  >{{
                    text.slice(
                      (look ? text.toLowerCase().indexOf(look) : -1) + look.length
                    )
                  }}</template
                ></TableCell
              ></TableRow
            ></TableBody
          >
        </Table></TableScroll
      >
    </div>
  </Stack>
</template>
