/** Settings: tabs, a form that is saved as a whole, switches that take effect at once, and a deletion that asks first. */
import { AlertDialog, Button, ColorModeSwitch, Field, FieldGroup, Form, Heading, Input, RadioGroup, Select, Stack, Switch, TabPanel, Tabs, Text, Textarea, toast } from '@flowact/ui-react';
import { useState } from 'react';
import { DIGEST, TABS, ZONES } from './settings-data.ts';

export function Settings() {
  const [tab, setTab] = useState('profile');
  const [mail, setMail] = useState({ assigned: true, late: true, comments: false });
  const [digest, setDigest] = useState<string | null>('weekly');
  const save = async () => {
    await new Promise((done) => setTimeout(done, 400));
    toast.success('Profile saved');
  };
  return (
    <>
      <Heading as="h1" size={1}>Settings</Heading>
      <Tabs label="Settings" items={TABS} value={tab} onChange={setTab}>
        <TabPanel value="profile">
          <Form onSubmit={save} className="screen-form">
            <FieldGroup>
              <Field label="Name" name="name" required><Input defaultValue="Ada Lovelace" autoComplete="name" /></Field>
              <Field label="Time zone" name="zone" description="Dates and times show in this zone."><Select items={ZONES} defaultValue="Asia/Seoul" /></Field>
              <Field label="About" name="about"><Textarea rows={3} /></Field>
              <Button type="submit" variant="primary">Save</Button>
            </FieldGroup>
          </Form>
        </TabPanel>
        <TabPanel value="notifications">
          <Stack gap={5} className="screen-form">
            <Switch label="Work is assigned to me" checked={mail.assigned} onChange={(assigned) => setMail({ ...mail, assigned })} />
            <Switch label="My work is late" checked={mail.late} onChange={(late) => setMail({ ...mail, late })} />
            <Switch label="Someone comments" checked={mail.comments} onChange={(comments) => setMail({ ...mail, comments })} />
            <RadioGroup label="Summary by email" items={DIGEST} value={digest} onChange={setDigest} />
          </Stack>
        </TabPanel>
        <TabPanel value="workspace">
          <Stack gap={5} align="start" className="screen-form">
            <ColorModeSwitch iconOnly={false} />
            <Text>Deleting the workspace removes its projects for everyone.</Text>
            <AlertDialog
              title="Delete the workspace?"
              description="Its projects cannot be brought back."
              messages={{ confirm: 'Delete' }}
              tone="danger"
              onConfirm={() => void toast('Workspace deleted')}
              trigger={<Button tone="danger">Delete workspace</Button>}
            />
          </Stack>
        </TabPanel>
      </Tabs>
    </>
  );
}
