import { CheckboxGroup, ColorPicker, Combobox, Field, FieldGroup, FileUpload, Input, MaskedInput, Mention, NumberInput, PasswordInput, RadioGroup, Select, Slider, Switch, TagsInput, TreeSelect } from '@flowact/ui-react';
import { Cell } from './cell.tsx';

const TEAMS = [{ value: 'design', label: 'Design' }, { value: 'field', label: 'Field crew' }, { value: 'office', label: 'Office' }];
const PLACES = [{ value: 'lisbon', label: 'Lisbon' }, { value: 'oslo', label: 'Oslo' }, { value: 'quito', label: 'Quito' }];
const RIGHTS = [{ value: 'read', label: 'Read the plan' }, { value: 'edit', label: 'Change tasks' }, { value: 'invite', label: 'Invite people' }];
const PACE = [{ value: 'full', label: 'Full time', description: 'Five days a week' }, { value: 'part', label: 'Part time', description: 'Three days a week' }];
const PEOPLE = [{ value: 'ana', label: 'Ana Silva' }, { value: 'kenji', label: 'Kenji Arai' }, { value: 'mia', label: 'Mia Roth' }];
const SITES = [{ value: 'north', label: 'North', children: [{ value: 'harbor', label: 'Harbor office' }, { value: 'mill', label: 'Old mill' }] }, { value: 'south', label: 'South', children: [{ value: 'school', label: 'School' }] }];
const EURO: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 };

export default function Fields() {
  return (
    <>
      <Cell title="Who joins">
        <FieldGroup>
          <Field label="Name" required><Input defaultValue="Kenji Arai" autoComplete="off" /></Field>
          <Field label="Team"><Select items={TEAMS} defaultValue="field" aria={{}} /></Field>
          <Field label="Place" description="Type to search."><Combobox items={PLACES} defaultValue="lisbon" aria={{}} /></Field>
          <Field label="Phone"><MaskedInput mask="000 000 000" defaultValue="912 555 014" autoComplete="off" /></Field>
          <Field label="First password" error="Use 12 characters or more."><PasswordInput defaultValue="garden" autoComplete="off" /></Field>
        </FieldGroup>
      </Cell>
      <Cell title="What they may do">
        <CheckboxGroup label="Rights" items={RIGHTS} defaultValue={['read', 'edit']} selectAll />
        <RadioGroup label="Hours" variant="card" items={PACE} defaultValue="full" />
        <Switch label="Send a note each Monday" defaultChecked />
      </Cell>
      <Cell title="Details">
        <FieldGroup>
          <Field label="Pay for a day"><NumberInput defaultValue={240} min={0} step={10} format={EURO} /></Field>
          <Field label="Share of the week"><Slider defaultValue={80} step={10} valueLabel="text" format={(value) => `${value}%`} /></Field>
          <Field label="Site"><TreeSelect items={SITES} defaultValue={['mill']} leavesOnly /></Field>
          <Field label="Skills"><TagsInput defaultValue={['glass', 'heating']} /></Field>
          <Field label="Color in the plan"><ColorPicker defaultValue="#1740c8" /></Field>
        </FieldGroup>
      </Cell>
      <Cell title="Note for the crew" span={6}><Field label="Note" description="Type @ to name a person."><Mention items={PEOPLE} rows={4} defaultValue="@Kenji Arai brings the long ladder on Monday." /></Field></Cell>
      <Cell title="Papers" span={6}><FileUpload aria-label="Papers" multiple description="PDF or a picture, up to 5 MB" maxSize={5_000_000} /></Cell>
    </>
  );
}
