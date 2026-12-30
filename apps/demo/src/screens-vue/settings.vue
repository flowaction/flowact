<!-- Settings: tabs, a form that is saved as a whole, switches that take effect at once, and a deletion that asks first. -->
<script setup lang="ts">
import { AlertDialog, Button, ColorModeSwitch, Field, FieldGroup, Form, Heading, Input, RadioGroup, Select, Stack, Switch, TabPanel, Tabs, Text, Textarea, toast } from '@flowact/ui-vue';
import { ref } from 'vue';
import { DIGEST, TABS, ZONES } from '../screens/settings-data.ts';

const tab = ref('profile');
const mail = ref({ assigned: true, late: true, comments: false });
const digest = ref<string | null>('weekly');
const save = async () => {
  await new Promise((done) => setTimeout(done, 400));
  toast.success('Profile saved');
};
</script>

<template>
  <Heading as="h1" :size="1">Settings</Heading>
  <Tabs v-model="tab" label="Settings" :items="TABS">
    <TabPanel value="profile">
      <Form class="screen-form" @submit="save">
        <FieldGroup>
          <Field label="Name" name="name" required><Input default-value="Ada Lovelace" autocomplete="name" /></Field>
          <Field label="Time zone" name="zone" description="Dates and times show in this zone."><Select :items="ZONES" default-value="Asia/Seoul" /></Field>
          <Field label="About" name="about"><Textarea :rows="3" /></Field>
          <Button type="submit" variant="primary">Save</Button>
        </FieldGroup>
      </Form>
    </TabPanel>
    <TabPanel value="notifications">
      <Stack :gap="5" class="screen-form">
        <Switch v-model="mail.assigned" label="Work is assigned to me" />
        <Switch v-model="mail.late" label="My work is late" />
        <Switch v-model="mail.comments" label="Someone comments" />
        <RadioGroup v-model="digest" label="Summary by email" :items="DIGEST" />
      </Stack>
    </TabPanel>
    <TabPanel value="workspace">
      <Stack :gap="5" align="start" class="screen-form">
        <ColorModeSwitch :icon-only="false" />
        <Text>Deleting the workspace removes its projects for everyone.</Text>
        <AlertDialog
          title="Delete the workspace?"
          description="Its projects cannot be brought back."
          :messages="{ confirm: 'Delete' }"
          tone="danger"
          @confirm="toast('Workspace deleted')"
        >
          <template #trigger="props">
            <Button v-bind="props" tone="danger">Delete workspace</Button>
          </template>
        </AlertDialog>
      </Stack>
    </TabPanel>
  </Tabs>
</template>
