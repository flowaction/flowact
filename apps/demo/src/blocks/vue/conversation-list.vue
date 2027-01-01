<!-- Talks with an assistant by day: find one, name it, keep it on top, or delete it. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Dialog,
  DropdownMenu,
  Field,
  Form,
  Heading,
  IconButton,
  Input,
  Item,
  ItemContent,
  ItemList,
  ItemTitle,
  SearchInput,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

interface Talk {
  readonly id: number;
  readonly name: string;
  readonly day: string;
  readonly kept?: boolean;
}
const TALKS: readonly Talk[] = [
  { id: 1, name: 'Cheaper glass for the roof', day: 'Today' },
  { id: 2, name: 'Letter to the city', day: 'Today' },
  { id: 3, name: 'Hours of January', day: 'Yesterday', kept: true },
  { id: 4, name: 'Which pump fits', day: 'Yesterday' },
  { id: 5, name: 'Words for the offer', day: 'Last week' },
];

const talks = shallowRef(TALKS);
const at = ref(1);
const word = ref('');
const naming = ref<Talk>();
const found = computed(() =>
  talks.value.filter(({ name }) =>
    name.toLowerCase().includes(word.value.trim().toLowerCase())
  )
);
const groups = computed(() =>
  ['On top', ...new Set(TALKS.map(({ day }) => day))]
    .map(
      (name) =>
        [
          name,
          found.value.filter(({ kept, day }) => (kept ? 'On top' : day) === name),
        ] as const
    )
    .filter(([, list]) => list.length)
);
const act = (what: string, talk: Talk) => {
  const talksBefore = talks.value;
  if (what === 'name') {
    naming.value = talk;
    return;
  }
  if (what === 'keep') {
    talks.value = talksBefore.map((one) =>
      one.id === talk.id ? { ...one, kept: !one.kept } : one
    );
    return;
  }
  talks.value = talksBefore.filter(({ id }) => id !== talk.id);
  toast(`${talk.name} is deleted`, {
    action: {
      label: 'Undo',
      onPress: () => {
        talks.value = talksBefore;
      },
    },
  });
};
</script>

<template>
  <Stack :gap="3" style="max-inline-size: 360px; margin-inline: auto">
    <SearchInput aria-label="Search the talks" placeholder="Search" v-model="word" />
    <template v-if="groups.length">
      <Stack v-for="[day, list] in groups" :key="day" :gap="1">
        <Heading as="h3" :size="4">{{ day }}</Heading>
        <ItemList>
          <li
            v-for="talk in list"
            :key="talk.id"
            :style="{
              display: 'flex',
              alignItems: 'center',
              borderRadius: '6px',
              background: talk.id === at ? 'var(--fs-item-active-bg)' : 'transparent',
            }"
          >
            <Item
              as="button"
              type="button"
              size="sm"
              :aria-current="talk.id === at"
              @click="at = talk.id"
              style="flex: 1; min-inline-size: 0; background: transparent"
            >
              <ItemContent>
                <ItemTitle>{{ talk.name }}</ItemTitle>
              </ItemContent>
            </Item>
            <DropdownMenu
              align="end"
              :items="[
                { value: 'name', label: 'Rename' },
                {
                  value: 'keep',
                  label: talk.kept ? 'Do not keep on top' : 'Keep on top',
                },
                { type: 'separator' },
                { value: 'delete', label: 'Delete', tone: 'danger' },
              ]"
              @select="(what) => act(what, talk)"
            >
              <template #trigger="props">
                <IconButton
                  size="sm"
                  variant="ghost"
                  :label="`More for ${talk.name}`"
                  v-bind="props"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="5" cy="12" r="2" />
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="19" cy="12" r="2" />
                  </svg>
                </IconButton>
              </template>
            </DropdownMenu>
          </li>
        </ItemList>
      </Stack>
    </template>
    <Text v-else tone="muted">No talk has that name.</Text>
    <Dialog
      title="Rename the talk"
      size="sm"
      :open="!!naming"
      @update:open="
        (open) => {
          if (!open) naming = undefined;
        }
      "
    >
      <Form
        @submit="
          ({ name }) => {
            talks = talks.map((one) =>
              one.id === naming!.id ? { ...one, name: String(name) } : one
            );
            naming = undefined;
          }
        "
      >
        <Stack :gap="4">
          <Field label="Name" name="name" required>
            <Input :default-value="naming?.name ?? ''" />
          </Field>
          <Button type="submit" variant="primary">Rename</Button>
        </Stack>
      </Form>
    </Dialog>
  </Stack>
</template>
