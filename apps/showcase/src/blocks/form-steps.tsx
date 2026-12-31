/** Three short steps and a look at everything before it is sent. */
import { Button, DataList, DataListItem, DataListLabel, DataListValue, DatePicker, Field, FieldGroup, Form, type FormValues, Input, NumberInput, Stack, Stepper, toast } from '@flowact/ui-react';
import { useState } from 'react';

const STEPS = [{ value: 'who', label: 'Who' }, { value: 'when', label: 'When' }, { value: 'check', label: 'Check' }];
const EMPTY = { name: '', mail: '', day: '2027-02-01', people: 4 };

export default function FormSteps() {
  const [step, setStep] = useState(0);
  const [said, setSaid] = useState(EMPTY);
  const next = (values: FormValues) => {
    setSaid({ ...said, ...values } as typeof said);
    if (step < 2) return setStep(step + 1);
    toast.success(`The visit for ${said.name} is booked`);
    setSaid(EMPTY);
    setStep(0);
  };
  return (
    <Stack gap={5} style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <Stepper label="Book a visit" items={STEPS} value={STEPS[step]!.value} clickable={false} />
      <Form key={step} onSubmit={next}>
        <FieldGroup>
          {step === 0 && <><Field label="Name" name="name" required><Input defaultValue={said.name} autoComplete="off" /></Field><Field label="Mail" name="mail" required><Input type="email" defaultValue={said.mail} autoComplete="off" /></Field></>}
          {step === 1 && <><Field label="Day" name="day" required><DatePicker defaultValue={said.day} min="2027-01-20" /></Field><Field label="People" name="people" required><NumberInput min={1} max={20} defaultValue={Number(said.people)} /></Field></>}
          {step === 2 && <DataList divided>{[['Name', said.name], ['Mail', said.mail], ['Day', said.day], ['People', String(said.people)]].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}</DataList>}
          <Stack direction="row" justify="between"><Button variant="ghost" disabled={!step} onPress={() => setStep(step - 1)}>Back</Button><Button type="submit" variant="primary">{step === 2 ? 'Book' : 'Next'}</Button></Stack>
        </FieldGroup>
      </Form>
    </Stack>
  );
}
