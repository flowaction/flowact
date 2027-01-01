<!-- What belongs to a record, by kind, with a way to add a link or cut it. -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Combobox,
  Link,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const ALL = [
  { id: 'A-2044', name: 'Order A-2044', kind: 'Order' },
  { id: 'offer', name: 'Offer, glass', kind: 'File' },
  { id: 'permit', name: 'Permit 4410', kind: 'File' },
  { id: 'heating', name: 'Connect the heating', kind: 'Task' },
  { id: 'lights', name: 'Hang the lights', kind: 'Task' },
  { id: 'porto', name: 'Porto Glass', kind: 'Company' },
];

const linked = shallowRef<readonly string[]>(['A-2044', 'offer', 'lights']);
const rest = computed(() => ALL.filter(({ id }) => !linked.value.includes(id)));
const groups = computed(() =>
  [...new Set(ALL.map(({ kind }) => kind))]
    .map(
      (kind) =>
        [
          kind,
          ALL.filter((one) => one.kind === kind && linked.value.includes(one.id)),
        ] as const
    )
    .filter(([, list]) => list.length)
);
const cut = (id: string, name: string) => {
  const linkedBefore = linked.value;
  linked.value = linkedBefore.filter((one) => one !== id);
  toast(`${name} is no longer linked`, {
    action: {
      label: 'Undo',
      onPress: () => {
        linked.value = linkedBefore;
      },
    },
  });
};
</script>

<template>
  <Card style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Belongs to Install the glass</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack v-for="[kind, list] in groups" :key="kind" :gap="1">
          <Text size="sm" tone="muted">
            {{ kind }}{{ list.length > 1 ? `, ${list.length}` : '' }}
          </Text>
          <Stack
            v-for="{ id, name } in list"
            :key="id"
            direction="row"
            :gap="2"
            align="center"
            justify="between"
          >
            <Link :href="`#${id}`" @click="(event) => event.preventDefault()">
              {{ name }}
            </Link>
            <Button
              size="xs"
              variant="ghost"
              :aria-label="`Cut the link to ${name}`"
              @press="cut(id, name)"
            >
              Cut
            </Button>
          </Stack>
        </Stack>
        <Text v-if="!linked.length" tone="muted">Nothing is linked yet.</Text>
        <Combobox
          aria-label="Link something"
          placeholder="Link something"
          :items="
            rest.map(({ id, name, kind }) => ({
              value: id,
              label: name,
              description: kind,
            }))
          "
          :model-value="null"
          @update:model-value="
            (id: string | null) => {
              if (id) linked = [...linked, id];
            }
          "
          :key="linked.length"
        />
      </Stack>
    </CardContent>
  </Card>
</template>
