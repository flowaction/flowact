<!-- What you can do with an answer: copy it, ask for another, and say what was wrong. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Bubble,
  Button,
  Card,
  CardContent,
  CheckboxGroup,
  CopyButton,
  Message,
  MessageActions,
  MessageContent,
  MessageFooter,
  Stack,
  Text,
} from '@flowact/ui-vue';

const TEXTS = [
  'Move the lights to Monday. The glass is done on Thursday, and Friday stays free for a check.',
  'Keep the lights on Friday and let Ines start in the west bay, where the glass goes in first.',
];
const WHY = ['Not true', 'Too long', 'Did not answer it'].map((value) => ({
  value,
  label: value,
}));

const at = ref(0);
const said = ref<'good' | 'bad' | 'told'>();
const why = shallowRef<readonly string[]>([]);
const turn = (next: number) => {
  at.value = next;
  said.value = undefined;
  why.value = [];
};
</script>

<template>
  <Stack :gap="4" style="max-inline-size: 600px; margin-inline: auto">
    <Message side="end">
      <MessageContent>
        <Bubble variant="primary">When should the lights go in?</Bubble>
      </MessageContent>
    </Message>
    <Message side="start">
      <MessageContent>
        <Bubble>{{ TEXTS[at] }}</Bubble>
        <MessageFooter>
          <MessageActions style="flex-wrap: wrap">
            <CopyButton :value="TEXTS[at]!" size="xs" />
            <Button size="xs" variant="ghost" @press="turn(1 - at)">
              Another answer
            </Button>
            <Text size="sm" tone="muted">{{ at + 1 }} of 2</Text>
            <Stack direction="row" :gap="1">
              <Button
                size="xs"
                :variant="said === 'good' ? 'secondary' : 'ghost'"
                :aria-pressed="said === 'good'"
                @press="said = said === 'good' ? undefined : 'good'"
              >
                Good
              </Button>
              <Button
                size="xs"
                :variant="said === 'bad' ? 'secondary' : 'ghost'"
                :aria-pressed="said === 'bad'"
                @press="said = said === 'bad' ? undefined : 'bad'"
              >
                Not good
              </Button>
            </Stack>
          </MessageActions>
        </MessageFooter>
      </MessageContent>
    </Message>
    <Card v-if="said === 'bad'">
      <CardContent>
        <Stack :gap="3">
          <CheckboxGroup label="What was wrong?" :items="WHY" v-model="why" />
          <Stack direction="row" :gap="2" justify="end">
            <Button
              size="sm"
              variant="primary"
              :disabled="!why.length"
              @press="said = 'told'"
            >
              Send
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
    <Text role="status" size="sm" tone="muted">
      {{
        said === 'told'
          ? 'Thank you. The next answers get better from this.'
          : said === 'good'
            ? 'Good to know.'
            : ''
      }}
    </Text>
  </Stack>
</template>
