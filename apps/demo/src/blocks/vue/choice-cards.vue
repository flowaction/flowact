<!-- A choice that needs a sentence, and what comes of it. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  RadioGroup,
  Text,
  toast,
} from '@flowact/ui-vue';

const WAYS = [
  { value: 'now', label: 'Start now', description: 'The team gets the plan today.' },
  {
    value: 'monday',
    label: 'Start on Monday',
    description: 'Everyone has the weekend to read it.',
  },
  { value: 'draft', label: 'Keep it as a draft', description: 'Only you can see it.' },
];
const THEN: Readonly<Record<string, string>> = {
  now: 'Six people get a mail.',
  monday: 'The mail goes out on January 25.',
  draft: 'No mail is sent.',
};

const way = ref<string>('monday');
</script>

<template>
  <Card style="max-inline-size: 520px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">When does the plan start?</CardTitle></CardHeader>
    <CardContent>
      <RadioGroup
        label="Start of the plan"
        :items="WAYS"
        v-model="way"
        variant="card"
      />
    </CardContent>
    <CardFooter style="justify-content: space-between; gap: 12px">
      <Text tone="muted" size="sm" role="status">{{ THEN[way] }}</Text>
      <Button
        variant="primary"
        @press="toast.success(WAYS.find(({ value }) => value === way)!.label)"
      >
        Go on
      </Button>
    </CardFooter>
  </Card>
</template>
