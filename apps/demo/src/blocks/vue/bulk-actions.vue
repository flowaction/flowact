<!-- Pick rows, and a bar says how many and what can be done with them. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Checkbox,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  Text,
  toast,
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
} from '@flowact/ui-vue';
import { euros, type Order, ORDERS, TONE } from './orders.ts';

const orders = shallowRef<readonly Order[]>(ORDERS.slice(0, 6));
const picked = shallowRef<readonly string[]>(['A-2042', 'A-2044']);
const all = computed(
  () => orders.value.length > 0 && picked.value.length === orders.value.length
);
const change = (next: readonly Order[], said: string) => {
  const ordersBefore = orders.value;
  orders.value = next;
  picked.value = [];
  toast(said, {
    action: {
      label: 'Undo',
      onPress: () => {
        orders.value = ordersBefore;
      },
    },
  });
};
</script>

<template>
  <Stack :gap="3">
    <TableScroll label="Orders">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label="Pick every order"
                :model-value="all"
                :indeterminate="!all && picked.length > 0"
                @update:model-value="picked = all ? [] : orders.map(({ id }) => id)"
              />
            </TableHead>
            <TableHead>Order</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>State</TableHead>
            <TableHead align="end">Sum</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            v-for="one in orders"
            :key="one.id"
            :selected="picked.includes(one.id)"
          >
            <TableCell>
              <Checkbox
                :aria-label="`Pick ${one.id}`"
                :model-value="picked.includes(one.id)"
                @update:model-value="
                  picked = picked.includes(one.id)
                    ? picked.filter((id) => id !== one.id)
                    : [...picked, one.id]
                "
              />
            </TableCell>
            <TableCell>{{ one.id }}</TableCell>
            <TableCell>{{ one.customer }}</TableCell>
            <TableCell>
              <Badge size="sm" :tone="TONE[one.state]">{{ one.state }}</Badge>
            </TableCell>
            <TableCell align="end">{{ euros(one.sum) }}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Stack direction="row" justify="center" style="min-block-size: 50px">
      <Toolbar
        v-if="picked.length"
        label="Picked orders"
        style="inline-size: fit-content"
      >
        <Text size="sm" weight="medium" role="status" style="padding-inline: 8px">
          {{ picked.length }} picked
        </Text>
        <ToolbarSeparator />
        <ToolbarButton
          @press="
            change(
              orders.map((one) =>
                picked.includes(one.id) ? { ...one, state: 'Sent' } : one
              ),
              `${picked.length} marked as sent`
            )
          "
        >
          Mark as sent
        </ToolbarButton>
        <ToolbarButton
          tone="danger"
          @press="
            change(
              orders.filter((one) => !picked.includes(one.id)),
              `${picked.length} deleted`
            )
          "
        >
          Delete
        </ToolbarButton>
        <ToolbarButton @press="picked = []">Clear</ToolbarButton>
      </Toolbar>
      <Text v-else-if="orders.length" tone="muted" size="sm">
        Pick a row to work with it.
      </Text>
      <Button v-else @press="orders = ORDERS.slice(0, 6)">Bring the orders back</Button>
    </Stack>
  </Stack>
</template>
