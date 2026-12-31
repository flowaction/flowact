<!-- Help where you are: an answer to look up, and a person when there is none. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Accordion,
  AccordionItem,
  Button,
  Field,
  Form,
  Popover,
  SearchInput,
  Stack,
  Text,
  Textarea,
  toast,
} from '@flowact/ui-vue';

const ANSWERS = [
  { title: 'Move a task', text: 'Drag its bar, or change its first day in the panel.' },
  { title: 'Undo a change', text: 'Press Ctrl and Z, or Undo over the plan.' },
  { title: 'Invite someone', text: 'People, then Invite. They get an email.' },
  { title: 'Print a plan', text: 'Export, then PDF. Choose the paper first.' },
];

const word = ref('');
const ask = ref(false);
const found = computed(() =>
  ANSWERS.filter(({ title, text }) =>
    `${title} ${text}`.toLowerCase().includes(word.value.trim().toLowerCase())
  )
);
</script>

<template>
  <Stack direction="row" :gap="3" align="center" justify="between">
    <Text weight="medium">Greenhouse retrofit</Text>
    <Popover
      title="Help"
      align="end"
      @update:open="
        (open) => {
          if (!open) ask = false;
        }
      "
    >
      <template #trigger="props"><Button v-bind="props">Help</Button></template>
      <template #default="{ close }">
        <Stack :gap="3" style="inline-size: min(340px, 80vw)">
          <Form
            v-if="ask"
            @submit="() => (close(), void toast.success('We answer in an hour'))"
          >
            <Stack :gap="3">
              <Field label="Your question" name="question" required>
                <Textarea :rows="4" :default-value="word" />
              </Field>
              <Stack direction="row" :gap="2" justify="end">
                <Button variant="ghost" @press="ask = false">Back</Button>
                <Button type="submit" variant="primary">Send it</Button>
              </Stack>
            </Stack>
          </Form>
          <template v-else>
            <SearchInput
              aria-label="Search the help"
              placeholder="What do you want to do?"
              v-model="word"
            />
            <Accordion v-if="found.length">
              <AccordionItem
                v-for="{ title, text } in found"
                :key="title"
                :value="title"
                :label="title"
              >
                {{ text }}
              </AccordionItem>
            </Accordion>
            <Text v-else tone="muted">No answer for that yet.</Text>
            <Button @press="ask = true">Ask a person</Button>
          </template>
        </Stack>
      </template>
    </Popover>
  </Stack>
</template>
