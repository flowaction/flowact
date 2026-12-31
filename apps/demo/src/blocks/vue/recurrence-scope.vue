<!-- Changing one of many: this one, this and the next ones, or all. The list shows what each choice does. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Badge,
  Button,
  Dialog,
  Item,
  ItemActions,
  ItemContent,
  ItemList,
  ItemTitle,
  RadioGroup,
  Stack,
} from '@flowact/ui-vue';

const DATES = ['January 6', 'January 13', 'January 20', 'January 27', 'February 3'];
const HERE = 2;
const SCOPES = [
  { value: 'one', label: 'Only January 20' },
  { value: 'next', label: 'January 20 and the ones after it' },
  { value: 'all', label: 'All five' },
];
const moved = (scope: string | undefined, i: number) =>
  scope === 'all' || (scope === 'one' && i === HERE) || (scope === 'next' && i >= HERE);

const scope = ref('one');
const done = ref<string>();
const open = ref(false);
</script>

<template>
  <Stack :gap="3">
    <ItemList divided>
      <li v-for="(day, i) in DATES" :key="day">
        <Item size="sm">
          <ItemContent>
            <ItemTitle>
              Site meeting, {{ day }}, {{ moved(done, i) ? '14:00' : '09:00' }}
            </ItemTitle>
          </ItemContent>
          <ItemActions>
            <Badge v-if="moved(done, i)" size="sm">Moved</Badge>
            <Button v-if="i === HERE && !done" size="sm" @press="open = true">
              Move to 14:00
            </Button>
          </ItemActions>
        </Item>
      </li>
    </ItemList>
    <Stack v-if="done" direction="row">
      <Button size="sm" @press="done = undefined">Undo</Button>
    </Stack>
    <Dialog title="Which meetings move?" size="sm" v-model:open="open">
      <Stack :gap="4">
        <RadioGroup label="Meetings" :items="SCOPES" v-model="scope" />
        <Stack direction="row" :gap="2" justify="end">
          <Button variant="ghost" @press="open = false">Cancel</Button>
          <Button
            variant="primary"
            @press="
              done = scope;
              open = false;
            "
          >
            Move {{ DATES.filter((_, i) => moved(scope, i)).length }}
          </Button>
        </Stack>
      </Stack>
    </Dialog>
  </Stack>
</template>
