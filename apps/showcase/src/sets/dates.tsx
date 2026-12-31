import { Calendar, DatePicker, DateTimePicker, Field, FieldGroup, MonthPicker, TimePicker } from '@flowact/ui-react';
import { Cell } from './cell.tsx';

export default function Dates() {
  return (
    <>
      <Cell title="One day"><div className="set-middle"><Calendar aria-label="Handover" defaultValue="2027-01-22" /></div></Cell>
      <Cell title="A stretch of days"><div className="set-middle"><Calendar aria-label="Site visit" range defaultValue={{ start: '2027-01-12', end: '2027-01-15' }} /></div></Cell>
      <Cell title="In a form">
        <FieldGroup>
          <Field label="Site visit"><DatePicker range defaultValue={{ start: '2027-01-12', end: '2027-01-15' }} /></Field>
          <Field label="Handover"><DateTimePicker defaultValue="2027-01-29T14:00" /></Field>
          <Field label="Start of work"><TimePicker defaultValue="08:30" /></Field>
          <Field label="Billing month"><MonthPicker defaultValue="2027-01" /></Field>
        </FieldGroup>
      </Cell>
    </>
  );
}
