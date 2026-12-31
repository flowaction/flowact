<!-- Who can open this, what each of them may do, and a link for the rest. -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import {
  Avatar,
  Button,
  CopyButton,
  Dialog,
  Field,
  Form,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemMedia,
  ItemTitle,
  Select,
  Separator,
  Stack,
  Text,
} from '@flowact/ui-vue';

const RIGHTS = [
  { value: 'write', label: 'Can change it' },
  { value: 'read', label: 'Can read it' },
  { value: 'none', label: 'Take out' },
];
const LINK = [
  { value: 'closed', label: 'Only people in the list' },
  { value: 'team', label: 'Everyone in the team' },
  { value: 'all', label: 'Anyone with the link' },
];

const people = shallowRef([
  { name: 'Ola Berg', mail: 'ola@example.com', right: 'write' },
  { name: 'Kenji Arai', mail: 'kenji@example.com', right: 'read' },
]);
const link = ref('closed');
const mail = ref('');
const add = () => {
  people.value = [
    ...people.value,
    { name: mail.value.split('@')[0]!, mail: mail.value, right: 'read' },
  ];
  mail.value = '';
};
</script>

<template>
  <Item variant="outline" style="max-inline-size: 560px; margin-inline: auto">
    <ItemContent>
      <ItemTitle>Offer Porto.pdf</ItemTitle>
      <ItemDescription>
        {{ people.length + 1 }} people,
        {{ LINK.find(({ value }) => value === link)!.label.toLowerCase() }}
      </ItemDescription>
    </ItemContent>
    <ItemActions>
      <Dialog title="Share Offer Porto.pdf">
        <template #trigger="props">
          <Button variant="primary" v-bind="props">Share</Button>
        </template>
        <template #default>
          <Stack :gap="4">
            <Form @submit="add">
              <Stack direction="row" :gap="2" align="end">
                <Field label="Add someone" style="flex: 1">
                  <Input
                    type="email"
                    placeholder="name@example.com"
                    required
                    v-model="mail"
                  />
                </Field>
                <Button
                  type="submit"
                  :disabled="
                    !mail.includes('@') || people.some((one) => one.mail === mail)
                  "
                >
                  Add
                </Button>
              </Stack>
            </Form>
            <ItemList>
              <li>
                <Item size="xs">
                  <ItemMedia><Avatar name="Hana Seo" size="sm" decorative /></ItemMedia>
                  <ItemContent><ItemTitle>Hana Seo, you</ItemTitle></ItemContent>
                  <ItemActions><Text tone="muted" size="sm">Owner</Text></ItemActions>
                </Item>
              </li>
              <li v-for="one in people" :key="one.mail">
                <Item size="xs">
                  <ItemMedia>
                    <Avatar :name="one.name" size="sm" decorative />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{{ one.name }}</ItemTitle>
                  </ItemContent>
                  <ItemActions>
                    <Select
                      :aria-label="`What ${one.name} may do`"
                      size="sm"
                      :items="RIGHTS"
                      :model-value="one.right"
                      @update:model-value="
                        (right: string | null) => {
                          if (right)
                            people =
                              right === 'none'
                                ? people.filter((is) => is !== one)
                                : people.map((is) =>
                                    is === one ? { ...is, right } : is
                                  );
                        }
                      "
                    />
                  </ItemActions>
                </Item>
              </li>
            </ItemList>
            <Separator />
            <Field label="Who else can open it">
              <Select
                :items="LINK"
                :model-value="link"
                @update:model-value="
                  (next: string | null) => {
                    if (next) link = next;
                  }
                "
              />
            </Field>
            <Stack direction="row" :gap="2" align="center">
              <Input
                aria-label="Link"
                read-only
                model-value="https://example.com/s/offer-porto"
                style="flex: 1"
              />
              <CopyButton
                value="https://example.com/s/offer-porto"
                variant="outline"
                show-label
              />
            </Stack>
          </Stack>
        </template>
      </Dialog>
    </ItemActions>
  </Item>
</template>
