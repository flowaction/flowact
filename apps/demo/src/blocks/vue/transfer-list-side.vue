<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  Checkbox,
  Heading,
  SearchInput,
  Stack,
  Text,
} from '@flowact/ui-vue';

const { title, items, does } = defineProps<{
  title: string;
  items: readonly string[];
  does: string;
}>();
const emit = defineEmits<{ move: [items: readonly string[]] }>();
const word = ref('');
const ticked = shallowRef<readonly string[]>([]);
const shown = computed(() =>
  items.filter((one) => one.toLowerCase().includes(word.value.trim().toLowerCase()))
);
const chosen = computed(() => shown.value.filter((one) => ticked.value.includes(one)));
const every = computed(
  () => shown.value.length > 0 && chosen.value.length === shown.value.length
);
</script>

<template>
  <Card size="sm">
    <CardContent>
      <Stack :gap="3">
        <Stack direction="row" :gap="2" align="center" justify="between">
          <Heading as="h3" :size="4">{{ title }}</Heading>
          <Text size="sm" tone="muted" role="status">
            {{ chosen.length ? `${chosen.length} of ${items.length}` : items.length }}
          </Text>
        </Stack>
        <SearchInput
          :aria-label="`Search in ${title}`"
          size="sm"
          placeholder="Search"
          v-model="word"
        />
        <Checkbox
          label="All of them"
          :model-value="every"
          :indeterminate="!every && chosen.length > 0"
          :disabled="!shown.length"
          @update:model-value="ticked = every ? [] : shown"
        />
        <Stack
          as="ul"
          :aria-label="title"
          :gap="2"
          style="
            margin: 0;
            padding: 0;
            list-style: none;
            block-size: 190px;
            overflow: auto;
          "
        >
          <template v-if="shown.length">
            <li v-for="one in shown" :key="one">
              <Checkbox
                :label="one"
                :model-value="ticked.includes(one)"
                @update:model-value="
                  (on) => {
                    ticked = on ? [...ticked, one] : ticked.filter((is) => is !== one);
                  }
                "
              />
            </li>
          </template>
          <Text v-else as="li" tone="muted" size="sm">Nothing here</Text>
        </Stack>
        <Button
          size="sm"
          :disabled="!chosen.length"
          @press="
            emit('move', chosen);
            ticked = [];
          "
        >
          {{ does }}
        </Button>
      </Stack>
    </CardContent>
  </Card>
</template>
