<!-- A long form in parts, with what each part is for beside it. -->
<script setup lang="ts">
import {
  Button,
  Column,
  Columns,
  Field,
  FieldGroup,
  Form,
  Heading,
  Input,
  RadioGroup,
  Select,
  Separator,
  Stack,
  Text,
  Textarea,
  toast,
} from '@flowact/ui-vue';

const ZONES = [
  { value: 'lisbon', label: 'Lisbon' },
  { value: 'seoul', label: 'Seoul' },
  { value: 'quito', label: 'Quito' },
];
const WHO = [
  { value: 'team', label: 'The team', description: 'Everyone in the company' },
  { value: 'people', label: 'People I choose', description: 'You invite each of them' },
];
</script>

<template>
  <Form @submit="({ name }) => void toast.success(`${String(name)} saved`)">
    <Stack :gap="6">
      <Columns :columns="{ base: 1, md: 3 }" :gap="4">
        <Column>
          <Heading as="h3" :size="4">Project</Heading>
          <Text tone="muted" size="sm">
            What people see in the list and on every report.
          </Text>
        </Column>
        <Column :span="{ base: 1, md: 2 }">
          <FieldGroup>
            <Field label="Name" name="name" required>
              <Input default-value="Greenhouse retrofit" />
            </Field>
            <Field label="About" name="about" count>
              <Textarea :rows="3" :maxlength="160" />
            </Field>
          </FieldGroup>
        </Column>
      </Columns>
      <Separator />
      <Columns :columns="{ base: 1, md: 3 }" :gap="4">
        <Column>
          <Heading as="h3" :size="4">Place</Heading>
          <Text tone="muted" size="sm">
            The days of the plan follow the clock of this place.
          </Text>
        </Column>
        <Column :span="{ base: 1, md: 2 }">
          <FieldGroup>
            <Field label="City" name="city">
              <Select :items="ZONES" default-value="lisbon" />
            </Field>
            <Field label="Address" name="address">
              <Input placeholder="4 Garden Road" />
            </Field>
          </FieldGroup>
        </Column>
      </Columns>
      <Separator />
      <Columns :columns="{ base: 1, md: 3 }" :gap="4">
        <Column>
          <Heading as="h3" :size="4">Who can see it</Heading>
          <Text tone="muted" size="sm">You can change this later.</Text>
        </Column>
        <Column :span="{ base: 1, md: 2 }">
          <FieldGroup>
            <RadioGroup
              label="Who can see it"
              name="who"
              :items="WHO"
              default-value="team"
              variant="card"
            />
          </FieldGroup>
        </Column>
      </Columns>
      <Stack direction="row" :gap="2" justify="end">
        <Button type="reset" variant="ghost">Reset</Button>
        <Button type="submit" variant="primary">Save</Button>
      </Stack>
    </Stack>
  </Form>
</template>
