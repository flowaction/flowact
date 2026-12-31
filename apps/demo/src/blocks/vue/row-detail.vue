<!-- A row that opens to what is behind it, without leaving the table. -->
<script setup lang="ts">
import { shallowRef } from 'vue';
import {
  Badge,
  Button,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableScroll,
  toast,
  VisuallyHidden,
} from '@flowact/ui-vue';
import { dayText, euros, ORDERS, TONE } from './orders.ts';

const THINGS = ['Desk lamp', 'Step stool', 'Hall bench'];

const open = shallowRef<readonly string[]>(['A-2042']);
</script>

<template>
  <TableScroll label="Orders">
    <Table style="white-space: nowrap">
      <TableHeader>
        <TableRow>
          <TableHead><VisuallyHidden>Details</VisuallyHidden></TableHead>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>State</TableHead>
          <TableHead align="end">Sum</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <template v-for="(one, i) in ORDERS.slice(0, 5)" :key="one.id">
          <TableRow>
            <TableCell>
              <IconButton
                size="sm"
                variant="ghost"
                :label="`Details of ${one.id}`"
                :aria-expanded="open.includes(one.id)"
                @press="
                  open = open.includes(one.id)
                    ? open.filter((id) => id !== one.id)
                    : [...open, one.id]
                "
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  :style="{ rotate: open.includes(one.id) ? '90deg' : '0deg' }"
                >
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </IconButton>
            </TableCell>
            <TableCell>{{ one.id }}</TableCell>
            <TableCell>{{ one.customer }}</TableCell>
            <TableCell>
              <Badge size="sm" :tone="TONE[one.state]">{{ one.state }}</Badge>
            </TableCell>
            <TableCell align="end">{{ euros(one.sum) }}</TableCell>
          </TableRow>
          <TableRow v-if="open.includes(one.id)">
            <TableCell />
            <TableCell :colspan="4">
              <Stack
                direction="row"
                :gap="6"
                justify="between"
                wrap
                style="padding-block: 8px"
              >
                <DataList size="sm">
                  <DataListItem
                    v-for="[label, value] in [
                      ['Ordered', dayText(one.day)],
                      ['Region', one.region],
                      ['What', `${1 + (i % 3)} ${THINGS[i % 3]}`],
                    ]"
                    :key="label"
                  >
                    <DataListLabel>{{ label }}</DataListLabel>
                    <DataListValue>{{ value }}</DataListValue>
                  </DataListItem>
                </DataList>
                <Stack direction="row" :gap="2" align="end">
                  <Button size="sm" @press="toast(`A note on ${one.id}`)">
                    Add a note
                  </Button>
                  <Button size="sm" @press="toast(`${one.id} opens`)">
                    Open the order
                  </Button>
                </Stack>
              </Stack>
            </TableCell>
          </TableRow>
        </template>
      </TableBody>
    </Table>
  </TableScroll>
</template>
