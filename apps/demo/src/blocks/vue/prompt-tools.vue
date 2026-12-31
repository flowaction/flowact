<!-- A field for a longer question: what the assistant may look at, how it thinks, and files. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Bubble,
  Button,
  DropdownMenu,
  Heading,
  Message,
  MessageContent,
  MessageFooter,
  PromptInput,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-vue';

const LOOKS = [
  { value: 'plan', label: 'The plan' },
  { value: 'orders', label: 'Orders' },
  { value: 'web', label: 'The web' },
];
const WAYS = [
  { value: 'fast', label: 'Fast' },
  { value: 'deep', label: 'Thorough' },
];

const looks = shallowRef<readonly string[]>(['plan']);
const way = ref('fast');
const asked = ref<{ text: string; with: string }>();
const names = computed(() =>
  LOOKS.filter(({ value }) => looks.value.includes(value)).map(({ label }) =>
    label.toLowerCase()
  )
);
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 640px; margin-inline: auto">
    <Message v-if="asked" side="end">
      <MessageContent>
        <Bubble variant="primary">{{ asked.text }}</Bubble>
        <MessageFooter>{{ asked.with }}</MessageFooter>
      </MessageContent>
    </Message>
    <Heading v-else as="h3" :size="3" style="text-align: center">
      What do you want to know?
    </Heading>
    <PromptInput
      label="Your question"
      placeholder="Which task is most likely to be late?"
      attach
      :min-rows="3"
      @submit="
        ({ text, files }) => {
          asked = {
            text,
            with: [
              way === 'fast' ? 'Fast' : 'Thorough',
              names.length ? `looks at ${names.join(' and ')}` : 'looks at nothing',
              ...(files.length ? [`${files.length} files`] : []),
            ].join(', '),
          };
        }
      "
    >
      <DropdownMenu
        :items="
          LOOKS.map(({ value, label }) => ({
            type: 'checkbox' as const,
            value,
            label,
            checked: looks.includes(value),
            closeOnSelect: false,
            onCheckedChange: (on: boolean) => {
              looks = on ? [...looks, value] : looks.filter((one) => one !== value);
            },
          }))
        "
      >
        <template #trigger="props">
          <Button size="sm" variant="ghost" v-bind="props">
            Look at {{ looks.length }}
          </Button>
        </template>
      </DropdownMenu>
      <ToggleGroup
        label="How it thinks"
        size="sm"
        :items="WAYS"
        :model-value="[way]"
        @update:model-value="
          ([next]) => {
            if (next) way = next;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
    </PromptInput>
    <Text role="status" size="sm" tone="muted">
      {{
        names.length
          ? `It looks at ${names.join(' and ')}.`
          : 'It answers from what it knows.'
      }}
    </Text>
  </Stack>
</template>
