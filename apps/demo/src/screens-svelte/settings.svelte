<!-- Settings: tabs, a form that is saved as a whole, switches that take effect at once, and a deletion that asks first. -->
<script lang="ts">
  import { AlertDialog, Button, ColorModeSwitch, Field, FieldGroup, Form, Heading, Input, RadioGroup, Select, Stack, Switch, TabPanel, Tabs, Text, Textarea, toast } from '@flowact/ui-svelte';
  import { DIGEST, TABS, ZONES } from '../screens/settings-data.ts';

  let tab = $state('profile');
  let mail = $state({ assigned: true, late: true, comments: false });
  let digest = $state<string | null>('weekly');
  const save = async () => {
    await new Promise((done) => setTimeout(done, 400));
    toast.success('Profile saved');
  };
</script>

<Heading as="h1" size={1}>Settings</Heading>
<Tabs label="Settings" items={TABS} bind:value={tab}>
  <TabPanel value="profile">
    <Form onSubmit={save} class="screen-form">
      <FieldGroup>
        <Field label="Name" name="name" required><Input defaultValue="Ada Lovelace" autocomplete="name" /></Field>
        <Field label="Time zone" name="zone" description="Dates and times show in this zone."><Select items={ZONES} defaultValue="Asia/Seoul" /></Field>
        <Field label="About" name="about"><Textarea rows={3} /></Field>
        <Button type="submit" variant="primary">Save</Button>
      </FieldGroup>
    </Form>
  </TabPanel>
  <TabPanel value="notifications">
    <Stack gap={5} class="screen-form">
      <Switch label="Work is assigned to me" bind:checked={mail.assigned} />
      <Switch label="My work is late" bind:checked={mail.late} />
      <Switch label="Someone comments" bind:checked={mail.comments} />
      <RadioGroup label="Summary by email" items={DIGEST} bind:value={digest} />
    </Stack>
  </TabPanel>
  <TabPanel value="workspace">
    <Stack gap={5} align="start" class="screen-form">
      <ColorModeSwitch iconOnly={false} />
      <Text>Deleting the workspace removes its projects for everyone.</Text>
      <AlertDialog title="Delete the workspace?" description="Its projects cannot be brought back." messages={{ confirm: 'Delete' }} tone="danger" onConfirm={() => void toast('Workspace deleted')}>
        {#snippet trigger(props)}<Button {...props} tone="danger">Delete workspace</Button>{/snippet}
      </AlertDialog>
    </Stack>
  </TabPanel>
</Tabs>
