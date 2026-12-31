<!-- Paste lines from a mail or a sheet, and see what becomes of each before it is added. -->
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  Badge,
  Button,
  Column,
  Columns,
  Field,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Text,
  Textarea,
} from '@flowact/ui-vue';

const FIRST =
  'Lena Voss, lena@example.com\nTomas Berg; tomas@example\nMei Tanaka\tmei@example.com\nMei Tanaka, mei@example.com';
/** One line is a name and an address, with a comma, a semicolon, or a tab between. */
function read(text: string) {
  const seen = new Set<string>();
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', mail = ''] = line.split(/[,;\t]/).map((part) => part.trim());
      const wrong = !/^\S+@\S+\.\S+$/.test(mail)
        ? 'No address'
        : seen.has(mail)
          ? 'Twice'
          : undefined;
      seen.add(mail);
      return { name, mail, wrong };
    });
}

const text = shallowRef(FIRST);
const added = ref(0);
const rows = computed(() => read(text.value));
const good = computed(() => rows.value.filter(({ wrong }) => !wrong).length);
</script>

<template>
  <Columns :columns="{ base: 1, md: 2 }" :gap="5">
    <Column>
      <Field label="Paste people here" description="A name and an address on each line">
        <Textarea
          :rows="8"
          :model-value="text"
          @update:model-value="
            (next) => {
              text = next;
              added = 0;
            }
          "
        />
      </Field>
    </Column>
    <Column>
      <Stack :gap="3">
        <Text role="status" weight="medium">
          {{ added ? `${added} added` : `${good} of ${rows.length} can be added` }}
        </Text>
        <ItemList divided aria-label="What was read">
          <li v-for="({ name, mail, wrong }, i) in rows" :key="i">
            <Item size="sm">
              <ItemContent>
                <ItemTitle>{{ name }}</ItemTitle>
                <ItemDescription>
                  {{ mail || 'Nothing after the name' }}
                </ItemDescription>
              </ItemContent>
              <ItemActions v-if="wrong">
                <Badge size="sm" tone="warning">{{ wrong }}</Badge>
              </ItemActions>
            </Item>
          </li>
        </ItemList>
        <Stack direction="row" justify="end">
          <Button
            variant="primary"
            :disabled="!good"
            @press="
              () => {
                const goodBefore = good;
                text = '';
                added = goodBefore;
              }
            "
          >
            Add {{ good }}
          </Button>
        </Stack>
      </Stack>
    </Column>
  </Columns>
</template>
