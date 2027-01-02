import { Component, signal } from '@angular/core';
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
} from '@flowact/ui-angular';

/** Stands in for the server of your app. */
const ask = async ({ password }: FormValues) => {
  await new Promise((done) => setTimeout(done, 400));
  return password === 'letmein';
};

/** Sign in, with an answer for a wrong password. Any address with the password `letmein` gets in. */
@Component({
  selector: 'app-sign-in',
  imports: [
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
    Input,
    Link,
    PasswordInput,
  ],
  template: `
    <div fsCard style="max-inline-size: 400px; margin-inline: auto">
      <div fsCardHeader>
        <h3 fsCardTitle>Sign in</h3>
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
      <div fsCardFooter><a fsLink href="#reset">Forgot your password?</a></div>
    </div>
  `,
})
export class SignIn {
  protected readonly refused = signal(false);
  protected readonly submit = async (values: FormValues) => {
    this.refused.set(false);
    if (await ask(values)) toast.success(`Hello, ${String(values['email'])}`);
    else this.refused.set(true);
  };
}
