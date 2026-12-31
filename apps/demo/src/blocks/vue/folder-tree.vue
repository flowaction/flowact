<!-- Folders on the side, the files of the chosen one beside them. Move a file by choosing where it goes. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Column,
  Columns,
  DropdownMenu,
  Empty,
  EmptyTitle,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  toast,
  TreeView,
} from '@flowact/ui-vue';

const TREE = [
  {
    value: 'plans',
    label: 'Plans',
    children: [
      { value: 'roof', label: 'Roof' },
      { value: 'doors', label: 'Doors' },
    ],
  },
  {
    value: 'papers',
    label: 'Papers',
    children: [
      { value: 'offers', label: 'Offers' },
      { value: 'permits', label: 'Permits' },
    ],
  },
  { value: 'photos', label: 'Photos' },
];
const FOLDERS = TREE.flatMap((one) =>
  'children' in one && one.children ? one.children : [one]
);
const FILES = [
  { name: 'Roof, east side.pdf', size: '2.4 MB', in: 'roof' },
  { name: 'Roof, west side.pdf', size: '2.1 MB', in: 'roof' },
  { name: 'Offer Porto.pdf', size: '240 KB', in: 'offers' },
  { name: 'Permit 4410.pdf', size: '96 KB', in: 'permits' },
  { name: 'Before.jpg', size: '3.8 MB', in: 'photos' },
];

const open = shallowRef<readonly string[]>(['plans', 'papers']);
const folder = ref('roof');
const files = shallowRef(FILES);
const nameOf = (id: string) => FOLDERS.find(({ value }) => value === id)!.label;
const shown = computed(() => files.value.filter((one) => one.in === folder.value));
const move = (name: string, to: string) => {
  const filesBefore = files.value;
  files.value = filesBefore.map((one) =>
    one.name === name ? { ...one, in: to } : one
  );
  toast(`${name} is in ${nameOf(to)}`, {
    action: {
      label: 'Undo',
      onPress: () => {
        files.value = filesBefore;
      },
    },
  });
};
</script>

<template>
  <Columns :columns="{ base: 1, md: 3 }" :gap="5">
    <Column>
      <TreeView
        label="Folders"
        :items="TREE"
        v-model:expanded="open"
        expand-on-press
        :model-value="[folder]"
        @update:model-value="
          ([next]) => {
            if (next && FOLDERS.some(({ value }) => value === next)) folder = next;
          }
        "
      />
    </Column>
    <Column :span="{ base: 1, md: 2 }">
      <Stack :gap="3">
        <Heading as="h3" :size="3">{{ nameOf(folder) }}</Heading>
        <ItemList v-if="shown.length" divided>
          <li v-for="{ name, size } in shown" :key="name">
            <Item size="sm">
              <ItemContent>
                <ItemTitle>{{ name }}</ItemTitle>
                <ItemDescription>{{ size }}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <DropdownMenu
                  align="end"
                  :items="
                    FOLDERS.filter(({ value }) => value !== folder).map(
                      ({ value, label }) => ({ value, label })
                    )
                  "
                  @select="(to) => move(name, to)"
                >
                  <template #trigger="props">
                    <Button size="sm" :aria-label="`Move ${name}`" v-bind="props">
                      Move
                    </Button>
                  </template>
                </DropdownMenu>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
        <Empty v-else style="margin-inline: auto">
          <EmptyTitle>No file in here</EmptyTitle>
        </Empty>
      </Stack>
    </Column>
  </Columns>
</template>
