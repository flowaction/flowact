<script setup lang="ts">
import { computed } from 'vue';
import { Avatar, Button, Card, CardContent, Stack, Text } from '@flowact/ui-vue';
import Member from './org-chart-member.vue';

interface Person {
  readonly name: string;
  readonly role: string;
  readonly team?: readonly Person[];
}
const count = (one: Person): number =>
  (one.team ?? []).reduce((sum, each) => sum + 1 + count(each), 0);
const has = (one: Person, word: string): boolean =>
  one.name.toLowerCase().includes(word) || !!one.team?.some((each) => has(each, word));
interface Look {
  readonly one: Person;
  readonly look: string;
  readonly shut: readonly string[];
  readonly onFold: (name: string) => void;
}

const { one, look, shut } = defineProps<Omit<Look, 'onFold'>>();
const emit = defineEmits<{ fold: [name: string] }>();
const open = computed(() =>
  look ? one.team?.some((each) => has(each, look)) : !shut.includes(one.name)
);
const hit = computed(() => !!look && one.name.toLowerCase().includes(look));
</script>

<template>
  <li style="display: grid; gap: 10px; justify-items: center; align-content: start">
    <Card
      :style="{
        inlineSize: '168px',
        outline: hit ? '2px solid var(--fs-primary)' : undefined,
      }"
    >
      <CardContent>
        <Stack :gap="2" align="center">
          <Avatar :name="one.name" size="sm" decorative />
          <Stack :gap="0" align="center">
            <Text weight="medium">{{ one.name }}</Text>
            <Text size="sm" tone="muted">{{ one.role }}</Text>
          </Stack>
          <Button
            v-if="one.team"
            size="xs"
            variant="ghost"
            :disabled="!!look"
            :aria-expanded="!!open"
            :aria-label="`${count(one)} ${count(one) === 1 ? 'person works' : 'people work'} for ${one.name}`"
            @press="emit('fold', one.name)"
          >
            {{ count(one) }} {{ count(one) === 1 ? 'person' : 'people' }}
          </Button>
        </Stack>
      </CardContent>
    </Card>
    <template v-if="one.team && open">
      <div style="inline-size: 1px; block-size: 12px; background: var(--fs-border)" />
      <ul
        style="
          display: flex;
          gap: 16px;
          margin: 0;
          padding: 14px 0 0;
          list-style: none;
          border-block-start: 1px solid var(--fs-border);
        "
      >
        <Member
          v-for="each in one.team"
          :key="each.name"
          :one="each"
          :look="look"
          :shut="shut"
          @fold="(value) => emit('fold', value)"
        />
      </ul>
    </template>
  </li>
</template>
