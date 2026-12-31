<!-- Before the browser asks, say what for. And what to do when the answer was no. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  Heading,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

type State = 'ask' | 'yes' | 'no';
const WORDS = {
  ask: [
    'Hear when a task is yours',
    'We send a message when somebody gives you a task, and at no other time. Your browser asks once.',
  ],
  yes: ['Messages are on', 'You hear about new tasks, even when this page is closed.'],
  no: [
    'Your browser said no',
    'It does not ask twice. Open the lock beside the address, choose Notifications, then Allow.',
  ],
} as const;

const status = ref<State>('ask');
const asking = ref(false);
const title = computed(() => WORDS[status.value][0]);
const text = computed(() => WORDS[status.value][1]);
const answer = (next: State) => {
  status.value = next;
  asking.value = false;
};
</script>

<template>
  <Card style="max-inline-size: 460px; margin-inline: auto">
    <CardContent>
      <Stack :gap="4">
        <Stack :gap="2" role="status">
          <Stack direction="row" :gap="2" align="center">
            <Heading as="h3" :size="3">{{ title }}</Heading>
            <Badge
              v-if="status !== 'ask'"
              :tone="status === 'yes' ? 'success' : 'danger'"
            >
              {{ status === 'yes' ? 'On' : 'Off' }}
            </Badge>
          </Stack>
          <Text>{{ text }}</Text>
        </Stack>
        <Stack direction="row" :gap="2" wrap>
          <template v-if="status === 'ask'">
            <Dialog
              title="The browser asks"
              description="Here your app calls Notification.requestPermission()."
              size="sm"
              v-model:open="asking"
            >
              <template #trigger="props">
                <Button variant="primary" v-bind="props">Turn messages on</Button>
              </template>
              <template #default>
                <Stack direction="row" :gap="2" justify="end">
                  <Button @press="answer('no')">Block</Button>
                  <Button variant="primary" @press="answer('yes')">Allow</Button>
                </Stack>
              </template>
            </Dialog>
            <Button variant="ghost" @press="toast('We ask again next week')">
              Not now
            </Button>
          </template>
          <Button v-if="status !== 'ask'" @press="status = 'ask'">
            {{ status === 'yes' ? 'Turn them off' : 'I have changed it' }}
          </Button>
        </Stack>
      </Stack>
    </CardContent>
  </Card>
</template>
