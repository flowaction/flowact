<!-- An empty talk with an assistant: questions that fit, by what you want to do. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Bubble,
  Button,
  Heading,
  Message,
  MessageContent,
  PromptInput,
  Stack,
  ToggleGroup,
  Trace,
  TraceStep,
} from '@flowact/ui-vue';

const KINDS = {
  Plan: [
    'Which task can wait?',
    'What if the glass is a week late?',
    'Who has too much in February?',
  ],
  Write: [
    'A letter to Clara about the delay',
    'The minutes of Monday',
    'An offer for three panes',
  ],
  Count: [
    'What has the glass cost so far?',
    'Hours of each person in January',
    'Orders that are not paid',
  ],
} as const;

const kind = ref<keyof typeof KINDS>('Plan');
const text = ref('');
const asked = ref<string>();
</script>

<template>
  <Stack v-if="asked" :gap="4" style="max-inline-size: 600px; margin-inline: auto">
    <Message side="end">
      <MessageContent>
        <Bubble variant="primary">{{ asked }}</Bubble>
      </MessageContent>
    </Message>
    <Trace>
      <TraceStep label="Read the plan" state="running" />
    </Trace>
    <Stack direction="row">
      <Button
        size="sm"
        @press="
          asked = undefined;
          text = '';
        "
      >
        New talk
      </Button>
    </Stack>
  </Stack>
  <Stack v-else :gap="4" style="max-inline-size: 600px; margin-inline: auto">
    <Heading as="h3" :size="2" style="text-align: center">
      What can I do for you, Hana?
    </Heading>
    <PromptInput
      label="Your question"
      placeholder="Ask anything about the project"
      v-model="text"
      @submit="
        ({ text: is }) => {
          asked = is;
        }
      "
    />
    <Stack align="center">
      <ToggleGroup
        label="What for"
        size="sm"
        :items="Object.keys(KINDS).map((value) => ({ value, label: value }))"
        :model-value="[kind]"
        @update:model-value="
          ([next]) => {
            if (next) kind = next as keyof typeof KINDS;
          }
        "
        variant="segmented"
        :emptiable="false"
      />
    </Stack>
    <Stack :gap="2">
      <Button
        v-for="one in KINDS[kind]"
        :key="one"
        variant="outline"
        style="justify-content: start"
        @press="text = one"
      >
        {{ one }}
      </Button>
    </Stack>
  </Stack>
</template>
