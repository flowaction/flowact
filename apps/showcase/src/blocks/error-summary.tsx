/** What is wrong with a long form, on top, with a link to each field. */
import { Alert, AlertDescription, AlertTitle, Button, Field, Input, Link, Stack, toast } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';

const FIELDS = [{ id: 'name', label: 'Name of the project', wrong: (is: string) => !is.trim() && 'Give the project a name' }, { id: 'email', label: 'Email of the customer', wrong: (is: string) => !/^\S+@\S+\.\S+$/.test(is) && 'Write an address like name@example.com' }, { id: 'budget', label: 'Budget in euros', wrong: (is: string) => !(Number(is) > 0) && 'Write a number above 0' }, { id: 'place', label: 'Place', wrong: () => false as const }];

export default function ErrorSummary() {
  const [values, setValues] = useState<Readonly<Record<string, string>>>({ name: '', email: 'clara@', budget: 'about 5000', place: 'Lisbon' });
  const [tried, setTried] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const wrong = FIELDS.flatMap((field) => {
    const text = field.wrong(values[field.id]!);
    return text ? [{ id: field.id, text }] : [];
  });
  useEffect(() => { if (tried) top.current?.focus(); }, [tried]);
  const goTo = (id: string) => document.getElementById(`project-${id}`)?.focus();
  const send = () => {
    if (!wrong.length) return void toast.success('The project is made');
    if (tried) top.current?.focus();
    setTried(true);
  };
  return (
    <form noValidate style={{ maxInlineSize: 520, marginInline: 'auto' }} onSubmit={(event) => (event.preventDefault(), send())}>
      <Stack gap={4}>
        {tried && wrong.length > 0 && <div ref={top} tabIndex={-1}><Alert tone="danger"><AlertTitle>{wrong.length} {wrong.length === 1 ? 'field needs' : 'fields need'} another look</AlertTitle><AlertDescription><ul style={{ margin: 0, paddingInlineStart: 18 }}>{wrong.map(({ id, text }) => <li key={id}><Link href={`#project-${id}`} onClick={(event) => (event.preventDefault(), goTo(id))}>{text}</Link></li>)}</ul></AlertDescription></Alert></div>}
        {FIELDS.map(({ id, label }) => <Field key={id} label={label} error={tried ? wrong.find((one) => one.id === id)?.text : undefined}><Input id={`project-${id}`} value={values[id]!} onChange={(next) => setValues({ ...values, [id]: next })} /></Field>)}
        <Stack direction="row" justify="end"><Button type="submit" variant="primary">Make the project</Button></Stack>
      </Stack>
    </form>
  );
}
