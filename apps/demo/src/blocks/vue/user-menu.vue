<!-- Your own name, how the app looks to you, and the way out. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Avatar,
  Button,
  DropdownMenu,
  type MenuEntry,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const status = ref<'online' | 'away'>('online');
const items = computed<readonly MenuEntry[]>(() => [
  {
    type: 'group',
    label: 'hana@garden.example',
    items: [
      { value: 'Profile', label: 'Profile' },
      { value: 'Settings', label: 'Settings', shortcut: 'mod+comma' },
    ],
  },
  { type: 'separator' },
  {
    type: 'checkbox',
    label: 'Show me as away',
    checked: status.value === 'away',
    onCheckedChange: (away) => {
      status.value = away ? 'away' : 'online';
    },
  },
  { type: 'separator' },
  { value: 'Signed out', label: 'Sign out', tone: 'danger' },
]);
</script>

<template>
  <Stack direction="row" :gap="3" align="center" justify="between">
    <Text weight="medium">Garden Works</Text>
    <DropdownMenu align="end" :items="items" @select="(value) => void toast(value)">
      <template #trigger="props">
        <Button variant="ghost" size="lg" v-bind="props">
          <Avatar name="Hana Seo" size="sm" :status="status" decorative />
          Hana Seo
        </Button>
      </template>
    </DropdownMenu>
  </Stack>
</template>
