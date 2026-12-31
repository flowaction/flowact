<!-- Two ways to be careful: an undo for what is small, and the name typed again for what is not. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Button,
  Dialog,
  Field,
  Input,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemList,
  ItemTitle,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const NAME = 'Greenhouse retrofit';

const draft = ref(true);
const plan = ref(true);
const typed = ref('');
const removeDraft = () => {
  draft.value = false;
  toast('The draft is deleted', {
    action: {
      label: 'Undo',
      onPress: () => {
        draft.value = true;
      },
    },
  });
};
</script>

<template>
  <Stack :gap="3">
    <ItemList divided>
      <li v-if="draft">
        <Item>
          <ItemContent>
            <ItemTitle>Draft of the second phase</ItemTitle>
            <ItemDescription>Goes at once, and can come back.</ItemDescription>
          </ItemContent>
          <ItemActions><Button @press="removeDraft">Delete</Button></ItemActions>
        </Item>
      </li>
      <li v-if="plan">
        <Item>
          <ItemContent>
            <ItemTitle>{{ NAME }}</ItemTitle>
            <ItemDescription>42 tasks and 5 files. Cannot come back.</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Dialog
              :title="`Delete ${NAME}?`"
              description="Its 42 tasks and 5 files go with it, for everyone."
              size="sm"
              @update:open="typed = ''"
            >
              <template #trigger="props">
                <Button tone="danger" v-bind="props">Delete</Button>
              </template>
              <template #default="{ close }">
                <Stack :gap="4">
                  <Field :label="`Type ${NAME} to go on`">
                    <Input autocomplete="off" v-model="typed" />
                  </Field>
                  <Stack direction="row" :gap="2" justify="end">
                    <Button variant="ghost" @press="close()">Keep it</Button>
                    <Button
                      variant="primary"
                      tone="danger"
                      :disabled="typed.trim() !== NAME"
                      @press="
                        close();
                        plan = false;
                        toast(`${NAME} is deleted`);
                      "
                    >
                      Delete for good
                    </Button>
                  </Stack>
                </Stack>
              </template>
            </Dialog>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Stack v-if="!(draft && plan)" direction="row" :gap="2" align="center">
      <Text tone="muted" size="sm">Deleted here only.</Text>
      <Button
        size="sm"
        @press="
          draft = true;
          plan = true;
        "
      >
        Bring both back
      </Button>
    </Stack>
  </Stack>
</template>
