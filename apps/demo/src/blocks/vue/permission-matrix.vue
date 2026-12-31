<!-- What each role may do, as boxes. Turning on a right that needs another turns on both. -->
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
} from '@flowact/ui-vue';

const ROLES = ['Owner', 'Lead', 'Member', 'Guest'];
const RIGHTS = [
  { id: 'read', name: 'See the plan' },
  { id: 'write', name: 'Change tasks', needs: 'read' },
  { id: 'people', name: 'Give work to people', needs: 'write' },
  { id: 'delete', name: 'Delete a project', needs: 'write' },
];
const FIRST: Readonly<Record<string, readonly string[]>> = {
  Owner: RIGHTS.map(({ id }) => id),
  Lead: ['read', 'write', 'people'],
  Member: ['read', 'write'],
  Guest: ['read'],
};
const needed = (id: string): string[] => {
  const up = RIGHTS.find((one) => one.id === id)?.needs;
  return up ? [up, ...needed(up)] : [];
};

const may = shallowRef(FIRST);
const saved = shallowRef(FIRST);
const turn = (role: string, id: string, on: boolean) => {
  may.value = {
    ...may.value,
    [role]: on
      ? [...new Set([...may.value[role]!, id, ...needed(id)])]
      : may.value[role]!.filter((one) => one !== id && !needed(one).includes(id)),
  };
};
const count = computed(() =>
  ROLES.reduce(
    (sum, role) =>
      sum +
      RIGHTS.filter(
        ({ id }) => may.value[role]!.includes(id) !== saved.value[role]!.includes(id)
      ).length,
    0
  )
);
</script>

<template>
  <Stack :gap="3">
    <TableScroll label="Rights of each role">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Right</TableHead>
            <TableHead v-for="role in ROLES" :key="role" align="center">
              {{ role }}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ id, name } in RIGHTS" :key="id">
            <TableCell>{{ name }}</TableCell>
            <TableCell v-for="role in ROLES" :key="role" align="center">
              <Checkbox
                :aria-label="`${role}: ${name}`"
                :model-value="may[role]!.includes(id)"
                :disabled="role === 'Owner'"
                @update:model-value="(on) => turn(role, id, on)"
              />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
    <Stack direction="row" :gap="2" align="center" justify="between" wrap>
      <Text tone="muted" size="sm">An owner can always do everything.</Text>
      <Stack direction="row" :gap="2" align="center">
        <Badge v-if="count > 0" tone="warning" role="status">{{ count }} changed</Badge>
        <Button :disabled="!count" @press="may = saved">Undo</Button>
        <Button
          variant="primary"
          :disabled="!count"
          @press="
            saved = may;
            toast.success('Rights saved');
          "
        >
          Save
        </Button>
      </Stack>
    </Stack>
  </Stack>
</template>
