<!-- Sign in: a form with checks of its own and an answer from the server. Any address with the password `letmein` gets in. -->
<script lang="ts">
  import { Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Checkbox, Field, FieldGroup, Form, type FormValues, Input, Link, PasswordInput } from '@flowact/ui-svelte';

  const { onDone }: { onDone: () => void } = $props();
  let refused = $state(false);

  /** Stands in for the app's server. */
  const signIn = async ({ password }: FormValues) => {
    await new Promise((done) => setTimeout(done, 400));
    return password === 'letmein';
  };
  const submit = async (values: FormValues) => {
    refused = false;
    if (await signIn(values)) onDone();
    else refused = true;
  };
</script>

<main class="screen-login">
  <Card>
    <CardHeader>
      <CardTitle as="h1">Sign in</CardTitle>
      <CardDescription>Use your work email.</CardDescription>
    </CardHeader>
    <CardContent>
      <Form onSubmit={submit}>
        <FieldGroup>
          {#if refused}
            <Alert tone="danger" live="assertive">
              <AlertDescription>The email or the password is wrong.</AlertDescription>
            </Alert>
          {/if}
          <Field label="Email" name="email" required>
            <Input type="email" autocomplete="username" />
          </Field>
          <Field label="Password" name="password" required>
            <PasswordInput autoComplete="current-password" />
          </Field>
          <Checkbox name="remember" label="Keep me signed in" />
          <Button type="submit" variant="primary">Sign in</Button>
        </FieldGroup>
      </Form>
    </CardContent>
    <CardFooter>
      <Link href="#reset">Forgot your password?</Link>
    </CardFooter>
  </Card>
</main>
