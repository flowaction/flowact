<!-- What a press on a meeting shows: when, where, who comes, and your answer. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Avatar,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  Field,
  NativeSelect,
  Stack,
  Text,
  ToggleGroup,
} from '@flowact/ui-vue';

const GUESTS = [
  { name: 'Hana Seo', says: 'yes' },
  { name: 'Kenji Arai', says: 'yes' },
  { name: 'Clara Mendes', says: 'maybe' },
];
const SAYS = [
  { value: 'yes', label: 'Yes' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
];
const TONE = { yes: 'success', maybe: 'warning', no: 'danger' } as const;

const mine = ref<string>();
const soon = ref('10');
const guests = computed(() => [
  ...GUESTS,
  ...(mine.value ? [{ name: 'You', says: mine.value }] : []),
]);
</script>

<template>
  <Card style="max-inline-size: 440px; margin-inline: auto">
    <CardHeader>
      <CardTitle as="h3">Look at the west bay</CardTitle>
      <CardDescription>Tuesday, January 19, 10:00 to 11:00</CardDescription>
    </CardHeader>
    <CardContent>
      <Stack :gap="4">
        <DataList size="sm">
          <DataListItem>
            <DataListLabel>Where</DataListLabel>
            <DataListValue>Greenhouse, west door</DataListValue>
          </DataListItem>
          <DataListItem>
            <DataListLabel>From</DataListLabel>
            <DataListValue>Hana Seo</DataListValue>
          </DataListItem>
        </DataList>
        <Stack :gap="2">
          <Text size="sm" tone="muted" role="status">
            {{ guests.filter(({ says }) => says === 'yes').length }} of
            {{ GUESTS.length + 1 }} come
          </Text>
          <Stack
            v-for="{ name, says } in guests"
            :key="name"
            direction="row"
            :gap="2"
            align="center"
          >
            <Avatar :name="name" size="xs" decorative />
            <Text style="flex: 1">{{ name }}</Text>
            <Badge size="sm" :tone="TONE[says as 'yes']">
              {{ SAYS.find(({ value }) => value === says)!.label }}
            </Badge>
          </Stack>
        </Stack>
        <Field label="Tell me before">
          <NativeSelect
            :items="[
              { value: '0', label: 'Not at all' },
              { value: '10', label: '10 minutes' },
              { value: '60', label: 'An hour' },
            ]"
            v-model="soon"
          />
        </Field>
      </Stack>
    </CardContent>
    <CardFooter style="gap: 12px; align-items: center">
      <Text weight="medium">Do you come?</Text>
      <ToggleGroup
        label="Do you come?"
        size="sm"
        :items="SAYS"
        :model-value="mine ? [mine] : []"
        @update:model-value="
          ([next]) => {
            mine = next;
          }
        "
        variant="segmented"
      />
    </CardFooter>
  </Card>
</template>
