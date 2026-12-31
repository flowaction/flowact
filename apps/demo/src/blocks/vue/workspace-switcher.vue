<!-- Moves between the places you work in, and makes a new one. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  Popover,
  SearchInput,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const FIRST = [
  { name: 'Garden Works', text: '12 people' },
  { name: 'North Clinic', text: '48 people' },
  { name: 'My own', text: 'Only you' },
];

const places = shallowRef(FIRST);
const here = ref('Garden Works');
const word = ref('');
const open = ref(false);
const making = ref(false);
const found = computed(() =>
  places.value.filter(({ name }) =>
    name.toLowerCase().includes(word.value.trim().toLowerCase())
  )
);
const go = (name: string) => {
  here.value = name;
  open.value = false;
  word.value = '';
};
const make = (name: string) => {
  if (!places.value.some((one) => one.name === name))
    places.value = [...places.value, { name, text: 'Only you' }];
  making.value = false;
  go(name);
  toast.success(`${name} is ready`);
};
</script>

<template>
  <Stack align="start">
    <Popover title="Workspaces" v-model:open="open">
      <template #trigger="props">
        <Button size="lg" v-bind="props">
          <Avatar :name="here" size="xs" decorative />
          {{ here }}
        </Button>
      </template>
      <template #default>
        <Stack :gap="3" style="inline-size: min(280px, 76vw)">
          <SearchInput
            aria-label="Find a workspace"
            placeholder="Find"
            v-model="word"
          />
          <Stack :gap="1">
            <Item
              v-for="{ name, text } in found"
              :key="name"
              as="button"
              type="button"
              size="xs"
              :aria-pressed="name === here"
              @click="go(name)"
            >
              <ItemMedia><Avatar :name="name" size="sm" decorative /></ItemMedia>
              <ItemContent>
                <ItemTitle>{{ name }}</ItemTitle>
                <ItemDescription>{{ text }}</ItemDescription>
              </ItemContent>
              <ItemActions v-if="name === here">
                <Badge size="sm">Here</Badge>
              </ItemActions>
            </Item>
            <Text v-if="!found.length" tone="muted">No workspace has that name.</Text>
          </Stack>
          <Button
            @press="
              open = false;
              making = true;
            "
          >
            New workspace
          </Button>
        </Stack>
      </template>
    </Popover>
    <Dialog title="New workspace" size="sm" v-model:open="making">
      <Form @submit="({ name }) => make(String(name))">
        <Stack :gap="4">
          <Field label="Name" name="name" required><Input autocomplete="off" /></Field>
          <Button type="submit" variant="primary">Make it</Button>
        </Stack>
      </Form>
    </Dialog>
  </Stack>
</template>
