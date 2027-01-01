/** A long form that stays easy: its parts on the side, what is still missing, and errors in their place. */
import { Button, Checkbox, CheckboxGroup, DatePicker, Field, FieldSet, FileUpload, Form, Heading, Input, NativeSelect, Progress, Separator, Text, Textarea, toast } from '@flowact/ui-react';
import { useState } from 'react';

const PARTS = [['you', 'About you'], ['work', 'Your work'], ['papers', 'Papers']] as const;
const CITIES = [{ value: 'lisbon', label: 'Lisbon' }, { value: 'porto', label: 'Porto' }, { value: 'far', label: 'Somewhere else' }];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((day) => ({ value: day, label: day }));

export function Apply() {
  const [name, setName] = useState('Ruth Okafor');
  const [mail, setMail] = useState('');
  const [why, setWhy] = useState('');
  const [start, setStart] = useState<string | null>('2027-03-01');
  const [days, setDays] = useState<readonly string[]>(['Monday', 'Tuesday', 'Wednesday']);
  const [files, setFiles] = useState<readonly File[]>([]);
  const done = [name.trim(), mail.trim(), why.trim(), start, days.length, files.length].filter(Boolean).length;
  const send = async (_: unknown, { data }: { data: FormData }) => {
    await new Promise((ready) => setTimeout(ready, 500));
    if (!String(data.get('mail')).includes('@')) return { mail: 'An address has an @ in it.' };
    toast.success('Sent. This is an example, so nobody got it.');
  };
  return (
    <div className="room apply">
      <aside><Heading as="h1" size={2}>Site lead, Lisbon</Heading><Text tone="muted">Full time, from March</Text><Progress label="Filled in" value={Math.round((done / 6) * 100)} showValue />
        <nav aria-label="Parts of the form">{PARTS.map(([id, label]) => <a key={id} href={`#apply-${id}`}>{label}</a>)}</nav></aside>
      <Form onSubmit={send}>
        <FieldSet legend="About you" id="apply-you">
          <div className="pair"><Field label="Name" name="name" required><Input value={name} onChange={setName} autoComplete="off" /></Field><Field label="Mail" name="mail" required><Input value={mail} onChange={setMail} autoComplete="off" placeholder="ruth@example.com" /></Field></div>
          <Field label="Where you live" name="city"><NativeSelect items={CITIES} defaultValue="lisbon" /></Field>
        </FieldSet>
        <Separator />
        <FieldSet legend="Your work" id="apply-work">
          <Field label="Why this site?" name="why" count required><Textarea rows={4} maxLength={400} value={why} onChange={setWhy} /></Field>
          <Field label="First day" name="start"><DatePicker value={start} onChange={setStart} /></Field>
          <CheckboxGroup label="Days you can work" items={DAYS} value={days} onChange={setDays}/>
        </FieldSet>
        <Separator />
        <FieldSet legend="Papers" id="apply-papers"><FileUpload aria-label="Papers" multiple maxSize={5_000_000} description="PDF or a picture, up to 5 MB" value={files} onChange={setFiles} /><Checkbox label="Keep my papers for a year" name="keep" /></FieldSet>
        <Button type="submit" variant="primary">Send it</Button>
      </Form>
    </div>
  );
}
