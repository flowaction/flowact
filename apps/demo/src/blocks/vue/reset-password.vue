<!-- Three small steps back into an account: the address, the mail, and a new password. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  Form,
  Input,
  Stack,
} from '@flowact/ui-vue';

const step = ref(0);
const email = ref('');
const one = ref('');
const two = ref('');
const short = computed(() => one.value.length > 0 && one.value.length < 10);
const differ = computed(() => two.value.length > 0 && one.value !== two.value);
</script>

<template>
  <Card style="max-inline-size: 400px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">
        {{
          [
            'Forgot your password?',
            'Look at your mail',
            'A new password',
            'That worked',
          ][step]
        }}
      </CardTitle>
      <CardDescription role="status">
        {{
          [
            'We send you a link.',
            `If ${email} has an account, a link is there.`,
            'At least 10 characters.',
            'You can sign in with it now.',
          ][step]
        }}
      </CardDescription>
    </CardHeader>
    <CardContent>
      <Form
        v-if="step === 0"
        @submit="
          () => {
            step = 1;
          }
        "
      >
        <Stack :gap="4">
          <Field label="Email" required>
            <Input type="email" autocomplete="email" v-model="email" />
          </Field>
          <Button type="submit" variant="primary">Send the link</Button>
        </Stack>
      </Form>
      <Stack v-if="step === 1" :gap="3">
        <Button variant="primary" @press="step = 2">Open the link</Button>
        <Button variant="ghost" @press="step = 0">Another address</Button>
      </Stack>
      <Form
        v-if="step === 2"
        @submit="
          () => {
            if (one.length >= 10 && one === two) step = 3;
          }
        "
      >
        <Stack :gap="4">
          <Field
            label="New password"
            required
            :error="short ? `${10 - one.length} more characters` : undefined"
          >
            <Input type="password" autocomplete="new-password" v-model="one" />
          </Field>
          <Field
            label="Once more"
            required
            :error="differ ? 'The two are not the same' : undefined"
          >
            <Input type="password" autocomplete="new-password" v-model="two" />
          </Field>
          <Button type="submit" variant="primary">Keep it</Button>
        </Stack>
      </Form>
      <Button
        v-if="step === 3"
        variant="primary"
        @press="
          step = 0;
          one = '';
          two = '';
        "
      >
        Sign in
      </Button>
    </CardContent>
  </Card>
</template>
