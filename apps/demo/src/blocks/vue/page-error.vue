<!-- A page that did not load: what happened, what still works, and what to tell the people who help. -->
<script setup lang="ts">
import { ref } from 'vue';
import {
  Button,
  CopyButton,
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyTitle,
  Kbd,
  Stack,
  Text,
  toast,
} from '@flowact/ui-vue';

const CODE = 'plan-504-7f21';

const tries = ref(0);
const busy = ref(false);
const again = async () => {
  busy.value = true;
  await new Promise((done) => setTimeout(done, 700));
  busy.value = false;
  tries.value = tries.value + 1;
};
</script>

<template>
  <Empty v-if="tries > 1" style="margin-inline: auto">
    <EmptyTitle>The plan is here again</EmptyTitle>
    <EmptyDescription>Nothing you wrote was lost.</EmptyDescription>
    <EmptyActions>
      <Button @press="tries = 0">Break it again</Button>
    </EmptyActions>
  </Empty>
  <Empty v-else role="alert" style="margin-inline: auto">
    <EmptyTitle>The plan did not load</EmptyTitle>
    <EmptyDescription>
      {{
        tries
          ? 'The server still does not answer. Try once more.'
          : 'The server took too long to answer. Your changes are kept on this device.'
      }}
    </EmptyDescription>
    <EmptyActions>
      <Button variant="primary" :loading="busy" @press="again">Try again</Button>
      <Button @press="toast('The copy of 14:10 opens')">Open the last copy</Button>
    </EmptyActions>
    <Stack direction="row" :gap="2" align="center" justify="center">
      <Text tone="muted" size="sm">Tell us this code</Text>
      <Kbd>{{ CODE }}</Kbd>
      <CopyButton :value="CODE" size="sm" />
    </Stack>
  </Empty>
</template>
