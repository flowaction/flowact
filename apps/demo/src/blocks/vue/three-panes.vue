<!-- Folders, a list, and what you read, side by side. Each border can be dragged. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Button,
  Heading,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Stack,
  Text,
} from '@flowact/ui-vue';

const LETTERS = [
  {
    id: 1,
    box: 'In',
    who: 'Porto Glass',
    title: 'Your delivery',
    text: 'The glass leaves on Monday and is with you on Tuesday before noon.',
  },
  {
    id: 2,
    box: 'In',
    who: 'Clara Mendes',
    title: 'The door',
    text: 'Can the door open to the garden instead?',
  },
  {
    id: 3,
    box: 'Sent',
    who: 'City of Lisbon',
    title: 'Permit 4410',
    text: 'Here is the plan you asked for, with the new roof.',
  },
  {
    id: 4,
    box: 'Kept',
    who: 'Ruth Okafor',
    title: 'The valve',
    text: 'It comes on Thursday. I can connect it the same day.',
  },
];
const BOXES = ['In', 'Sent', 'Kept'];

const letters = shallowRef(LETTERS);
const box = ref('In');
const id = ref(1);
const list = computed(() => letters.value.filter((one) => one.box === box.value));
const letter = computed(
  () => list.value.find((one) => one.id === id.value) ?? list.value[0]
);
</script>

<template>
  <ScrollArea label="Letters">
    <div style="block-size: 380px; min-inline-size: 640px">
      <Resizable :default-sizes="[20, 32, 48]" style="block-size: 100%">
        <ResizablePanel :min-size="15">
          <ItemList aria-label="Folders">
            <li v-for="name in BOXES" :key="name">
              <Item
                as="button"
                type="button"
                size="sm"
                :aria-current="name === box"
                @click="box = name"
                :style="{
                  inlineSize: '100%',
                  background: name === box ? 'var(--fs-item-active-bg)' : 'transparent',
                }"
              >
                <ItemContent>
                  <ItemTitle>{{ name }}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Text size="sm" tone="muted">
                    {{ letters.filter((one) => one.box === name).length }}
                  </Text>
                </ItemActions>
              </Item>
            </li>
          </ItemList>
        </ResizablePanel>
        <ResizableHandle label="Resize the folders" />
        <ResizablePanel :min-size="24">
          <ItemList v-if="list.length" aria-label="Letters">
            <li v-for="one in list" :key="one.id">
              <Item
                as="button"
                type="button"
                size="sm"
                :aria-current="one === letter"
                @click="id = one.id"
                :style="{
                  inlineSize: '100%',
                  background:
                    one === letter ? 'var(--fs-item-active-bg)' : 'transparent',
                }"
              >
                <ItemContent>
                  <ItemTitle>{{ one.who }}</ItemTitle>
                  <ItemDescription>{{ one.title }}</ItemDescription>
                </ItemContent>
              </Item>
            </li>
          </ItemList>
          <Text v-else tone="muted" style="padding: 16px">Nothing here.</Text>
        </ResizablePanel>
        <ResizableHandle label="Resize the list" />
        <ResizablePanel :min-size="30">
          <Stack v-if="letter" :gap="4" style="padding: 20px">
            <Heading as="h3" :size="4">{{ letter.title }}</Heading>
            <Text>{{ letter.text }}</Text>
            <Stack direction="row" :gap="2" wrap>
              <Button
                v-for="name in BOXES.filter((name) => name !== box && name !== 'Sent')"
                :key="name"
                size="sm"
                @press="
                  letters = letters.map((one) =>
                    one === letter ? { ...one, box: name } : one
                  )
                "
              >
                Move to {{ name }}
              </Button>
            </Stack>
          </Stack>
        </ResizablePanel>
      </Resizable>
    </div>
  </ScrollArea>
</template>
