<!-- An address whose fields follow the country. -->
<script lang="ts">
  import {
    Button,
    Column,
    Columns,
    Field,
    Form,
    Input,
    NativeSelect,
    Select,
    Stack,
    toast,
  } from '@flowact/ui-svelte';

  const COUNTRIES = [
    { value: 'PT', label: 'Portugal' },
    { value: 'US', label: 'United States' },
    { value: 'JP', label: 'Japan' },
  ];
  const STATES = ['California', 'New York', 'Oregon', 'Texas'].map((value) => ({
    value,
    label: value,
  }));
  /** What each country calls the code, and how it looks. */
  const CODES = {
    PT: { label: 'Postal code', form: /^\d{4}-\d{3}$/, like: '1200-012' },
    US: { label: 'ZIP code', form: /^\d{5}(-\d{4})?$/, like: '94110' },
    JP: { label: 'Postal code', form: /^\d{3}-\d{4}$/, like: '150-0001' },
  } as const;

  let country = $state<keyof typeof CODES>('PT');
  let status = $state<string | null>(null);
  let code = $state('');
  let wrong = $state(false);
  const { label, form, like } = $derived(CODES[country]);
  const change = (next: string) => {
    country = next as keyof typeof CODES;
    code = '';
    wrong = false;
  };
</script>

<Form
  style="max-inline-size: 520px; margin-inline: auto"
  onSubmit={({ street, city }) =>
    void (form.test(code)
      ? toast.success(`Saved: ${street}, ${code} ${city}`)
      : (wrong = true))}
>
  <Stack gap={4}>
    <Field label="Country">
      <NativeSelect
        items={COUNTRIES}
        value={country}
        onChange={change}
        autocomplete="country"
      />
    </Field>
    <Field label="Street and number" name="street" required>
      <Input autocomplete="address-line1" />
    </Field>
    <Columns columns={{ base: 1, sm: 2 }} gap={4}>
      <Column>
        <Field
          {label}
          required
          description={`Like ${like}`}
          error={wrong ? `Write it like ${like}` : undefined}
        >
          <Input
            autocomplete="postal-code"
            value={code}
            onChange={(next) => {
              code = next;
              wrong = false;
            }}
          />
        </Field>
      </Column>
      <Column>
        <Field label="City" name="city" required>
          <Input autocomplete="address-level2" />
        </Field>
      </Column>
    </Columns>
    {#if country === 'US'}
      <Field label="State" required>
        <Select
          items={STATES}
          placeholder="Choose one"
          value={status}
          onChange={(next) => {
            status = next;
          }}
        />
      </Field>
    {/if}
    <Stack direction="row" justify="end">
      <Button type="submit" variant="primary">Save the address</Button>
    </Stack>
  </Stack>
</Form>
