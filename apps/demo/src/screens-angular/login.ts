/** Sign in: a form with checks of its own and an answer from the server. Any address with the password `letmein` gets in. */
import { Component, output, signal } from '@angular/core';
import { Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Checkbox, Field, FieldGroup, Form, type FormValues, Input, Link, PasswordInput } from '@flowact/ui-angular';

/** Stands in for the app's server. */
const signIn = async ({ password }: FormValues) => {
  await new Promise((done) => setTimeout(done, 400));
  return password === 'letmein';
};

@Component({
  selector: 'main[demoLogin]',
  imports: [Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Checkbox, Field, FieldGroup, Form, Input, Link, PasswordInput],
  template: `
    <div fsCard>
      <div fsCardHeader>
        <h1 fsCardTitle>Sign in</h1>
        <p fsCardDescription>Use your work email.</p>
      </div>
      <div fsCardContent>
        <form fsForm [onSubmit]="submit">
          <div fsFieldGroup>
            @if (refused()) {
              <div fsAlert tone="danger" live="assertive">
                <div fsAlertDescription>The email or the password is wrong.</div>
              </div>
            }
            <fs-field label="Email" name="email" required>
              <input fsInput type="email" autocomplete="username" />
            </fs-field>
            <fs-field label="Password" name="password" required>
              <fs-password-input autoComplete="current-password" />
            </fs-field>
            <fs-checkbox name="remember" label="Keep me signed in" />
            <button fsButton type="submit" variant="primary">Sign in</button>
          </div>
        </form>
      </div>
      <div fsCardFooter>
        <a fsLink href="#reset">Forgot your password?</a>
      </div>
    </div>
  `,
})
export class Login {
  readonly done = output();
  readonly refused = signal(false);

  readonly submit = async (values: FormValues) => {
    this.refused.set(false);
    if (await signIn(values)) this.done.emit();
    else this.refused.set(true);
  };
}
