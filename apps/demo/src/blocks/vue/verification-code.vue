<!-- Six digits from an email: a wrong code says so, and a new one can be sent after a while. -->
<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  OtpInput,
  Stack,
  Text,
} from '@flowact/ui-vue';

const RIGHT = '482917';

const code = ref('');
const status = ref<'open' | 'wrong' | 'in'>('open');
const wait = ref(20);
watchEffect(
  (onCleanup) => {
    if (!wait.value) return;
    const timer = setTimeout(() => {
      wait.value = wait.value - 1;
    }, 1000);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
const check = (typed: string) => {
  status.value = typed === RIGHT ? 'in' : 'wrong';
};
</script>

<template>
  <Card style="max-inline-size: 400px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">
        {{ status === 'in' ? 'You are in' : 'Check your email' }}
      </CardTitle>
      <CardDescription>
        {{
          status === 'in'
            ? 'This device stays signed in for 30 days.'
            : `We sent six digits to clara@example.com. Here they are ${RIGHT}.`
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Button
        v-if="status === 'in'"
        @press="
          status = 'open';
          code = '';
        "
      >
        Start again
      </Button>
      <Stack v-else :gap="4">
        <OtpInput
          aria-label="Code from the email"
          :groups="[3, 3]"
          :length="6"
          :model-value="code"
          @update:model-value="
            (next) => {
              code = next;
              status = 'open';
            }
          "
          @complete="check"
          :invalid="status === 'wrong'"
        />
        <Text v-if="status === 'wrong'" tone="danger" size="sm" role="alert">
          That code is not right. Look for the newest email.
        </Text>
        <Stack direction="row" :gap="2" align="center" wrap>
          <Button
            size="sm"
            :disabled="wait > 0"
            @press="
              wait = 20;
              code = '';
              status = 'open';
            "
          >
            Send a new code
          </Button>
          <Text v-if="wait > 0" tone="muted" size="sm">in {{ wait }} seconds</Text>
        </Stack>
      </Stack>
    </CardContent>
  </Card>
</template>
