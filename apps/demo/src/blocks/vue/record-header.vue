<!-- The top of one record: its name, its state, and the facts people look for first. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  AvatarGroup,
  Badge,
  Button,
  Columns,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Heading,
  IconButton,
  Progress,
  Select,
  Stack,
  toast,
} from '@flowact/ui-vue';

const STATES = [
  { value: 'Planned', label: 'Planned' },
  { value: 'Running', label: 'Running' },
  { value: 'Done', label: 'Done' },
];
const TONE: Readonly<Record<string, 'info' | 'warning' | 'success'>> = {
  Planned: 'info',
  Running: 'warning',
  Done: 'success',
};
const FACTS = [
  ['Starts', 'January 21'],
  ['Ends', 'January 28'],
  ['Place', 'Lisbon, west side'],
  ['Waits for', 'Remove old frames'],
];
const PEOPLE = [{ name: 'Kenji Arai' }, { name: 'Ola Berg' }, { name: 'Hana Seo' }];

const status = ref('Running');
const follow = ref(false);
</script>

<template>
  <Stack :gap="5">
    <Stack direction="row" :gap="3" justify="between" align="center" wrap>
      <Stack direction="row" :gap="2" align="center" wrap>
        <Heading as="h3" :size="2">Install the glass</Heading>
        <Badge :tone="TONE[status]!">{{ status }}</Badge>
      </Stack>
      <Stack direction="row" :gap="2" align="center">
        <AvatarGroup label="People" :items="PEOPLE" :max="3" size="sm" />
        <IconButton
          variant="ghost"
          :label="follow ? 'Stop following' : 'Follow'"
          :aria-pressed="follow"
          @press="
            () => {
              const followBefore = follow;
              follow = !followBefore;
              toast(
                followBefore ? 'You get no more news' : 'You get news of this task'
              );
            }
          "
        >
          <svg
            viewBox="0 0 24 24"
            :fill="follow ? 'currentColor' : 'none'"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z" />
          </svg>
        </IconButton>
        <Select
          aria-label="State"
          :items="STATES"
          :model-value="status"
          @update:model-value="
            (next: string | null) => {
              if (next) status = next;
            }
          "
        />
        <Button variant="primary" @press="toast('The form opens')">Edit</Button>
      </Stack>
    </Stack>
    <Progress
      label="Done"
      :value="status === 'Done' ? 100 : status === 'Planned' ? 0 : 40"
      show-value
    />
    <Columns :columns="{ base: 1, sm: 2, md: 4 }" :gap="4">
      <DataList v-for="[label, value] in FACTS" :key="label" orientation="vertical">
        <DataListItem>
          <DataListLabel>{{ label }}</DataListLabel>
          <DataListValue>{{ value }}</DataListValue>
        </DataListItem>
      </DataList>
    </Columns>
  </Stack>
</template>
