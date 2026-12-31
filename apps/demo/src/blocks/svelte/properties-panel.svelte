<!-- The facts of a record at its side. Press one and change it where it stands. -->
<script lang="ts">
  import {
    Card,
    CardContent,
    Column,
    Columns,
    Combobox,
    DatePicker,
    Field,
    Heading,
    NumberInput,
    Select,
    Stack,
    TagsInput,
    Text,
  } from '@flowact/ui-svelte';

  const STATES = ['Planned', 'At work', 'Done'].map((value) => ({
    value,
    label: value,
  }));
  const PEOPLE = ['Hana Seo', 'Ola Berg', 'Kenji Arai', 'Ruth Okafor'].map((value) => ({
    value,
    label: value,
  }));

  let status = $state<string | null>('At work');
  let who = $state<string | null>('Kenji Arai');
  let due = $state<string | null>('2027-01-28');
  let hours = $state<number | null>(48);
  let labels = $state.raw<readonly string[]>(['glass', 'roof']);
</script>

<Columns columns={{ base: 1, md: 5 }} gap={5}>
  <Column span={{ base: 1, md: 3 }}>
    <Stack gap={3}>
      <Heading as="h3" size={3}>Install the glass</Heading>
      <Text>
        Twenty-four panes, from the west side to the east. Each bay is checked before
        the next one starts.
      </Text>
      <Text role="status" tone="muted" size="sm">
        {status}, {who ?? 'nobody'}, {hours ?? 0} hours{due
          ? `, due on ${due}`
          : ', no day yet'}
      </Text>
    </Stack>
  </Column>
  <Column span={{ base: 1, md: 2 }}>
    <Card>
      <CardContent>
        <Stack gap={3}>
          <Field label="State" orientation="horizontal">
            <Select
              size="sm"
              items={STATES}
              value={status}
              onChange={(next) => {
                status = next;
              }}
            />
          </Field>
          <Field label="Person" orientation="horizontal">
            <Combobox
              size="sm"
              items={PEOPLE}
              placeholder="Nobody"
              clearable
              value={who}
              onChange={(next) => {
                who = next;
              }}
            />
          </Field>
          <Field label="Due" orientation="horizontal">
            <DatePicker
              size="sm"
              value={due}
              onChange={(next) => {
                due = next;
              }}
            />
          </Field>
          <Field label="Hours" orientation="horizontal">
            <NumberInput
              size="sm"
              min={0}
              value={hours}
              onChange={(next) => {
                hours = next;
              }}
            />
          </Field>
          <Field label="Labels" orientation="horizontal">
            <TagsInput
              size="sm"
              value={labels}
              onChange={(next) => {
                labels = next;
              }}
            />
          </Field>
        </Stack>
      </CardContent>
    </Card>
  </Column>
</Columns>
