<!-- A new account in one card: what is needed, and what happens after. -->
<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Field,
  Form,
  Input,
  Stack,
  toast,
} from '@flowact/ui-vue';

const strong = (is: string) => is.length >= 10;

const email = ref('');
const word = ref('');
const agreed = ref(false);
const busy = ref(false);
const sent = ref(false);
const taken = computed(() => email.value.trim().toLowerCase() === 'hana@example.com');
watchEffect(
  (onCleanup) => {
    if (!busy.value) return;
    const timer = setTimeout(() => {
      busy.value = false;
      sent.value = true;
    }, 900);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'post' }
);
</script>

<template>
  <Card style="max-inline-size: 400px; margin-inline: auto">
    <CardContent v-if="sent">
      <Empty style="margin-inline: auto">
        <EmptyTitle>Look at your mail</EmptyTitle>
        <EmptyDescription>
          We wrote to {{ email }}. The link works for one hour.
        </EmptyDescription>
        <EmptyActions>
          <Button @press="toast('Sent again')">Send it again</Button>
          <Button variant="ghost" @press="sent = false">Another address</Button>
        </EmptyActions>
      </Empty>
    </CardContent>
    <template v-else>
      <CardHeader>
        <CardTitle as="h3">Make an account</CardTitle>
        <CardDescription>Free for thirty days. No card needed.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form
          @submit="
            () => {
              busy = !taken && strong(word);
            }
          "
        >
          <Stack :gap="4">
            <Field label="Your name" name="name" required>
              <Input autocomplete="name" />
            </Field>
            <Field
              label="Email"
              required
              :error="
                taken ? 'This address has an account. Sign in instead.' : undefined
              "
            >
              <Input type="email" autocomplete="email" v-model="email" />
            </Field>
            <Field
              label="Password"
              required
              :error="
                word && !strong(word)
                  ? `${10 - word.length} more characters`
                  : undefined
              "
              description="At least 10 characters"
            >
              <Input type="password" autocomplete="new-password" v-model="word" />
            </Field>
            <Checkbox label="I have read the terms" required v-model="agreed" />
            <Button type="submit" variant="primary" :loading="busy" :disabled="!agreed">
              Make the account
            </Button>
          </Stack>
        </Form>
      </CardContent>
    </template>
  </Card>
</template>
