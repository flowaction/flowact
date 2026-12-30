/** The kit inside React Hook Form. The library holds the values, the rules and the errors; `Field` and the controls draw them. */
import { Button, Checkbox, Combobox, DatePicker, Field, FieldGroup, Input, NumberInput, Select, Textarea } from '@flowact/ui-react';
import { createRoot } from 'react-dom/client';
import { Controller, useForm } from 'react-hook-form';
import { mountPage } from './ui-basics-setup.ts';
import { note } from './ui-fields-setup.ts';

interface Task {
  name: string;
  notes: string;
  hours: number | null;
  status: string | null;
  owner: string | null;
  due: string | null;
  agreed: boolean;
}
const EMPTY: Task = { name: '', notes: '', hours: null, status: null, owner: null, due: null, agreed: false };
const STATUS = [
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
];
const PEOPLE = [
  { value: 'ada', label: 'Ada' },
  { value: 'grace', label: 'Grace' },
];

function Page() {
  const { control, handleSubmit, reset, setError, formState } = useForm<Task>({ defaultValues: EMPTY });
  const save = async (task: Task) => {
    if (task.name === 'Taken') return setError('name', { message: 'This name is taken.' }, { shouldFocus: true });
    note({ ...task });
  };
  return (
    <main>
      <form className="ui-fields" noValidate onSubmit={handleSubmit(save)}>
        <FieldGroup>
          <Controller control={control} name="name" rules={{ required: 'Give it a name.' }} render={({ field, fieldState }) => (
            <Field label="Name" error={fieldState.error?.message}><Input {...field} /></Field>
          )} />
          <Controller control={control} name="notes" render={({ field }) => (
            <Field label="Notes"><Textarea {...field} /></Field>
          )} />
          <Controller control={control} name="hours" rules={{ min: { value: 1, message: 'One hour at least.' } }} render={({ field, fieldState }) => (
            <Field label="Hours" error={fieldState.error?.message}><NumberInput {...field} /></Field>
          )} />
          <Controller control={control} name="status" rules={{ required: 'Pick a status.' }} render={({ field, fieldState }) => (
            <Field label="Status" error={fieldState.error?.message}><Select {...field} items={STATUS} /></Field>
          )} />
          <Controller control={control} name="owner" render={({ field }) => (
            <Field label="Owner"><Combobox {...field} items={PEOPLE} /></Field>
          )} />
          <Controller control={control} name="due" rules={{ required: 'Pick a day.' }} render={({ field, fieldState }) => (
            <Field label="Due" error={fieldState.error?.message}><DatePicker {...field} /></Field>
          )} />
          <Controller control={control} name="agreed" rules={{ required: 'Agree first.' }} render={({ field: { value, ...field }, fieldState }) => (
            <Field label="Everyone agreed" error={fieldState.error?.message}><Checkbox {...field} checked={value} /></Field>
          )} />
          <Button type="submit" variant="primary" loading={formState.isSubmitting}>Save</Button>
          <Button onPress={() => reset()}>Reset</Button>
        </FieldGroup>
        <output id="touched">{Object.keys(formState.touchedFields).sort().join(' ')}</output>
      </form>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<Page />);
mountPage({ unmount: () => root.unmount() });
