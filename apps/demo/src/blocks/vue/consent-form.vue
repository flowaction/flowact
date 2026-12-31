<!-- What somebody agrees to, one by one: what has to be, and what is up to them. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  Collapsible,
  Stack,
  Switch,
  Text,
} from '@flowact/ui-vue';

const ASKS = [
  {
    id: 'run',
    name: 'To do the work',
    text: 'Your name, address, and the plan of the house.',
    must: true,
  },
  {
    id: 'photo',
    name: 'To show photos',
    text: 'Pictures of the work on our site, without your name.',
    must: false,
  },
  {
    id: 'news',
    name: 'To write to you',
    text: 'Four letters a year. You can stop them in each one.',
    must: false,
  },
];

const yes = shallowRef<readonly string[]>(['run']);
const read = ref(false);
const done = ref(false);
const all = computed(() => yes.value.length === ASKS.length);
</script>

<template>
  <Card style="max-inline-size: 560px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">What we may do with your data</CardTitle>
      <CardDescription role="status">
        {{
          done
            ? `Kept: ${yes.length} of ${ASKS.length}`
            : 'You can change this at any time.'
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <Stack
          v-for="{ id, name, text, must } in ASKS"
          :key="id"
          direction="row"
          :gap="3"
          align="center"
        >
          <Stack :gap="0" style="flex: 1">
            <Text weight="medium">{{ name }}</Text>
            <Text size="sm" tone="muted">{{ text }}</Text>
          </Stack>
          <Badge v-if="must" size="sm">Has to be</Badge>
          <Switch
            v-else
            :aria-label="name"
            :model-value="yes.includes(id)"
            :disabled="done"
            @update:model-value="
              (on) => {
                yes = on ? [...yes, id] : yes.filter((one) => one !== id);
              }
            "
          />
        </Stack>
        <Collapsible label="The whole text">
          We keep your data for ten years, as the law asks for bills. After that it is
          deleted. You can ask for a copy, and for a change, by letter or by mail.
        </Collapsible>
        <Checkbox label="I have read the text" v-model="read" :disabled="done" />
      </Stack>
    </CardContent>
    <CardFooter style="gap: 8px; flex-wrap: wrap; justify-content: flex-end">
      <Button v-if="done" @press="done = false">Change it</Button>
      <template v-else>
        <Button
          :disabled="!read || all"
          @press="
            yes = ASKS.map(({ id }) => id);
            done = true;
          "
        >
          Yes to all
        </Button>
        <Button variant="primary" :disabled="!read" @press="done = true">
          Keep my choice
        </Button>
      </template>
    </CardFooter>
  </Card>
</template>
