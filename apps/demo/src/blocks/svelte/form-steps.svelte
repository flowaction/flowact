<!-- Three short steps and a look at everything before it is sent. -->
<script lang="ts">
  import {
    Button,
    DataList,
    DataListItem,
    DataListLabel,
    DataListValue,
    DatePicker,
    Field,
    FieldGroup,
    Form,
    type FormValues,
    Input,
    NumberInput,
    Stack,
    Stepper,
    toast,
  } from '@flowact/ui-svelte';

  const STEPS = [
    { value: 'who', label: 'Who' },
    { value: 'when', label: 'When' },
    { value: 'check', label: 'Check' },
  ];
  const EMPTY = { name: '', mail: '', day: '2027-02-01', people: 4 };

  let step = $state(0);
  let said = $state.raw(EMPTY);
  const next = (values: FormValues) => {
    const saidBefore = said;
    said = { ...saidBefore, ...values } as typeof saidBefore;
    if (step < 2) {
      step = step + 1;
      return;
    }
    toast.success(`The visit for ${saidBefore.name} is booked`);
    said = EMPTY;
    step = 0;
  };
</script>

<Stack gap={5} style="max-inline-size: 560px; margin-inline: auto">
  <Stepper
    label="Book a visit"
    items={STEPS}
    value={STEPS[step]!.value}
    clickable={false}
  />
  {#key step}
    <Form onSubmit={next}>
      <FieldGroup>
        {#if step === 0}
          <Field label="Name" name="name" required>
            <Input defaultValue={said.name} autocomplete="off" />
          </Field>
          <Field label="Mail" name="mail" required>
            <Input type="email" defaultValue={said.mail} autocomplete="off" />
          </Field>
        {/if}
        {#if step === 1}
          <Field label="Day" name="day" required>
            <DatePicker defaultValue={said.day} min="2027-01-20" />
          </Field>
          <Field label="People" name="people" required>
            <NumberInput min={1} max={20} defaultValue={Number(said.people)} />
          </Field>
        {/if}
        {#if step === 2}
          <DataList divided>
            {#each [['Name', said.name], ['Mail', said.mail], ['Day', said.day], ['People', String(said.people)]] as [label, value] (label)}
              <DataListItem>
                <DataListLabel>{label}</DataListLabel>
                <DataListValue>{value}</DataListValue>
              </DataListItem>
            {/each}
          </DataList>
        {/if}
        <Stack direction="row" justify="between">
          <Button
            variant="ghost"
            disabled={!step}
            onPress={() => {
              step = step - 1;
            }}
          >
            Back
          </Button>
          <Button type="submit" variant="primary">
            {step === 2 ? 'Book' : 'Next'}
          </Button>
        </Stack>
      </FieldGroup>
    </Form>
  {/key}
</Stack>
