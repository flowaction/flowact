<!-- Keeps a filter under a name, and says when a view was changed since. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Dialog,
  DropdownMenu,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  Select,
  Stack,
  Tabs,
  Text,
  toast,
} from '@flowact/ui-vue';
import { euros, ORDERS, TONE } from './orders.ts';

const STATES = ['Open', 'Packed', 'Sent', 'Late'].map((value) => ({
  value,
  label: value,
}));
const REGIONS = ['North', 'South', 'East'].map((value) => ({ value, label: value }));
interface View {
  readonly value: string;
  readonly label: string;
  readonly state: string | null;
  readonly region: string | null;
}
const FIRST: readonly View[] = [
  { value: 'all', label: 'All orders', state: null, region: null },
  { value: 'late', label: 'Late', state: 'Late', region: null },
  { value: 'north', label: 'Open in the north', state: 'Open', region: 'North' },
];

const views = shallowRef(FIRST);
const at = ref('late');
const now = shallowRef({
  state: 'Late' as string | null,
  region: null as string | null,
});
const naming = ref(false);
const view = computed(() => views.value.find(({ value }) => value === at.value)!);
const changed = computed(
  () => view.value.state !== now.value.state || view.value.region !== now.value.region
);
const passes = ({ state, region }: Pick<View, 'state' | 'region'>) =>
  ORDERS.filter(
    (one) => (!state || one.state === state) && (!region || one.region === region)
  );
const go = (value: string, list = views.value) => {
  const next = list.find((one) => one.value === value)!;
  at.value = value;
  now.value = { state: next.state, region: next.region };
};
const keep = (name: string) => {
  const list = [
    ...views.value,
    { value: crypto.randomUUID(), label: name, ...now.value },
  ];
  views.value = list;
  go(list.at(-1)!.value, list);
  naming.value = false;
  toast.success(`${name} is kept`);
};
</script>

<template>
  <Stack :gap="3">
    <Tabs
      label="Views"
      :items="
        views.map((one) => ({
          value: one.value,
          label: one.label,
          count: passes(one).length,
        }))
      "
      :model-value="at"
      @update:model-value="(value) => go(value)"
      variant="underline"
    />
    <Stack direction="row" :gap="2" align="center" wrap>
      <Select
        aria-label="State"
        :items="STATES"
        placeholder="Every state"
        clearable
        :model-value="now.state"
        @update:model-value="
          (state: string | null) => {
            now = { ...now, state };
          }
        "
      />
      <Select
        aria-label="Region"
        :items="REGIONS"
        placeholder="Every region"
        clearable
        :model-value="now.region"
        @update:model-value="
          (region: string | null) => {
            now = { ...now, region };
          }
        "
      />
      <Badge v-if="changed" tone="warning">Changed</Badge>
      <Button v-if="changed" variant="ghost" @press="go(at)">Undo the change</Button>
      <DropdownMenu
        :items="[
          { value: 'keep', label: 'Keep as a new view' },
          {
            value: 'save',
            label: `Save to ${view.label}`,
            disabled: !changed || at === 'all',
          },
          { type: 'separator' },
          {
            value: 'delete',
            label: `Delete ${view.label}`,
            tone: 'danger',
            disabled: at === 'all',
          },
        ]"
        @select="
          (what) => {
            if (what === 'keep') naming = true;
            if (what === 'save')
              views = views.map((one) => (one.value === at ? { ...one, ...now } : one));
            if (what === 'delete') {
              views = views.filter((one) => one.value !== at);
              go('all');
            }
          }
        "
      >
        <template #trigger="props"><Button v-bind="props">View</Button></template>
      </DropdownMenu>
    </Stack>
    <Dialog title="Keep this view" size="sm" v-model:open="naming">
      <Form @submit="({ name }) => keep(String(name))">
        <Stack :gap="4">
          <Field label="Name" name="name" required><Input autocomplete="off" /></Field>
          <Button type="submit" variant="primary">Keep</Button>
        </Stack>
      </Form>
    </Dialog>
    <ItemList v-if="passes(now).length" divided>
      <li v-for="one in passes(now).slice(0, 5)" :key="one.id">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>{{ one.customer }}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Badge size="sm" :tone="TONE[one.state]">{{ one.state }}</Badge>
            <Text tone="muted" size="sm">{{ one.region }}</Text>
            <Text>{{ euros(one.sum) }}</Text>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Text v-else tone="muted">No order is in this view.</Text>
  </Stack>
</template>
