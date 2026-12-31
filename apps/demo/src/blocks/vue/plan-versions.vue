<!-- Kept versions of a plan: what each one ends on and costs, and which one counts. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Dialog,
  Field,
  Form,
  Input,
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
import { euros } from './orders.ts';

const FIRST = [
  {
    id: 1,
    name: 'As agreed',
    when: 'January 4',
    end: 'February 5',
    cost: 31_200,
    tasks: 9,
  },
  {
    id: 2,
    name: 'With a crane',
    when: 'January 12',
    end: 'February 1',
    cost: 33_100,
    tasks: 10,
  },
  {
    id: 3,
    name: 'Without Saturdays',
    when: 'January 15',
    end: 'February 12',
    cost: 29_800,
    tasks: 9,
  },
];

const plans = shallowRef(FIRST);
const counts = ref(1);
const naming = ref(false);
const now = computed(() => plans.value.find(({ id }) => id === counts.value)!);
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" justify="between" wrap>
      <Text role="status">{{ now.name }} counts. It ends on {{ now.end }}.</Text>
      <Dialog title="Keep the plan as it is" size="sm" v-model:open="naming">
        <template #trigger="props">
          <Button v-bind="props">Keep this version</Button>
        </template>
        <template #default>
          <Form
            @submit="
              ({ name }) => {
                plans = [
                  ...plans,
                  { ...now, id: plans.length + 1, name: String(name), when: 'Today' },
                ];
                naming = false;
              }
            "
          >
            <Stack :gap="4">
              <Field label="Name" name="name" required><Input /></Field>
              <Button type="submit" variant="primary">Keep it</Button>
            </Stack>
          </Form>
        </template>
      </Dialog>
    </Stack>
    <TableScroll label="Versions of the plan">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
            <TableHead>Kept</TableHead>
            <TableHead>Ends</TableHead>
            <TableHead align="end">Tasks</TableHead>
            <TableHead align="end">Costs</TableHead>
            <TableHead align="end">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ id, name, when, end, cost, tasks } in plans" :key="id">
            <TableCell>{{ name }}</TableCell>
            <TableCell>{{ when }}</TableCell>
            <TableCell>{{ end }}</TableCell>
            <TableCell align="end">{{ tasks }}</TableCell>
            <TableCell align="end">
              {{ euros(cost) }}
              <Text
                v-if="id !== counts && cost !== now.cost"
                as="span"
                size="sm"
                tone="muted"
              >
                ({{ cost > now.cost ? '+' : '-'
                }}{{ euros(Math.abs(cost - now.cost)) }})
              </Text>
            </TableCell>
            <TableCell align="end">
              <Badge v-if="id === counts" tone="success">Counts</Badge>
              <Button
                v-else
                size="sm"
                :aria-label="`Use this one: ${name}`"
                @press="counts = id"
              >
                Use this one
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
