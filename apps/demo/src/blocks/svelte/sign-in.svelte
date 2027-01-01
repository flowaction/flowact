<!-- Sign in, with an answer for a wrong password. Any address with the password `letmein` gets in. -->
<script lang="ts">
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
  } from '@flowact/ui-svelte';

  /** Stands in for the server of your app. */
  const ask = async ({ password }: FormValues) => {
    await new Promise((done) => setTimeout(done, 400));
    return password === 'letmein';
  };

  let refused = $state(false);
  const submit = async (values: FormValues) => {
    refused = false;
    if (await ask(values)) toast.success(`Hello, ${String(values['email'])}`);
    else refused = true;
  };
</script>

<Card style="max-inline-size: 400px; margin-inline: auto">
  <CardHeader>
    <CardTitle as="h3">Sign in</CardTitle>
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
          <PasswordInput autocomplete="current-password" />
        </Field>
        <Checkbox name="remember" label="Keep me signed in" />
        <Button type="submit" variant="primary">Sign in</Button>
      </FieldGroup>
    </Form>
  </CardContent>
  <CardFooter><Link href="#reset">Forgot your password?</Link></CardFooter>
</Card>
