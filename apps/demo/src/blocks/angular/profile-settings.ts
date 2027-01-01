import { Component, computed, signal } from '@angular/core';
import {
  Avatar,
  Button,
  Card,
  CardContent,
  Column,
  Columns,
  Field,
  FileUpload,
  Form,
  Input,
  Stack,
  Switch,
  Text,
  Textarea,
} from '@flowact/ui-angular';

const FIRST = {
  name: 'Hana Seo',
  role: 'Site lead',
  about: 'I open the site at eight.',
  mail: true,
};

/** Your picture, your name, and what the others see, with a card that shows it. */
@Component({
  selector: 'app-profile-settings',
  imports: [
    Avatar,
    Button,
    Card,
    CardContent,
    Column,
    Columns,
    Field,
    FileUpload,
    Form,
    Input,
    Stack,
    Switch,
    Text,
    Textarea,
  ],
  template: `
    <div fsColumns [columns]="{ base: 1, md: 5 }" [gap]="5">
      <div fsColumn [span]="{ base: 1, md: 3 }">
        <form fsForm [onSubmit]="submit">
          <div fsStack [gap]="4">
            <fs-file-upload
              accept="image/*"
              [maxSize]="2_000_000"
              variant="button"
              [list]="false"
              description="Up to 2 MB"
              (valueChange)="pick($event.at(-1))"
              [aria]="{ 'aria-label': 'Your picture' }"
            />
            <fs-field label="Name" required>
              <input
                fsInput
                autocomplete="name"
                [value]="me().name"
                (valueChange)="onChange($event)"
              />
            </fs-field>
            <fs-field label="What you do">
              <input fsInput [value]="me().role" (valueChange)="onChange2($event)" />
            </fs-field>
            <fs-field label="A few words">
              <textarea
                fsTextarea
                rows="2"
                maxlength="80"
                [value]="me().about"
                (valueChange)="onChange3($event)"
              ></textarea>
            </fs-field>
            <fs-switch
              label="Show my address to the others"
              [checked]="me().mail"
              (checkedChange)="showMyAddress($event)"
            />
            <div fsStack direction="row" [gap]="2" align="center" justify="end">
              <p
                fsText
                role="status"
                size="sm"
                tone="muted"
                style="margin-inline-end: auto"
              >
                {{ changed() ? 'Not saved' : 'Saved' }}
              </p>
              <button
                fsButton
                variant="ghost"
                [disabled]="!changed()"
                (press)="me.set(saved())"
              >
                Undo
              </button>
              <button fsButton type="submit" variant="primary" [disabled]="!changed()">
                Save
              </button>
            </div>
          </div>
        </form>
      </div>
      <div fsColumn [span]="{ base: 1, md: 2 }">
        <div fsStack [gap]="2">
          <p fsText size="sm" tone="muted">What the others see</p>
          <div fsCard>
            <div fsCardContent>
              <div fsStack [gap]="3" align="center">
                <fs-avatar
                  [name]="me().name || '?'"
                  size="lg"
                  decorative
                  [src]="src() ? src()! : undefined"
                />
                <div fsStack [gap]="0" align="center">
                  <p fsText weight="medium">{{ me().name }}</p>
                  <p fsText size="sm" tone="muted">{{ me().role }}</p>
                </div>
                <p fsText style="text-align: center; overflow-wrap: anywhere">
                  {{ me().about }}
                </p>
                @if (me().mail) {
                  <p fsText size="sm" tone="muted">hana&#64;example.com</p>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ProfileSettings {
  protected readonly saved = signal(FIRST);
  protected readonly me = signal(FIRST);
  protected readonly src = signal<string | undefined>(undefined);
  protected readonly changed = computed(
    () => JSON.stringify(this.me()) !== JSON.stringify(this.saved())
  );
  protected readonly pick = (file?: File) => {
    if (this.src()) URL.revokeObjectURL(this.src()!);
    this.src.set(file && URL.createObjectURL(file));
  };
  protected readonly onChange = (name: string) => {
    this.me.set({ ...this.me(), name });
  };
  protected readonly onChange2 = (role: string) => {
    this.me.set({ ...this.me(), role });
  };
  protected readonly onChange3 = (about: string) => {
    this.me.set({ ...this.me(), about });
  };
  protected readonly showMyAddress = (mail: boolean) => {
    this.me.set({ ...this.me(), mail });
  };
  protected readonly submit = () => {
    this.saved.set(this.me());
  };
}
