<!-- Several addresses at once, one role for all, and a list of who has not answered yet. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Form,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Select,
  Stack,
  TagsInput,
  Text,
  toast,
} from '@flowact/ui-vue';

const ROLES = [
  { value: 'Lead', label: 'Lead', description: 'Changes everything but the bill' },
  { value: 'Member', label: 'Member', description: 'Changes tasks' },
  { value: 'Guest', label: 'Guest', description: 'Only reads' },
];
const isMail = (text: string) =>
  /^\S+@\S+\.\S+$/.test(text) || 'This is not an email address';
const PLACES = 5;

const mails = shallowRef<readonly string[]>(['ruth@example.com']);
const role = ref('Member');
const open = shallowRef<readonly { mail: string; role: string }[]>([
  { mail: 'ines@example.com', role: 'Member' },
]);
const left = computed(() => PLACES - open.value.length);
const send = () => {
  const mailsBefore = mails.value;
  open.value = [
    ...open.value,
    ...mailsBefore.map((mail) => ({ mail, role: role.value })),
  ];
  mails.value = [];
  toast.success(
    mailsBefore.length === 1
      ? `${mailsBefore[0]} is invited`
      : `${mailsBefore.length} people are invited`
  );
};
</script>

<template>
  <Card style="max-inline-size: 560px; margin-inline: auto">
    <CardHeader><CardTitle as="h3">Invite people</CardTitle></CardHeader>
    <CardContent>
      <Stack :gap="5">
        <Form @submit="send">
          <Stack :gap="4">
            <Field
              label="Email addresses"
              description="Press Enter or a comma after each one."
            >
              <TagsInput
                :separators="[',', ' ']"
                :validate="
                  (mail) =>
                    open.some((one) => one.mail === mail)
                      ? 'Already invited'
                      : isMail(mail)
                "
                :max="left"
                v-model="mails"
              />
            </Field>
            <Field label="Role">
              <Select
                :items="ROLES"
                :model-value="role"
                @update:model-value="
                  (next: string | null) => {
                    if (next) role = next;
                  }
                "
              />
            </Field>
            <Stack direction="row" :gap="3" align="center" justify="between" wrap>
              <Text tone="muted" size="sm" role="status">
                {{ left - mails.length }} of {{ PLACES }} places are free
              </Text>
              <Button type="submit" variant="primary" :disabled="!mails.length">
                Invite {{ mails.length || '' }}
              </Button>
            </Stack>
          </Stack>
        </Form>
        <ItemList divided aria-label="Not answered yet">
          <li v-for="one in open" :key="one.mail">
            <Item size="sm" style="flex-wrap: wrap">
              <ItemContent style="flex: 1 1 170px">
                <ItemTitle>{{ one.mail }}</ItemTitle>
                <ItemDescription>{{ one.role }}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge size="sm" tone="warning">Waiting</Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  @press="open = open.filter(({ mail }) => mail !== one.mail)"
                  :aria-label="`Take back the invitation of ${one.mail}`"
                >
                  Take back
                </Button>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
      </Stack>
    </CardContent>
  </Card>
</template>
