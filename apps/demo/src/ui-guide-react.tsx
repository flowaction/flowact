/** UI kit guide, React. StrictMode, so a double mount shows. */
import { Button, Checkbox, Field, Form, Input, Select, useForm } from '@flowact/ui-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { mountPage } from './ui-basics-setup.ts';
import { LINES, ORDER, saved, SIZES } from './ui-guide-setup.ts';

function Order() {
  const form = useForm({ rows: { lines: LINES } });
  return (
    <Form form={form} schema={ORDER} aria-label="Order" onSubmit={(values) => (saved(values), form.keep())}>
      <Field label="Customer" name="customer"><Input defaultValue="Ana" /></Field>
      <Checkbox name="rush" label="Rush" />
      {form.rows.lines.map((row, at) => (
        <fieldset key={row.key} aria-label={`Line ${at + 1}`}>
          <Field label="Title" name={`lines.${at}.title`}><Input defaultValue={row.value.title} /></Field>
          <Field label="Size" name={`lines.${at}.size`}><Select items={SIZES} defaultValue={row.value.size} /></Field>
          <Button onPress={() => form.move('lines', at, at - 1)} disabled={at === 0}>Up</Button>
          <Button onPress={() => form.remove('lines', at)}>Remove</Button>
        </fieldset>
      ))}
      <Button onPress={() => form.add('lines', { title: '', size: 's' })}>Add a line</Button>
      <output data-of="dirty">{form.dirty ? 'Not saved' : 'Saved'}</output>
      <output data-of="changed">{form.changed.join(' ')}</output>
      <output data-of="visited">{form.visited.join(' ')}</output>
      <Button type="submit" variant="primary">Save</Button>
      <Button type="reset">Reset</Button>
    </Form>
  );
}

const Page = () => (
  <main className="ui-inputs">
    <section id="form">
      <h2>Form state</h2>
      <Order />
    </section>
  </main>
);

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(<StrictMode><Page /></StrictMode>);
mountPage({ unmount: () => root.unmount() });
