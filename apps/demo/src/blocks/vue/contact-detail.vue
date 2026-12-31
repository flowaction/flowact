<!-- One customer: how to reach them, what they are worth, and the next thing to do. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Avatar,
  Badge,
  Card,
  CardContent,
  Column,
  Columns,
  CopyButton,
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
  DatePicker,
  Field,
  Heading,
  Item,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Link,
  Stack,
  Tabs,
  Text,
} from '@flowact/ui-vue';

const TABS = [
  { value: 'jobs', label: 'Jobs', count: 2 },
  { value: 'talks', label: 'Talks', count: 3 },
];
const ROWS = {
  jobs: [
    ['Greenhouse retrofit', 'Runs until February 5'],
    ['New front door', 'Done in October'],
  ],
  talks: [
    ['Call about the door', 'Today, 09:20'],
    ['Offer sent', 'January 11'],
    ['First visit', 'December 2'],
  ],
} as const;
const text = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

const tab = ref<keyof typeof ROWS>('jobs');
const next = ref<string | null>('2027-01-22');
</script>

<template>
  <Columns :columns="{ base: 1, md: 5 }" :gap="4">
    <Column :span="{ base: 1, md: 2 }">
      <Card>
        <CardContent>
          <Stack :gap="4">
            <Stack direction="row" :gap="3" align="center">
              <Avatar name="Clara Mendes" size="lg" decorative />
              <Stack :gap="0">
                <Heading as="h3" :size="4">Clara Mendes</Heading>
                <Text size="sm" tone="muted">Customer since 2024</Text>
              </Stack>
            </Stack>
            <DataList size="sm">
              <DataListItem>
                <DataListLabel>Mail</DataListLabel>
                <DataListValue>
                  <Stack direction="row" :gap="1" align="center">
                    <Link href="mailto:clara@example.com">clara@example.com</Link>
                    <CopyButton value="clara@example.com" size="xs" variant="ghost" />
                  </Stack>
                </DataListValue>
              </DataListItem>
              <DataListItem>
                <DataListLabel>Phone</DataListLabel>
                <DataListValue><Link href="tel:5550142">555 0142</Link></DataListValue>
              </DataListItem>
              <DataListItem>
                <DataListLabel>Bought</DataListLabel>
                <DataListValue>€18,400</DataListValue>
              </DataListItem>
            </DataList>
            <Field label="Call again on">
              <DatePicker clearable min="2027-01-19" v-model="next" />
            </Field>
          </Stack>
        </CardContent>
      </Card>
    </Column>
    <Column :span="{ base: 1, md: 3 }">
      <Stack :gap="3">
        <Stack direction="row" :gap="2" align="center" justify="between" wrap>
          <Tabs
            label="About Clara"
            :items="TABS"
            :model-value="tab"
            @update:model-value="
              (to) => {
                tab = to as keyof typeof ROWS;
              }
            "
          />
          <Badge role="status" :tone="next ? 'info' : 'warning'">
            {{
              next ? `Next call: ${text.format(Date.parse(next))}` : 'No call planned'
            }}
          </Badge>
        </Stack>
        <ItemList divided>
          <li v-for="[what, when] in ROWS[tab]" :key="what">
            <Item size="sm">
              <ItemContent>
                <ItemTitle>{{ what }}</ItemTitle>
                <ItemDescription>{{ when }}</ItemDescription>
              </ItemContent>
            </Item>
          </li>
        </ItemList>
      </Stack>
    </Column>
  </Columns>
</template>
