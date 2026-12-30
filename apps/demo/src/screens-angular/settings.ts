/** Settings: tabs, a form that is saved as a whole, switches that take effect at once, and a deletion that asks first. */
import { Component, signal } from '@angular/core';
import { AlertDialog, Button, ColorModeSwitch, Field, FieldGroup, Form, Heading, Input, RadioGroup, Select, Stack, Switch, TabPanel, Tabs, Text, Textarea, toast, Trigger } from '@flowact/ui-angular';
import { DIGEST, TABS, ZONES } from '../screens/settings-data.ts';

@Component({
  selector: 'main[demoSettings]',
  imports: [AlertDialog, Button, ColorModeSwitch, Field, FieldGroup, Form, Heading, Input, RadioGroup, Select, Stack, Switch, TabPanel, Tabs, Text, Textarea, Trigger],
  // `title` is bound, as a plain attribute stays on the element and the browser shows it as a tooltip over the whole dialog.
  template: `
    <ng-content />
    <h1 fsHeading [size]="1">Settings</h1>
    <fs-tabs label="Settings" [items]="tabs" [(value)]="tab">
      <ng-template fsTabPanel="profile">
        <form fsForm [onSubmit]="save" class="screen-form">
          <div fsFieldGroup>
            <fs-field label="Name" name="name" required><input fsInput defaultValue="Ada Lovelace" autocomplete="name" /></fs-field>
            <fs-field label="Time zone" name="zone" description="Dates and times show in this zone."><fs-select [items]="zones" defaultValue="Asia/Seoul" /></fs-field>
            <fs-field label="About" name="about"><textarea fsTextarea rows="3"></textarea></fs-field>
            <button fsButton type="submit" variant="primary">Save</button>
          </div>
        </form>
      </ng-template>
      <ng-template fsTabPanel="notifications">
        <div fsStack [gap]="5" class="screen-form">
          <fs-switch label="Work is assigned to me" [(checked)]="assigned" />
          <fs-switch label="My work is late" [(checked)]="late" />
          <fs-switch label="Someone comments" [(checked)]="comments" />
          <fs-radio-group label="Summary by email" [items]="digests" [(value)]="digest" />
        </div>
      </ng-template>
      <ng-template fsTabPanel="workspace">
        <div fsStack [gap]="5" align="start" class="screen-form">
          <fs-color-mode-switch [iconOnly]="false" />
          <p fsText>Deleting the workspace removes its projects for everyone.</p>
          <button fsButton tone="danger" [fsTrigger]="deletion">Delete workspace</button>
          <fs-alert-dialog #deletion title="Delete the workspace?" description="Its projects cannot be brought back." [messages]="{ confirm: 'Delete' }" tone="danger" [onConfirm]="remove" />
        </div>
      </ng-template>
    </fs-tabs>
  `,
})
export class Settings {
  readonly tabs = TABS;
  readonly zones = ZONES;
  readonly digests = DIGEST;
  readonly tab = signal('profile');
  readonly assigned = signal(true);
  readonly late = signal(true);
  readonly comments = signal(false);
  readonly digest = signal('weekly');

  readonly save = async () => {
    await new Promise((done) => setTimeout(done, 400));
    toast.success('Profile saved');
  };
  readonly remove = () => void toast('Workspace deleted');
}
