<!-- Pick two or three offers and read them side by side. What is best in a row is marked. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  CheckboxGroup,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
} from '@flowact/ui-vue';
import { euros } from './orders.ts';

const OFFERS = [
  { id: 'porto', name: 'Porto Glass', price: 12_600, days: 9, years: 10, sets: 'Yes' },
  { id: 'nord', name: 'Nord Fenster', price: 13_900, days: 5, years: 15, sets: 'Yes' },
  { id: 'alba', name: 'Alba Vetro', price: 11_200, days: 21, years: 5, sets: 'No' },
];
type Offer = (typeof OFFERS)[number];
const ROWS: readonly {
  name: string;
  text: (offer: Offer) => string;
  rank?: (offer: Offer) => number;
}[] = [
  { name: 'Price', text: (one) => euros(one.price), rank: (one) => -one.price },
  { name: 'Delivery', text: (one) => `${one.days} days`, rank: (one) => -one.days },
  { name: 'Guarantee', text: (one) => `${one.years} years`, rank: (one) => one.years },
  { name: 'They set it in', text: (one) => one.sets },
];

const picked = shallowRef<readonly string[]>(['porto', 'nord']);
const only = ref(false);
const shown = computed(() => OFFERS.filter(({ id }) => picked.value.includes(id)));
const rows = computed(() =>
  ROWS.filter(({ text }) => !only.value || new Set(shown.value.map(text)).size > 1)
);
</script>

<template>
  <Stack :gap="4">
    <Stack direction="row" :gap="5" align="center" wrap>
      <CheckboxGroup
        label="Offers"
        :items="OFFERS.map(({ id, name }) => ({ value: id, label: name }))"
        v-model="picked"
      />
      <Switch label="Only what differs" v-model="only" />
    </Stack>
    <TableScroll v-if="shown.length > 1" label="Offers side by side">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Offer</TableHead>
            <TableHead v-for="{ id, name } in shown" :key="id">{{ name }}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ name, text, rank } in rows" :key="name">
            <TableCell>{{ name }}</TableCell>
            <TableCell v-for="one in shown" :key="one.id">
              {{ text(one) }}
              <Badge
                v-if="rank && rank(one) === (rank && Math.max(...shown.map(rank)))"
                size="sm"
                tone="success"
              >
                Best
              </Badge>
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell />
            <TableCell v-for="{ id, name } in shown" :key="id">
              <Button
                size="sm"
                @press="toast.success(`${name} gets the order`)"
                :aria-label="`Take it: ${name}`"
              >
                Take it
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Text v-else tone="muted">Pick two offers to compare them.</Text>
  </Stack>
</template>
