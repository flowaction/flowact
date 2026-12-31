<!-- Each answer decides what is asked next. What does not apply is not there. -->
<script lang="ts">
  import {
    Alert,
    AlertDescription,
    AlertTitle,
    Button,
    DatePicker,
    Empty,
    EmptyActions,
    EmptyTitle,
    Field,
    Form,
    Input,
    RadioGroup,
    Select,
    Stack,
    Switch,
    Textarea,
  } from '@flowact/ui-svelte';

  const KINDS = [
    { value: 'repair', label: 'Something is broken' },
    { value: 'visit', label: 'I want a visit' },
    { value: 'bill', label: 'A question about a bill' },
  ];
  const PARTS = ['Window', 'Door', 'Heating', 'Light'].map((value) => ({
    value,
    label: value,
  }));

  let kind = $state('repair');
  let part = $state<string | null>(null);
  let danger = $state(false);
  let day = $state<string | null>(null);
  let sent = $state(false);
</script>

{#if sent}
  <Empty style="margin-inline: auto">
    <EmptyTitle>
      {danger && kind === 'repair' ? 'We call you in ten minutes' : 'We answer today'}
    </EmptyTitle>
    <EmptyActions>
      <Button
        onPress={() => {
          sent = false;
        }}
      >
        Ask something else
      </Button>
    </EmptyActions>
  </Empty>
{:else}
  <Form
    style="max-inline-size: 520px; margin-inline: auto"
    onSubmit={() => {
      sent = true;
    }}
  >
    <Stack gap={4}>
      <RadioGroup
        label="What is it about?"
        items={KINDS}
        value={kind}
        onChange={(next: string) => {
          kind = next;
        }}
      />
      {#if kind === 'repair'}
        <Field label="What is broken?" required>
          <Select
            items={PARTS}
            placeholder="Choose one"
            value={part}
            onChange={(next) => {
              part = next;
            }}
          />
        </Field>
        <Switch
          label="Somebody could get hurt"
          checked={danger}
          onChange={(next: boolean) => {
            danger = next;
          }}
        />
        {#if danger}
          <Alert tone="warning">
            <AlertTitle>Keep people away from it</AlertTitle>
            <AlertDescription>Leave a number, and we call you first.</AlertDescription>
          </Alert>
        {/if}
      {/if}
      {#if kind === 'repair' && danger}
        <Field label="Your number" name="phone" required>
          <Input type="tel" autocomplete="tel" />
        </Field>
      {/if}
      {#if kind === 'visit'}
        <Field label="Which day suits you?" required>
          <DatePicker
            min="2027-01-19"
            value={day}
            onChange={(next) => {
              day = next;
            }}
          />
        </Field>
      {/if}
      {#if kind === 'bill'}
        <Field
          label="Number of the bill"
          name="bill"
          required
          description="At the top right, like 2027-014"
        >
          <Input />
        </Field>
      {/if}
      <Field label="Anything else?" name="more"><Textarea rows={2} /></Field>
      <Stack direction="row" justify="end">
        <Button type="submit" variant="primary">Send</Button>
      </Stack>
    </Stack>
  </Form>
{/if}
