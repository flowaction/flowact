<!-- Sign in, with an answer for a wrong password. Any address with the password `letmein` gets in. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  Field,
  FieldGroup,
  Form,
  type FormValues,
  Input,
  Link,
  PasswordInput,
  toast,
} from '@flowact/ui-vue';

/** Stands in for the server of your app. */
const ask = async ({ password }: FormValues) => {
  await new Promise((done) => setTimeout(done, 400));
  return password === 'letmein';
};

const refused = ref(false);
const submit = async (values: FormValues) => {
  refused.value = false;
  if (await ask(values)) toast.success(`Hello, ${String(values['email'])}`);
  else refused.value = true;
};
</script>

<template>
  <Card style="max-inline-size: 400px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Sign in</CardTitle>
      <CardDescription>Use your work email.</CardDescription>
    </CardHeader>
    <CardContent>
      <Form @submit="submit">
        <FieldGroup>
          <Alert v-if="refused" tone="danger" live="assertive">
            <AlertDescription>The email or the password is wrong.</AlertDescription>
          </Alert>
          <Field label="Email" name="email" required>
            <Input type="email" autocomplete="username" />
          </Field>
          <Field label="Password" name="password" required>
            <PasswordInput auto-complete="current-password" />
          </Field>
          <Checkbox name="remember" label="Keep me signed in" />
          <Button type="submit" variant="primary">Sign in</Button>
        </FieldGroup>
      </Form>
    </CardContent>
    <CardFooter><Link href="#reset">Forgot your password?</Link></CardFooter>
  </Card>
</template>
