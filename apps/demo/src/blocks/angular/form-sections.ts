import { Component } from '@angular/core';
import {
  Button,
  Column,
  Columns,
  Field,
  FieldGroup,
  Form,
  Heading,
  Input,
  RadioGroup,
  Select,
  Separator,
  Stack,
  Text,
  Textarea,
  toast,
  type FormValues,
} from '@flowact/ui-angular';

const ZONES = [
  { value: 'lisbon', label: 'Lisbon' },
  { value: 'seoul', label: 'Seoul' },
  { value: 'quito', label: 'Quito' },
];
const WHO = [
  { value: 'team', label: 'The team', description: 'Everyone in the company' },
  { value: 'people', label: 'People I choose', description: 'You invite each of them' },
];

/** A long form in parts, with what each part is for beside it. */
@Component({
  selector: 'app-form-sections',
  imports: [
    Button,
    Column,
    Columns,
    Field,
    FieldGroup,
    Form,
    Heading,
    Input,
    RadioGroup,
    Select,
    Separator,
    Stack,
    Text,
    Textarea,
  ],
  template: `
    <form fsForm [onSubmit]="submit">
      <div fsStack [gap]="6">
        <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
          <div fsColumn>
            <h3 fsHeading [size]="4">Project</h3>
            <p fsText tone="muted" size="sm">
              What people see in the list and on every report.
            </p>
          </div>
          <div fsColumn [span]="{ base: 1, md: 2 }">
            <div fsFieldGroup>
              <fs-field label="Name" name="name" required>
                <input fsInput defaultValue="Greenhouse retrofit" />
              </fs-field>
              <fs-field label="About" name="about" count>
                <textarea fsTextarea rows="3" maxlength="160"></textarea>
              </fs-field>
            </div>
          </div>
        </div>
        <div fsSeparator></div>
        <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
          <div fsColumn>
            <h3 fsHeading [size]="4">Place</h3>
            <p fsText tone="muted" size="sm">
              The days of the plan follow the clock of this place.
            </p>
          </div>
          <div fsColumn [span]="{ base: 1, md: 2 }">
            <div fsFieldGroup>
              <fs-field label="City" name="city">
                <fs-select [items]="ZONES" defaultValue="lisbon" />
              </fs-field>
              <fs-field label="Address" name="address">
                <input fsInput placeholder="4 Garden Road" />
              </fs-field>
            </div>
          </div>
        </div>
        <div fsSeparator></div>
        <div fsColumns [columns]="{ base: 1, md: 3 }" [gap]="4">
          <div fsColumn>
            <h3 fsHeading [size]="4">Who can see it</h3>
            <p fsText tone="muted" size="sm">You can change this later.</p>
          </div>
          <div fsColumn [span]="{ base: 1, md: 2 }">
            <div fsFieldGroup>
              <fs-radio-group
                label="Who can see it"
                name="who"
                [items]="WHO"
                defaultValue="team"
                variant="card"
              />
            </div>
          </div>
        </div>
        <div fsStack direction="row" [gap]="2" justify="end">
          <button fsButton type="reset" variant="ghost">Reset</button>
          <button fsButton type="submit" variant="primary">Save</button>
        </div>
      </div>
    </form>
  `,
})
export class FormSections {
  protected readonly ZONES = ZONES;
  protected readonly WHO = WHO;
  protected readonly submit = ({ name }: FormValues) => {
    void toast.success(`${String(name)} saved`);
  };
}
