<!-- Help at the edge of a page: an answer at once, and a person when it is not enough. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Bubble,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Message,
  MessageContent,
  MessageHeader,
  MessageName,
  MessageScroller,
  PromptInput,
  Stack,
} from '@flowact/ui-vue';

interface Said {
  readonly from: 'me' | 'bot' | 'Ines Moreau';
  readonly text: string;
}
const HELLO: readonly Said[] = [{ from: 'bot', text: 'Hello. What is it about?' }];
const ANSWERS: Readonly<Record<string, string>> = {
  'My delivery': 'It leaves on Monday and is with you on Tuesday before noon.',
  'A bill': 'You find every bill under Account, then Bills.',
};

const open = ref(true);
const said = shallowRef(HELLO);
const person = ref(false);
const ask = (text: string) => {
  said.value = [
    ...said.value,
    { from: 'me', text },
    person.value
      ? { from: 'Ines Moreau', text: 'I am looking at it.' }
      : { from: 'bot', text: ANSWERS[text] ?? 'I am not sure. Shall I get a person?' },
  ];
};
</script>

<template>
  <Stack
    :gap="3"
    align="end"
    style="
      max-inline-size: 380px;
      min-block-size: 460px;
      margin-inline: auto;
      justify-content: end;
    "
  >
    <Card v-if="open" style="inline-size: 100%">
      <CardHeader>
        <CardTitle as="h3">{{ person ? 'Ines Moreau' : 'Help' }}</CardTitle>
        <CardDescription>
          {{ person ? 'Answers in a minute' : 'Answers at once' }}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack :gap="3">
          <div style="display: grid; block-size: 200px">
            <MessageScroller :messages="{ label: 'What was said' }">
              <Message
                v-for="({ from, text }, i) in said"
                :key="i"
                :side="from === 'me' ? 'end' : 'start'"
              >
                <MessageContent>
                  <MessageHeader v-if="from === 'Ines Moreau'">
                    <MessageName>{{ from }}</MessageName>
                  </MessageHeader>
                  <Bubble :variant="from === 'me' ? ('primary' as const) : undefined">
                    {{ text }}
                  </Bubble>
                </MessageContent>
              </Message>
            </MessageScroller>
          </div>
          <Stack direction="row" :gap="2" wrap>
            <Button
              v-for="text in Object.keys(ANSWERS)"
              :key="text"
              size="xs"
              @press="ask(text)"
            >
              {{ text }}
            </Button>
            <Button
              v-if="!person"
              size="xs"
              @press="
                person = true;
                said = [
                  ...said,
                  {
                    from: 'Ines Moreau',
                    text: 'Hello, this is Ines. I have read what you wrote.',
                  },
                ];
              "
            >
              Get a person
            </Button>
          </Stack>
          <PromptInput
            label="Your question"
            placeholder="Write a message"
            @submit="({ text }) => ask(text)"
          />
        </Stack>
      </CardContent>
    </Card>
    <Button variant="primary" :aria-expanded="open" @press="open = !open">
      {{ open ? 'Close the help' : 'Help' }}
    </Button>
  </Stack>
</template>
