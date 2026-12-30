/** Sign in: a form with checks of its own and an answer from the server. Any address with the password `letmein` gets in. */
import { Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Checkbox, Field, FieldGroup, Form, type FormValues, Input, Link, PasswordInput } from '@flowact/ui-react';
import { useState } from 'react';

/** Stands in for the app's server. */
const signIn = async ({ password }: FormValues) => {
  await new Promise((done) => setTimeout(done, 400));
  return password === 'letmein';
};

export function Login({ onDone }: { onDone: () => void }) {
  const [refused, setRefused] = useState(false);
  const submit = async (values: FormValues) => {
    setRefused(false);
    if (await signIn(values)) onDone();
    else setRefused(true);
  };
  return (
    <main className="screen-login">
      <Card>
        <CardHeader>
          <CardTitle as="h1">Sign in</CardTitle>
          <CardDescription>Use your work email.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form onSubmit={submit}>
            <FieldGroup>
              {refused && (
                <Alert tone="danger" live="assertive">
                  <AlertDescription>The email or the password is wrong.</AlertDescription>
                </Alert>
              )}
              <Field label="Email" name="email" required>
                <Input type="email" autoComplete="username" />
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
  );
}
