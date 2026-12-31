<!-- An assistant beside your page: it shows what it reads, and can be stopped. The answers are written beforehand. -->
<script setup lang="ts">
import { ref, shallowRef, watchEffect } from 'vue';
import {
  Avatar,
  Bubble,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Message,
  MessageAvatar,
  MessageContent,
  MessageScroller,
  PromptInput,
  Shimmer,
  Stack,
  Trace,
  TraceStep,
} from '@flowact/ui-vue';

const ANSWERS: Readonly<Record<string, string>> = {
  'Which task is late?':
    'Connect the heating is two days late. It waits for a valve that comes on Thursday.',
  'Who is free next week?': 'Ruth is free from Tuesday, and Ola on Friday.',
};
const STEPS = ['Read 42 tasks', 'Look at the calendars'];
interface Turn {
  readonly ask: string;
  readonly say: string;
}

const turns = shallowRef<readonly Turn[]>([
  { ask: 'Which task is late?', say: ANSWERS['Which task is late?']! },
]);
const busy = ref<{ ask: string; step: number }>();
// Stands in for the answer of your model: a step at a time.
watchEffect(
  (onCleanup) => {
    if (!busy.value) return;
    const { ask, step } = busy.value;
    const timer = setTimeout(() => {
      if (step < STEPS.length) {
        busy.value = { ask, step: step + 1 };
        return;
      }
      turns.value = [
        ...turns.value,
        {
          ask,
          say:
            ANSWERS[ask] ?? 'I only know two answers here. Press one of the questions.',
        },
      ];
      busy.value = undefined;
    }, 700);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
const ask = (text: string) => {
  busy.value = { ask: text, step: 0 };
};
const stop = () => {
  turns.value = [...turns.value, { ask: busy.value!.ask, say: 'Stopped.' }];
  busy.value = undefined;
};
</script>

<template>
  <Card style="max-inline-size: 460px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Plan assistant</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="3">
        <div style="display: grid; block-size: 300px">
          <MessageScroller :messages="{ label: 'Messages' }">
            <template
              v-for="({ ask: asked, say }, i) in [
                ...turns,
                ...(busy ? [{ ask: busy.ask, say: '' }] : []),
              ]"
              :key="i"
            >
              <Message side="end">
                <MessageContent>
                  <Bubble variant="primary">{{ asked }}</Bubble>
                </MessageContent>
              </Message>
              <Message side="start">
                <MessageAvatar>
                  <Avatar name="Plan" size="sm" decorative />
                </MessageAvatar>
                <MessageContent>
                  <Bubble v-if="say">{{ say }}</Bubble>
                  <template v-else>
                    <Shimmer>Looking at the plan</Shimmer>
                    <Trace>
                      <TraceStep
                        v-for="(label, n) in STEPS"
                        :key="label"
                        :label="label"
                        :state="
                          n < busy!.step
                            ? 'done'
                            : n === busy!.step
                              ? 'running'
                              : 'pending'
                        "
                      />
                    </Trace>
                  </template>
                </MessageContent>
              </Message>
            </template>
          </MessageScroller>
        </div>
        <Stack direction="row" :gap="2" wrap>
          <Button
            v-for="text in Object.keys(ANSWERS)"
            :key="text"
            size="sm"
            :disabled="!!busy"
            @press="ask(text)"
          >
            {{ text }}
          </Button>
        </Stack>
        <PromptInput
          label="Your question"
          placeholder="Ask about the plan"
          :busy="!!busy"
          @stop="stop"
          @submit="({ text }) => void (busy || ask(text))"
        />
      </Stack>
    </CardContent>
  </Card>
</template>
