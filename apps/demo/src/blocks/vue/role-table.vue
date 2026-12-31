<!-- The people of a workspace: change a role in the row, invite again, or take someone out. The last owner stays. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  SearchInput,
  Select,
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

const FIRST = [
  { name: 'Hana Seo', mail: 'hana@example.com', role: 'owner', seen: 'Now' },
  { name: 'Ola Berg', mail: 'ola@example.com', role: 'lead', seen: 'Yesterday' },
  { name: 'Kenji Arai', mail: 'kenji@example.com', role: 'member', seen: '3 days ago' },
  { name: 'Ines Moreau', mail: 'ines@example.com', role: 'member', seen: '' },
];
const ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'lead', label: 'Lead' },
  { value: 'member', label: 'Member' },
];

const people = shallowRef(FIRST);
const word = ref('');
const owners = computed(
  () => people.value.filter(({ role }) => role === 'owner').length
);
const shown = computed(() =>
  people.value.filter(({ name, mail }) =>
    `${name} ${mail}`.toLowerCase().includes(word.value.trim().toLowerCase())
  )
);
const remove = (name: string) => {
  const peopleBefore = people.value;
  people.value = peopleBefore.filter((one) => one.name !== name);
  toast(`${name} is out`, {
    action: {
      label: 'Undo',
      onPress: () => {
        people.value = peopleBefore;
      },
    },
  });
};
</script>

<template>
  <Stack :gap="3">
    <Stack direction="row" :gap="3" align="center" wrap>
      <div style="inline-size: 240px">
        <SearchInput
          aria-label="Search people"
          placeholder="Name or email"
          v-model="word"
        />
      </div>
      <Text tone="muted" size="sm" role="status">
        {{ shown.length }} of {{ people.length }}
      </Text>
    </Stack>
    <TableScroll label="People">
      <Table style="white-space: nowrap">
        <TableHeader>
          <TableRow>
            <TableHead>Person</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Last here</TableHead>
            <TableHead align="end">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="{ name, mail, role, seen } in shown" :key="name">
            <TableCell>
              <Stack direction="row" :gap="3" align="center">
                <Avatar :name="name" size="sm" decorative />
                <Stack :gap="0">
                  {{ name }}
                  <Text size="sm" tone="muted">{{ mail }}</Text>
                </Stack>
              </Stack>
            </TableCell>
            <TableCell>
              <Select
                :aria-label="`Role of ${name}`"
                size="sm"
                :items="ROLES"
                :disabled="role === 'owner' && owners === 1"
                :model-value="role"
                @update:model-value="
                  (next: string | null) => {
                    if (next)
                      people = people.map((one) =>
                        one.name === name ? { ...one, role: next } : one
                      );
                  }
                "
              />
            </TableCell>
            <TableCell>
              <template v-if="seen">{{ seen }}</template>
              <Badge v-else size="sm" tone="warning">Invited</Badge>
            </TableCell>
            <TableCell align="end">
              <DropdownMenu
                align="end"
                :items="[
                  ...(seen ? [] : [{ value: 'again', label: 'Invite again' }]),
                  {
                    value: 'out',
                    label: 'Take out',
                    tone: 'danger',
                    disabled: role === 'owner' && owners === 1,
                  },
                ]"
                @select="
                  (what) =>
                    what === 'out'
                      ? remove(name)
                      : void toast.success(`${mail} has a new invitation`)
                "
              >
                <template #trigger="props">
                  <Button size="sm" :aria-label="`More for ${name}`" v-bind="props">
                    More
                  </Button>
                </template>
              </DropdownMenu>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableScroll>
  </Stack>
</template>
