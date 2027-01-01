/** UI kit fields, React. */
import { Button, Checkbox, CheckboxGroup, Combobox, DatePicker, Dialog, Empty, EmptyTitle, Field, FieldGroup, FieldSet, Form, Input, InputClear, InputGroup, InputGroupAddon, Kbd, Label, MonthPicker, NativeSelect, PasswordInput, RadioGroup, Select, Switch, Textarea } from '@flowact/ui-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, mountPage } from './ui-basics-setup.ts';
import { ICON_SEARCH, LATE, note, PLACES, save, SCHEMA, sendLate, SIZES, STATUS, TWO_ERRORS, TYPES } from './ui-fields-setup.ts';

function Page() {
  const [title, setTitle] = useState('Quarterly plan');
  const [place, setPlace] = useState('oslo');
  const [shown, setShown] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [taken, setTaken] = useState({});
  const [busy, setBusy] = useState(false);
  const [finding, setFinding] = useState(false);
  return (
    <main className="ui-fields">
      <section id="sizes">
        {SIZES.map((size) => (
          <div className="ui-row" key={size}>
            <Input size={size} aria-label={`Input ${size}`} placeholder={size} />
            <NativeSelect size={size} items={STATUS} aria-label={`Native ${size}`} />
            <Button size={size}>Go</Button>
          </div>
        ))}
        <Input aria-label="Read only" readOnly defaultValue="Read only" />
        <Input aria-label="Disabled" disabled defaultValue="Disabled" />
        <Input aria-label="Invalid" invalid defaultValue="Invalid" />
        <div>
          <Label htmlFor="alone" required>
            Label alone
          </Label>
          <Input id="alone" required value={title} onChange={(value) => (change('title', value), setTitle(value))} />
        </div>
      </section>

      <section id="types">
        {TYPES.map((type) => (
          <Field key={type} label={`Type ${type}`} name={type} orientation="horizontal">
            <Input type={type} />
          </Field>
        ))}
      </section>

      <section id="groups">
        <InputGroup>
          <InputGroupAddon>$</InputGroupAddon>
          <Input aria-label="Price in dollars" defaultValue="12" />
          <InputGroupAddon>.00</InputGroupAddon>
        </InputGroup>
        <InputGroup size="lg">
          <InputGroupAddon variant="solid">https://</InputGroupAddon>
          <Input aria-label="Site" placeholder={shown ? 'example or sample' : 'example'} />
          <InputGroupAddon variant="solid">.com</InputGroupAddon>
        </InputGroup>
        <InputGroup size="sm">
          <InputGroupAddon>
            <svg className="fs-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICON_SEARCH} />
            </svg>
          </InputGroupAddon>
          <Input type="search" aria-label="Search people" defaultValue="Hollis" onChange={(value) => change('search', value)} />
          <InputClear />
          <Kbd>K</Kbd>
        </InputGroup>
        <InputGroup>
          <Input aria-label="Invite" placeholder="name@example.com" />
          <Button variant="secondary">Send</Button>
        </InputGroup>
        <InputGroup>
          <InputGroupAddon block>Comment</InputGroupAddon>
          <Textarea aria-label="Comment" autoResize minRows={2} maxRows={5} placeholder={shown ? 'Say more' : 'Say something'} />
          <InputGroupAddon block>
            <Button variant="ghost">Attach</Button>
            <Button variant="primary">Post</Button>
          </InputGroupAddon>
        </InputGroup>
      </section>

      <section id="fields">
        <Field label="Bio" description="Shown on your page." name="bio" count>
          <Textarea autoResize minRows={2} maxRows={4} maxLength={80} defaultValue="I write about type." />
        </Field>
        <Field label="Notes" name="notes">
          <Textarea rows={2} resize="none" />
        </Field>
        <Field label="New password" error={TWO_ERRORS} name="next">
          <PasswordInput autoComplete="new-password" visible={shown} onVisibleChange={(next) => (change('visible', String(next)), setShown(next))} />
        </Field>
        <Field label="Place" required name="place">
          <NativeSelect items={PLACES} value={place} onChange={(value) => (change('place', value), setPlace(value))} />
        </Field>
        <Field label="Office" description="Where you sit." name="office" orientation="responsive">
          <NativeSelect items={PLACES} placeholder="Choose a place" />
        </Field>
        <Field label="Status" error="Choose a status." required name="status">
          <Select items={STATUS} value={status} onChange={(value) => (change('status', value), setStatus(value))} aria={{}} />
        </Field>
        <Field label="Off field" description="Its control is off too." disabled>
          <Input defaultValue="Off" />
        </Field>
        <Field label="Terms" description="Ask us first.">
          <Checkbox label="I accept" description="All of them" />
        </Field>
        <Field label="Alerts" description="By email.">
          <Switch />
        </Field>
        <Field label="Sync" description="Runs at night.">
          <Switch label="Every day" description="At two" />
        </Field>
        <Field label="Progress">
          <RadioGroup items={STATUS} />
        </Field>
        <Field label="Include" description="At least one.">
          <CheckboxGroup items={STATUS} />
        </Field>
        <FieldSet legend="Billing address" description="Same as shipping." disabled>
          <FieldGroup>
            <Field label="Street" orientation="responsive">
              <Input />
            </Field>
          </FieldGroup>
        </FieldSet>
      </section>

      <section id="sign-up">
        <Form schema={SCHEMA} errors={taken} validateOn="blur" onSubmit={save} onBusyChange={setBusy} aria-label="Sign up">
          <Field label="Email" name="email" required>
            <Input type="email" autoComplete="email" />
          </Field>
          <Field label="Password" name="password">
            <PasswordInput />
          </Field>
          <Field label="City" name="address.city" messages={{ valueMissing: 'Which city?' }}>
            <Input />
          </Field>
          <Button type="submit" variant="primary" loading={busy}>
            Sign up
          </Button>
          <Button type="reset">Reset</Button>
        </Form>
        <Button onPress={() => setTaken({ email: 'Blocked by the server.' })}>Send errors</Button>
      </section>

      <section id="plain">
        <Form onSubmit={note} validateOn="change" aria-label="Plain">
          <Field label="Nickname" name="nick" required>
            <Input minLength={3} />
          </Field>
          <Field label="Where" name="where" required>
            <NativeSelect items={PLACES} placeholder="Choose" />
          </Field>
          <Field label="State" name="state">
            <Select items={STATUS} value={status} onChange={setStatus} aria={{}} />
          </Field>
          <Input name="code" aria-label="Code" required />
          <Button type="submit" variant="primary">
            Save
          </Button>
          <Button type="reset">Start over</Button>
        </Form>
      </section>

      <section id="late">
        <Form schema={LATE} validateOn="blur" onSubmit={sendLate} aria-label="Late">
          <div hidden>
            <Field label="Team secret" name="secret">
              <Input />
            </Field>
          </div>
          <Field label="Team name" name="name">
            <Input />
          </Field>
          <Button type="submit" variant="primary">
            Send late
          </Button>
          <Button type="submit" aria-disabled="true">
            Not allowed
          </Button>
        </Form>
      </section>

      <section id="narrow">
        <Field label="Country">
          <Combobox items={PLACES} aria={{}} />
        </Field>
        <Field label="Month">
          <MonthPicker />
        </Field>
        <Field label="Stay">
          <DatePicker range defaultValue={{ start: '2027-01-12', end: '2027-01-15' }} />
        </Field>
        <Empty>
          <EmptyTitle>Nothing here yet</EmptyTitle>
        </Empty>
      </section>

      <section id="window">
        <Button onPress={() => setFinding(true)}>Open window</Button>
        <Dialog open={finding} onOpenChange={setFinding} title="Find">
          <InputGroup>
            <Input aria-label="Find people" />
            <InputClear />
          </InputGroup>
        </Dialog>
      </section>
    </main>
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
mountPage({ unmount: () => root.unmount() });
