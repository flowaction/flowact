<!-- A new team in one go: its name, its people, and what each may do. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Field,
  Form,
  Input,
  NativeSelect,
  Stack,
  Text,
} from '@flowact/ui-vue';

const ROLES = [
  { value: 'lead', label: 'Leads' },
  { value: 'member', label: 'Works' },
  { value: 'guest', label: 'Reads' },
];
const LINKS: Readonly<Record<string, string>> = { ä: 'a', ö: 'o', ü: 'u' };
const short = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[äöü]/g, (is) => LINKS[is]!)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const name = ref('Glass and roofs');
const people = shallowRef([
  { mail: 'hana@example.com', role: 'lead' },
  { mail: '', role: 'member' },
]);
const made = ref(false);
const put = (i: number, next: Partial<(typeof people.value)[number]>) => {
  people.value = people.value.map((one, at) => (at === i ? { ...one, ...next } : one));
};
const good = computed(() => people.value.filter(({ mail }) => mail.trim()));
const leads = computed(() => good.value.some(({ role }) => role === 'lead'));
</script>

<template>
  <Empty v-if="made" style="margin-inline: auto">
    <EmptyTitle>{{ name }} is ready</EmptyTitle>
    <EmptyDescription>
      {{ good.length }} {{ good.length === 1 ? 'person gets' : 'people get' }} a letter.
    </EmptyDescription>
    <EmptyActions>
      <Button @press="made = false">Change it</Button>
    </EmptyActions>
  </Empty>
  <Form
    v-else
    style="max-inline-size: 560px; margin-inline: auto"
    @submit="
      () => {
        if (leads) made = true;
      }
    "
  >
    <Stack :gap="4">
      <Field
        label="Name of the team"
        required
        :description="`Its address: flow.example/${short(name)}`"
      >
        <Input v-model="name" />
      </Field>
      <Stack :gap="2">
        <Text weight="medium">People</Text>
        <Stack
          v-for="({ mail, role }, i) in people"
          :key="i"
          direction="row"
          :gap="2"
          align="center"
        >
          <div style="flex: 1; min-inline-size: 0">
            <Input
              type="email"
              :aria-label="`Address ${i + 1}`"
              placeholder="name@example.com"
              :model-value="mail"
              @update:model-value="(next) => put(i, { mail: next })"
            />
          </div>
          <div style="inline-size: 100px">
            <NativeSelect
              :aria-label="`Role ${i + 1}`"
              :items="ROLES"
              :model-value="role"
              @update:model-value="(next) => put(i, { role: next })"
            />
          </div>
        </Stack>
        <Stack direction="row">
          <Button size="sm" @press="people = [...people, { mail: '', role: 'member' }]">
            One more
          </Button>
        </Stack>
      </Stack>
      <Stack direction="row" :gap="3" align="center" justify="end">
        <Text
          role="status"
          size="sm"
          :tone="leads ? 'muted' : 'danger'"
          style="margin-inline-end: auto"
        >
          {{
            leads
              ? `${good.length} of ${people.length} filled in`
              : 'Somebody has to lead'
          }}
        </Text>
        <Button type="submit" variant="primary" :disabled="!leads">
          Make the team
        </Button>
      </Stack>
    </Stack>
  </Form>
</template>
