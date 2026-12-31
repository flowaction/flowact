<!-- Talk between people: channels with what is new, days between the messages, and where you stopped reading. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Avatar,
  Badge,
  Bubble,
  Column,
  Columns,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Marker,
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
  MessageName,
  MessageScroller,
  MessageTime,
  PromptInput,
  Stack,
} from '@flowact/ui-vue';

interface Said {
  readonly who: string;
  readonly at: string;
  readonly text: string;
  readonly day?: string;
  readonly fresh?: boolean;
}
const FIRST: Readonly<Record<string, readonly Said[]>> = {
  Glass: [
    {
      who: 'Hana Seo',
      at: '09:12',
      day: 'Monday',
      text: 'Can the glass come a week earlier?',
    },
    { who: 'You', at: '09:30', text: 'I will ask Porto.' },
    {
      who: 'Kenji Arai',
      at: '08:05',
      day: 'Today',
      fresh: true,
      text: 'They can send it on Monday, for 180 euros more.',
    },
    { who: 'Hana Seo', at: '08:20', text: 'That is fine. Who signs for it?' },
  ],
  Heating: [
    {
      who: 'Ruth Okafor',
      at: '16:40',
      day: 'Monday',
      text: 'The valve comes on Thursday.',
    },
  ],
  Everyone: [
    {
      who: 'Ines Moreau',
      at: '10:00',
      day: 'Today',
      text: 'Good morning. I start on the lights next week.',
    },
  ],
};

const said = shallowRef(FIRST);
const room = ref('Glass');
const fresh = shallowRef<Readonly<Record<string, number>>>({ Everyone: 1 });
const open = (name: string) => {
  room.value = name;
  fresh.value = { ...fresh.value, [name]: 0 };
};
</script>

<template>
  <Columns :columns="{ base: 1, md: 3 }" :gap="4">
    <Column>
      <ItemList>
        <li v-for="[name, all] in Object.entries(said)" :key="name">
          <Item
            as="button"
            type="button"
            size="sm"
            :aria-current="name === room"
            @click="open(name)"
            :style="{
              inlineSize: '100%',
              background: name === room ? 'var(--fs-item-active-bg)' : 'transparent',
            }"
          >
            <ItemContent>
              <ItemTitle>{{ name }}</ItemTitle>
              <ItemDescription
                style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap"
              >
                {{ all.at(-1)!.text }}
              </ItemDescription>
            </ItemContent>
            <ItemActions v-if="!!fresh[name]">
              <Badge size="sm" tone="primary">{{ fresh[name] }} new</Badge>
            </ItemActions>
          </Item>
        </li>
      </ItemList>
    </Column>
    <Column :span="{ base: 1, md: 2 }">
      <Stack :gap="3">
        <div style="display: grid; block-size: 320px">
          <MessageScroller :messages="{ label: `Messages in ${room}` }" :key="room">
            <template
              v-for="({ who, at, text, day, fresh: here }, i) in said[room]!"
              :key="i"
            >
              <Marker v-if="day">{{ day }}</Marker>
              <Marker v-if="here" tone="danger">New since you were here</Marker>
              <Message :side="who === 'You' ? 'end' : 'start'">
                <MessageAvatar v-if="who !== 'You'">
                  <Avatar :name="who" size="sm" decorative />
                </MessageAvatar>
                <MessageContent>
                  <MessageHeader>
                    <MessageName>{{ who }}</MessageName>
                    <MessageTime>{{ at }}</MessageTime>
                  </MessageHeader>
                  <Bubble :variant="who === 'You' ? ('primary' as const) : undefined">
                    {{ text }}
                  </Bubble>
                </MessageContent>
              </Message>
            </template>
          </MessageScroller>
        </div>
        <PromptInput
          :label="`Message to ${room}`"
          :placeholder="`Write to ${room}`"
          @submit="
            ({ text }) => {
              said = {
                ...said,
                [room]: [...said[room]!, { who: 'You', at: 'Now', text }],
              };
            }
          "
        />
      </Stack>
    </Column>
  </Columns>
</template>
