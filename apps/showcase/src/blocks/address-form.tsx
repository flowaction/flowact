/** An address whose fields follow the country. */
import { Button, Column, Columns, Field, Form, Input, NativeSelect, Select, Stack, toast } from '@flowact/ui-react';
import { useState } from 'react';

const COUNTRIES = [{ value: 'PT', label: 'Portugal' }, { value: 'US', label: 'United States' }, { value: 'JP', label: 'Japan' }];
const STATES = ['California', 'New York', 'Oregon', 'Texas'].map((value) => ({ value, label: value }));
/** What each country calls the code, and how it looks. */
const CODES = { PT: { label: 'Postal code', form: /^\d{4}-\d{3}$/, like: '1200-012' }, US: { label: 'ZIP code', form: /^\d{5}(-\d{4})?$/, like: '94110' }, JP: { label: 'Postal code', form: /^\d{3}-\d{4}$/, like: '150-0001' } } as const;

export default function AddressForm() {
  const [country, setCountry] = useState<keyof typeof CODES>('PT');
  const [status, setStatus] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const { label, form, like } = CODES[country];
  const change = (next: string) => (setCountry(next as keyof typeof CODES), setCode(''), setWrong(false));
  return (
    <Form style={{ maxInlineSize: 520, marginInline: 'auto' }} onSubmit={({ street, city }) => void (form.test(code) ? toast.success(`Saved: ${street}, ${code} ${city}`) : setWrong(true))}>
      <Stack gap={4}>
        <Field label="Country"><NativeSelect items={COUNTRIES} value={country} onChange={change} autoComplete="country" /></Field>
        <Field label="Street and number" name="street" required><Input autoComplete="address-line1" /></Field>
        <Columns columns={{ base: 1, sm: 2 }} gap={4}>
          <Column><Field label={label} required description={`Like ${like}`} error={wrong ? `Write it like ${like}` : undefined}><Input autoComplete="postal-code" value={code} onChange={(next) => (setCode(next), setWrong(false))} /></Field></Column>
          <Column><Field label="City" name="city" required><Input autoComplete="address-level2" /></Field></Column>
        </Columns>
        {country === 'US' && <Field label="State" required><Select items={STATES} placeholder="Choose one" value={status} onChange={setStatus} /></Field>}
        <Stack direction="row" justify="end"><Button type="submit" variant="primary">Save the address</Button></Stack>
      </Stack>
    </Form>
  );
}
