import { Component, computed, effect, signal } from '@angular/core';
import {
  Badge,
  Button,
  Field,
  Stack,
  Switch,
  Text,
  Textarea,
} from '@flowact/ui-angular';

const LOOK = {
  saved: ['Saved', 'success'],
  waiting: ['Not saved yet', 'warning'],
  saving: ['Saving', 'info'],
  failed: ['Not saved, no connection', 'danger'],
} as const;

/** A note that saves itself, says when it did, and keeps the text when it could not. */
@Component({
  selector: 'app-autosave-note',
  imports: [Badge, Button, Field, Stack, Switch, Text, Textarea],
  template: `
    <div fsStack [gap]="3" style="max-inline-size: 600px; margin-inline: auto">
      <fs-field label="Note on the job">
        <textarea
          fsTextarea
          rows="5"
          [value]="text()"
          (valueChange)="text.set($event); status.set('waiting')"
        ></textarea>
      </fs-field>
      <div fsStack direction="row" [gap]="3" align="center" wrap>
        <span fsBadge role="status" [tone]="LOOK[status()][1]">
          {{ LOOK[status()][0] }}
        </span>
        @if (status() === 'failed') {
          <button fsButton size="sm" (press)="status.set('saving')">Try again</button>
        }
        <p fsText size="sm" tone="muted" style="margin-inline-end: auto">
          {{ shown() }} words
        </p>
        <fs-switch label="Connected" [(checked)]="online" />
      </div>
    </div>
  `,
})
export class AutosaveNote {
  protected readonly LOOK = LOOK;
  protected readonly text = signal(
    'The old frames come out on Thursday. Ola needs a second pair of hands.'
  );
  protected readonly status = signal<keyof typeof LOOK>('saved');
  protected readonly online = signal(true);
  protected readonly shown = computed(() =>
    this.text().trim() ? this.text().trim().split(/\s+/).length : 0
  );

  constructor() {
    // Stands in for your request: it starts when nobody has typed for a moment.
    effect((onCleanup) => {
      this.text();
      this.online();
      if (this.status() !== 'waiting' && this.status() !== 'saving') return;
      const timer = setTimeout(() => {
        this.status.set(
          this.status() === 'waiting' ? 'saving' : this.online() ? 'saved' : 'failed'
        );
      }, 700);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
