/** UI kit fields, Angular. */
import { Button, Checkbox, CheckboxGroup, Combobox, DatePicker, Dialog, Empty, EmptyTitle, Field, FieldGroup, FieldSet, Form, Input, InputClear, InputGroup, InputGroupAddon, Kbd, Label, MonthPicker, NativeSelect, PasswordInput, RadioGroup, Select, Switch, Textarea, type FormErrors } from '@flowact/ui-angular';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { change, mountPage } from './ui-basics-setup.ts';
import { ICON_SEARCH, LATE, note, PLACES, save, SCHEMA, sendLate, SIZES, STATUS, TWO_ERRORS, TYPES } from './ui-fields-setup.ts';

@Component({
  selector: 'fs-ui-fields',
  imports: [Button, Checkbox, CheckboxGroup, Combobox, DatePicker, Dialog, Empty, EmptyTitle, Field, FieldGroup, FieldSet, Form, Input, InputClear, InputGroup, InputGroupAddon, Kbd, Label, MonthPicker, NativeSelect, PasswordInput, RadioGroup, Select, Switch, Textarea],
  template: `<main class="ui-fields">
    <section id="sizes">
      @for (size of sizes; track size) {
        <div class="ui-row">
          <input fsInput [size]="size" [attr.aria-label]="'Input ' + size" [placeholder]="size" />
          <fs-native-select [size]="size" [items]="statuses" [aria]="{ 'aria-label': 'Native ' + size }" />
          <button fsButton [size]="size">Go</button>
        </div>
      }
      <input fsInput aria-label="Read only" readOnly defaultValue="Read only" />
      <input fsInput aria-label="Disabled" disabled defaultValue="Disabled" />
      <input fsInput aria-label="Invalid" invalid defaultValue="Invalid" />
      <div>
        <label fsLabel for="alone" required>Label alone</label>
        <input fsInput id="alone" required [value]="title()" (valueChange)="note('title', $event); title.set($event)" />
      </div>
    </section>

    <section id="types">
      @for (type of types; track type) {
        <fs-field [label]="'Type ' + type" [name]="type" orientation="horizontal"><input fsInput [type]="type" /></fs-field>
      }
    </section>

    <section id="groups">
      <div fsInputGroup>
        <span fsInputGroupAddon>$</span>
        <input fsInput aria-label="Price in dollars" defaultValue="12" />
        <span fsInputGroupAddon>.00</span>
      </div>
      <div fsInputGroup size="lg">
        <span fsInputGroupAddon variant="solid">https://</span>
        <input fsInput aria-label="Site" [placeholder]="shown() ? 'example or sample' : 'example'" />
        <span fsInputGroupAddon variant="solid">.com</span>
      </div>
      <div fsInputGroup size="sm">
        <span fsInputGroupAddon><svg class="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="search" /></svg></span>
        <input fsInput type="search" aria-label="Search people" defaultValue="Hollis" (valueChange)="note('search', $event)" />
        <button fsInputClear></button>
        <kbd fsKbd>K</kbd>
      </div>
      <div fsInputGroup>
        <input fsInput aria-label="Invite" placeholder="name@example.com" />
        <button fsButton variant="secondary">Send</button>
      </div>
      <div fsInputGroup>
        <span fsInputGroupAddon block>Comment</span>
        <textarea fsTextarea aria-label="Comment" autoResize minRows="2" maxRows="5" [placeholder]="shown() ? 'Say more' : 'Say something'"></textarea>
        <span fsInputGroupAddon block>
          <button fsButton variant="ghost">Attach</button>
          <button fsButton variant="primary">Post</button>
        </span>
      </div>
    </section>

    <section id="fields">
      <fs-field label="Bio" description="Shown on your page." name="bio" count>
        <textarea fsTextarea autoResize minRows="2" maxRows="4" maxlength="80" defaultValue="I write about type."></textarea>
      </fs-field>
      <fs-field label="Notes" name="notes"><textarea fsTextarea rows="2" resize="none"></textarea></fs-field>
      <fs-field label="New password" [error]="twoErrors" name="next">
        <fs-password-input autoComplete="new-password" [visible]="shown()" (visibleChange)="note('visible', $event); shown.set($event)" />
      </fs-field>
      <fs-field label="Place" required name="place"><fs-native-select [items]="places" [value]="place()" (valueChange)="note('place', $event); place.set($event)" /></fs-field>
      <fs-field label="Office" description="Where you sit." name="office" orientation="responsive"><fs-native-select [items]="places" placeholder="Choose a place" /></fs-field>
      <fs-field label="Status" error="Choose a status." required name="status"><fs-select [items]="statuses" [value]="status()" (valueChange)="note('status', $event); status.set($event)" /></fs-field>
      <fs-field label="Off field" description="Its control is off too." disabled><input fsInput defaultValue="Off" /></fs-field>
      <fs-field label="Terms" description="Ask us first."><fs-checkbox label="I accept" description="All of them" /></fs-field>
      <fs-field label="Alerts" description="By email."><fs-switch /></fs-field>
      <fs-field label="Sync" description="Runs at night."><fs-switch label="Every day" description="At two" /></fs-field>
      <fs-field label="Progress"><fs-radio-group [items]="statuses" /></fs-field>
      <fs-field label="Include" description="At least one."><fs-checkbox-group [items]="statuses" /></fs-field>
      <fieldset fsFieldSet legend="Billing address" description="Same as shipping." disabled>
        <div fsFieldGroup>
          <fs-field label="Street" orientation="responsive"><input fsInput /></fs-field>
        </div>
      </fieldset>
    </section>

    <section id="sign-up">
      <form fsForm [schema]="schema" [errors]="taken()" validateOn="blur" [onSubmit]="save" (busyChange)="busy.set($event)" aria-label="Sign up">
        <fs-field label="Email" name="email" required><input fsInput type="email" autocomplete="email" /></fs-field>
        <fs-field label="Password" name="password"><fs-password-input /></fs-field>
        <fs-field label="City" name="address.city" [messages]="{ valueMissing: 'Which city?' }"><input fsInput /></fs-field>
        <button fsButton type="submit" variant="primary" [loading]="busy()">Sign up</button>
        <button fsButton type="reset">Reset</button>
      </form>
      <button fsButton (press)="taken.set({ email: 'Blocked by the server.' })">Send errors</button>
    </section>

    <section id="plain">
      <form fsForm [onSubmit]="plain" validateOn="change" aria-label="Plain">
        <fs-field label="Nickname" name="nick" required><input fsInput minlength="3" /></fs-field>
        <fs-field label="Where" name="where" required><fs-native-select [items]="places" placeholder="Choose" /></fs-field>
        <fs-field label="State" name="state"><fs-select [items]="statuses" [value]="status()" (valueChange)="status.set($event)" /></fs-field>
        <input fsInput name="code" aria-label="Code" required />
        <button fsButton type="submit" variant="primary">Save</button>
        <button fsButton type="reset">Start over</button>
      </form>
    </section>

    <section id="late">
      <form fsForm [schema]="late" validateOn="blur" [onSubmit]="sendLate" aria-label="Late">
        <div hidden><fs-field label="Team secret" name="secret"><input fsInput /></fs-field></div>
        <fs-field label="Team name" name="name"><input fsInput /></fs-field>
        <button fsButton type="submit" variant="primary">Send late</button>
        <button fsButton type="submit" aria-disabled="true">Not allowed</button>
      </form>
    </section>

    <section id="narrow">
      <fs-field label="Country"><fs-combobox [items]="places" [aria]="{}" /></fs-field>
      <fs-field label="Month"><fs-month-picker /></fs-field>
      <fs-field label="Stay"><fs-date-picker range [defaultValue]="stay" /></fs-field>
      <div fsEmpty><div fsEmptyTitle>Nothing here yet</div></div>
    </section>

    <section id="window">
      <button fsButton (press)="finding.set(true)">Open window</button>
      <fs-dialog [open]="finding()" title="Find" (openChange)="finding.set($event)">
        <div fsInputGroup>
          <input fsInput aria-label="Find people" />
          <button fsInputClear></button>
        </div>
      </fs-dialog>
    </section>
  </main>`,
})
export class PageComponent {
  readonly sizes = SIZES;
  readonly types = TYPES;
  readonly statuses = STATUS;
  readonly places = PLACES;
  readonly stay = { start: '2027-01-12', end: '2027-01-15' };
  readonly twoErrors = TWO_ERRORS;
  readonly search = ICON_SEARCH;
  readonly schema = SCHEMA;
  readonly save = save;
  readonly late = LATE;
  readonly sendLate = sendLate;
  readonly plain = note;

  readonly title = signal('Quarterly plan');
  readonly place = signal('oslo');
  readonly shown = signal(false);
  readonly status = signal<string | null>(null);
  readonly taken = signal<FormErrors>({});
  readonly busy = signal(false);
  readonly finding = signal(false);

  note(name: string, value: string | boolean | null): void {
    change(name, String(value));
  }
}

const appRef = await createApplication({ providers: [provideZonelessChangeDetection()] });
appRef.bootstrap(PageComponent, document.getElementById('root') as HTMLElement);
mountPage({ unmount: () => appRef.destroy() });
