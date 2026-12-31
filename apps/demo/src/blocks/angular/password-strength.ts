import { Component, computed, signal } from '@angular/core';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Form,
  PasswordInput,
  Progress,
  Stack,
  Text,
  toast,
} from '@flowact/ui-angular';
import { line } from '@flowact/theme/icons/line';

const RULES = [
  { text: 'Twelve characters or more', keeps: (word: string) => word.length >= 12 },
  {
    text: 'A small and a capital letter',
    keeps: (word: string) => /[a-z]/.test(word) && /[A-Z]/.test(word),
  },
  { text: 'A number or a sign', keeps: (word: string) => /[^a-zA-Z]/.test(word) },
  {
    text: 'Not your name',
    keeps: (word: string) => word !== '' && !/hana|seo/i.test(word),
  },
];
const NAMES = ['Not a password yet', 'Weak', 'Fair', 'Good', 'Strong'];

/** A new password with its rules, each one marked as soon as it is kept. */
@Component({
  selector: 'app-password-strength',
  imports: [
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    Field,
    Form,
    PasswordInput,
    Progress,
    Stack,
    Text,
  ],
  template: `
    <div fsCard style="max-inline-size: 420px; margin-inline: auto">
      <div fsCardHeader><h3 fsCardTitle>Choose a new password</h3></div>
      <div fsCardContent>
        <form fsForm [onSubmit]="submit">
          <div fsStack [gap]="4">
            <fs-field label="New password">
              <fs-password-input autoComplete="new-password" [(value)]="word" />
            </fs-field>
            <div fsStack [gap]="2">
              <fs-progress
                label="Strength"
                hideLabel
                size="sm"
                [value]="kept()"
                [max]="4"
                [tone]="kept() < 2 ? 'danger' : kept() < 4 ? 'warning' : 'success'"
              />
              <p fsText size="sm" weight="medium" role="status">{{ NAMES[kept()] }}</p>
            </div>
            <ul fsStack [gap]="2" style="margin: 0; padding: 0; list-style: none">
              @for (row of RULES; track row.text) {
                <li fsStack direction="row" [gap]="2" align="center">
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    [attr.stroke]="
                      row.keeps(word()) ? 'var(--fs-success)' : 'currentColor'
                    "
                    stroke-width="2"
                    [attr.aria-label]="row.keeps(word()) ? 'Kept' : 'Not yet'"
                    role="img"
                    [attr.opacity]="row.keeps(word()) ? 1 : 0.4"
                  >
                    <path
                      [attr.d]="row.keeps(word()) ? line.icons.check! : 'M6 12h12'"
                    />
                  </svg>
                  <p fsText size="sm">{{ row.text }}</p>
                </li>
              }
            </ul>
            <button fsButton type="submit" variant="primary" [disabled]="kept() < 4">
              Change the password
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class PasswordStrength {
  protected readonly NAMES = NAMES;
  protected readonly RULES = RULES;
  protected readonly line = line;
  protected readonly word = signal('greenHouse');
  protected readonly kept = computed(
    () => RULES.filter(({ keeps }) => keeps(this.word())).length
  );
  protected readonly submit = () => {
    this.word.set('');
    void toast.success('Your password is changed');
  };
}
