<!-- The last look before it goes out: every answer, and a way back to the one that is wrong. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Heading,
  Input,
  Separator,
  Stack,
  toast,
} from '@flowact/ui-vue';

const PARTS = [
  {
    name: 'Who',
    fields: [
      ['name', 'Name', 'Clara Mendes'],
      ['mail', 'Email', 'clara@example.com'],
    ],
  },
  {
    name: 'Where',
    fields: [
      ['street', 'Street', 'Rua das Flores 12'],
      ['city', 'City', 'Lisbon'],
    ],
  },
  {
    name: 'When',
    fields: [
      ['day', 'Day', 'January 28'],
      ['time', 'Time', 'In the morning'],
    ],
  },
] as const;

const said = shallowRef<Readonly<Record<string, string>>>(
  Object.fromEntries(
    PARTS.flatMap(({ fields }) => fields.map(([id, , text]) => [id, text]))
  )
);
const part = ref<string>();
const ok = ref(false);
const gaps = computed(() =>
  PARTS.some(({ fields }) => fields.some(([id]) => !said.value[id]!.trim()))
);
</script>

<template>
  <Card style="max-inline-size: 540px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Is this right?</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="4">
        <template v-for="{ name, fields } in PARTS" :key="name">
          <Stack :gap="3">
            <Stack direction="row" :gap="2" align="center" justify="between">
              <Heading as="h4" :size="4">{{ name }}</Heading>
              <Button
                size="sm"
                variant="ghost"
                @press="part = part === name ? undefined : name"
                :aria-label="part === name ? `Done with ${name}` : `Change ${name}`"
              >
                {{ part === name ? 'Done' : 'Change' }}
              </Button>
            </Stack>
            <DataList>
              <DataListItem v-for="[id, label] in fields" :key="id">
                <DataListLabel>{{ label }}</DataListLabel>
                <DataListValue>
                  <Input
                    v-if="part === name"
                    :aria-label="label"
                    size="sm"
                    :model-value="said[id]!"
                    @update:model-value="
                      (text) => {
                        said = { ...said, [id]: text };
                      }
                    "
                  />
                  <template v-else>{{ said[id] || 'Missing' }}</template>
                </DataListValue>
              </DataListItem>
            </DataList>
          </Stack>
          <Separator />
        </template>
        <Checkbox label="Everything above is right" v-model="ok" />
        <Button
          variant="primary"
          :disabled="!ok || gaps || !!part"
          @press="toast.success('Your request is on its way')"
        >
          Send the request
        </Button>
      </Stack>
    </CardContent>
  </Card>
</template>
