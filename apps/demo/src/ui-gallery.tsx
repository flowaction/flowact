/** The basic UI kit by group: what docs/gallery.md, the preset gallery and the showcase site show. React. */
import { line } from '@flowact/theme/icons/line';
import {
  Accordion, AccordionItem, Alert, AlertDescription, AlertTitle, Avatar, AvatarGroup, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Bubble, Button, Calendar, Card, CardContent, CardHeader, CardTitle, Checkbox, CodeBlock,
  Combobox, Command, DataList, DataListItem, DataListLabel, DataListValue, DatePicker, DateTimePicker, Dialog, DropdownMenu, Empty, EmptyDescription, EmptyTitle, Field, FieldGroup, Input, Message, MessageAvatar,
  MessageContent, MessageHeader, MessageName, MessageTime, MonthPicker, NumberInput, Pagination, PasswordInput, Popover, Progress, ProgressCircle, PromptInput, RadioGroup, Rating, Select, Sidebar, Skeleton,
  Slider, Spinner, Stat, StatChange, StatLabel, StatValue, Stepper, Switch, TabPanel, Tabs, Tag, TagsInput, Textarea, TimePicker, ToggleGroup, Trace, TraceStep, TreeView,
} from '@flowact/ui-react';
import type { ReactNode } from 'react';

const icon = (name: keyof typeof line.icons): string => line.icons[name] ?? '';
const TEAMS = [{ value: 'design', label: 'Design' }, { value: 'field', label: 'Field crew' }, { value: 'office', label: 'Office' }];
const PLACES = [{ value: 'oslo', label: 'Oslo' }, { value: 'lisbon', label: 'Lisbon' }, { value: 'quito', label: 'Quito' }];
const VIEWS = [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }];

function Forms() {
  return (
    <>
      <FieldGroup>
        <Field label="Project" required><Input defaultValue="Greenhouse retrofit" /></Field>
        <Field label="Team"><Select items={TEAMS} defaultValue="field" aria={{}} /></Field>
        <Field label="Place" description="Type to search."><Combobox items={PLACES} defaultValue="lisbon" aria={{}} /></Field>
        <Field label="Password" error="Use 12 characters or more."><PasswordInput defaultValue="garden" /></Field>
      </FieldGroup>
      <FieldGroup>
        <Field label="Notes" count><Textarea rows={3} maxLength={120} defaultValue="Bring the long ladder." /></Field>
        <Field label="Labels"><TagsInput defaultValue={['glass', 'heating']} /></Field>
        <Field label="Crew size"><NumberInput defaultValue={4} min={1} /></Field>
        <Field label="Budget used"><Slider defaultValue={60} valueLabel="text" format={(value) => `${value}%`} /></Field>
      </FieldGroup>
      <div className="uig-col">
        <RadioGroup aria-label="Speed" variant="card" defaultValue="standard" items={[{ value: 'standard', label: 'Standard', description: 'Five to seven days' }, { value: 'express', label: 'Express', description: 'Two days' }]} />
        <Checkbox label="Send a weekly report" description="Every Monday" defaultChecked />
        <Switch label="Working weekends" />
        <Rating aria-label="Quality" defaultValue={4} />
        <div className="uig-row"><Button variant="primary">Save</Button> <Button>Cancel</Button> <Button tone="danger">Delete</Button></div>
      </div>
    </>
  );
}

function Dates() {
  return (
    <>
      <FieldGroup>
        <Field label="Due date"><DatePicker defaultValue="2027-01-22" /></Field>
        <Field label="Site visit"><DatePicker range defaultValue={{ start: '2027-01-12', end: '2027-01-15' }} /></Field>
        <Field label="Handover"><DateTimePicker defaultValue="2027-01-29T14:00" /></Field>
        <Field label="Start of work"><TimePicker defaultValue="08:30" /></Field>
        <Field label="Billing month"><MonthPicker defaultValue="2027-01" /></Field>
      </FieldGroup>
      <Calendar aria-label="Due date" defaultValue="2027-01-22" />
      <Calendar aria-label="Site visit" range weekNumbers defaultValue={{ start: '2027-01-12', end: '2027-01-15' }} />
    </>
  );
}

const Dialogs = () => (
  <Dialog defaultOpen title="New task" description="It goes at the end of the plan." footer={(close) => <><Button onPress={close}>Cancel</Button><Button variant="primary" onPress={close}>Add task</Button></>}>
    <FieldGroup>
      <Field label="Name" required><Input defaultValue="Electrical work" /></Field>
      <Field label="Due date"><DatePicker defaultValue="2027-01-22" /></Field>
      <Field label="Team"><Select items={TEAMS} defaultValue="field" aria={{}} /></Field>
    </FieldGroup>
  </Dialog>
);

const ACTIONS = [
  { label: 'Rename', icon: icon('pencil'), shortcut: 'mod+r' },
  { label: 'Copy link', icon: icon('link') },
  { type: 'submenu', label: 'Move to', items: TEAMS.map(({ label }) => ({ label })) },
  { type: 'separator' },
  { type: 'checkbox', label: 'Show weekends', checked: true, onCheckedChange: () => {} },
  { type: 'separator' },
  { label: 'Delete', icon: icon('trash'), tone: 'danger' },
] as const;

const Menus = () => (
  <>
    <div className="uig-col"><DropdownMenu defaultOpen trigger={<Button>Actions</Button>} items={ACTIONS} /></div>
    <div className="uig-col">
      <Popover defaultOpen arrow closeButton align="start" trigger={<Button>Rename view</Button>} title="Rename" description="Everyone sees the new name.">
        {(close) => <><Input aria-label="View name" defaultValue="Board" /><Button variant="primary" onPress={close}>Save</Button></>}
      </Popover>
    </div>
    <Command
      label="Commands"
      items={[
        { type: 'group', label: 'Go to', items: [{ value: 'plan', label: 'Plan', icon: icon('calendar') }, { value: 'people', label: 'People', icon: icon('settings') }] },
        { type: 'group', label: 'Create', items: [{ value: 'task', label: 'New task', icon: icon('plus'), shortcut: 'mod+shift+n' }, { value: 'export', label: 'Export the plan', icon: icon('download'), description: 'PDF, Excel, or Microsoft Project' }] },
      ]}
    />
  </>
);

const Navigation = () => (
  <>
    <div className="uig-wide uig-shell">
      <Sidebar
        label="Main"
        value="plan"
        sheetBelow={0}
        items={[
          { value: 'plan', label: 'Plan', icon: icon('calendar'), href: '#plan' },
          { value: 'inbox', label: 'Inbox', icon: icon('info'), href: '#inbox', badge: 12 },
          { type: 'group', label: 'Projects', items: [{ value: 'greenhouse', label: 'Greenhouse retrofit', href: '#greenhouse' }, { value: 'field', label: 'Field season', href: '#field' }] },
          { value: 'settings', label: 'Settings', icon: icon('settings'), href: '#settings' },
        ]}
      >
        <div className="uig-page">
          <Breadcrumb><BreadcrumbList><BreadcrumbItem><a href="#projects">Projects</a></BreadcrumbItem><BreadcrumbItem aria-current="page">Greenhouse retrofit</BreadcrumbItem></BreadcrumbList></Breadcrumb>
          <Tabs label="Plan" defaultValue="tasks" items={[{ value: 'tasks', label: 'Tasks' }, { value: 'files', label: 'Files' }, { value: 'people', label: 'People' }]}>
            <TabPanel value="tasks">42 tasks, 3 of them late.</TabPanel>
          </Tabs>
          <Stepper label="Order" defaultValue="glass" items={[{ value: 'survey', label: 'Survey' }, { value: 'glass', label: 'Order glass' }, { value: 'build', label: 'Build' }]} />
          <Pagination total={120} defaultPage={3} />
        </div>
      </Sidebar>
    </div>
    <TreeView label="Files" defaultExpanded={['plans']} defaultValue={['roof']} items={[{ value: 'plans', label: 'Plans', children: [{ value: 'roof', label: 'Roof.pdf' }, { value: 'floor', label: 'Floor.pdf' }] }, { value: 'photos', label: 'Photos' }]} />
    <Accordion defaultValue={['ship']}>
      <AccordionItem value="ship" label="When does the glass arrive?">Ten working days after the order.</AccordionItem>
      <AccordionItem value="pay" label="Who pays for scaffolding?">The site owner.</AccordionItem>
    </Accordion>
    <ToggleGroup label="Scale" variant="segmented" items={VIEWS} defaultValue={['week']} />
  </>
);

const TONES = [
  ['info', 'A new version is out', 'Reload the page to get it.'],
  ['success', 'The plan was saved', 'Everyone sees it now.'],
  ['warning', 'Storage is almost full', 'Two weeks of photos still fit.'],
  ['danger', 'The order was not sent', 'The supplier did not answer.'],
] as const;

const Notices = () => (
  <>
    <div className="uig-col">{TONES.map(([tone, title, text]) => <Alert key={tone} tone={tone}><AlertTitle>{title}</AlertTitle><AlertDescription>{text}</AlertDescription></Alert>)}</div>
    <div className="uig-col">
      <Progress label="Upload" value={40} showValue />
      <Progress label="Budget" value={80} tone="warning" showValue />
      <div className="uig-row"><ProgressCircle label="Done" value={72} showValue /> <Spinner label="Loading" /></div>
      <Skeleton style={{ height: 16 }} /><Skeleton style={{ height: 16, width: '70%' }} />
    </div>
    <div className="uig-col">
      <Empty><EmptyTitle>No tasks yet</EmptyTitle><EmptyDescription>Add the first one, or bring in a file.</EmptyDescription><Button variant="primary">New task</Button></Empty>
      <div className="uig-row">{TONES.map(([tone]) => <Badge key={tone} tone={tone}>{tone}</Badge>)}</div>
    </div>
  </>
);

const Display = () => (
  <>
    <Card>
      <CardHeader><CardTitle>Greenhouse retrofit</CardTitle></CardHeader>
      <CardContent>
        <DataList>
          {[['Place', 'Lisbon'], ['Start', 'Jan 11, 2027'], ['Lead', 'Hana Seo']].map(([label, value]) => <DataListItem key={label}><DataListLabel>{label}</DataListLabel><DataListValue>{value}</DataListValue></DataListItem>)}
        </DataList>
      </CardContent>
    </Card>
    <div className="uig-col">
      <Stat><StatLabel>Tasks done</StatLabel><StatValue>128</StatValue><StatChange direction="up" tone="success">12%</StatChange></Stat>
      <Stat><StatLabel>Days late</StatLabel><StatValue>3</StatValue><StatChange direction="down" tone="success">2</StatChange></Stat>
    </div>
    <div className="uig-col">
      <AvatarGroup items={['Hana Seo', 'Ola Berg', 'Kenji Arai', 'Ruth Okafor'].map((name) => ({ name }))} />
      <div className="uig-row"><Tag label="glass" /> <Tag label="heating" /> <Badge tone="success">On time</Badge></div>
      <CodeBlock code={'npm install flowact'} />
    </div>
  </>
);

const Said = ({ mine, name, time, children }: { mine?: boolean; name: string; time: string; children: ReactNode }) => (
  <Message side={mine ? 'end' : 'start'}>
    {!mine && <MessageAvatar><Avatar name={name} size="sm" /></MessageAvatar>}
    <MessageContent>
      <MessageHeader><MessageName>{name}</MessageName><MessageTime>{time}</MessageTime></MessageHeader>
      <Bubble variant={mine ? 'primary' : 'secondary'}>{children}</Bubble>
    </MessageContent>
  </Message>
);

const Chat = () => (
  <>
    <div className="uig-col">
      <Said name="Hana Seo" time="09:12">Can the glass come a week earlier?</Said>
      <Said mine name="You" time="09:14">I will ask the supplier. The survey must end first.</Said>
      <Said name="Hana Seo" time="09:15">Thanks. The crew is free from Monday.</Said>
      <PromptInput label="Message" placeholder="Write a message" attach />
    </div>
    <div className="uig-col">
      <Trace><TraceStep label="Read the plan" state="done" description="42 tasks" time="1.2 s" />
      <TraceStep label="Compare delivery dates" state="running" time="8 s" defaultOpen>Looking at week 4.</TraceStep>
      <TraceStep label="Write the summary" state="pending" /></Trace>
    </div>
  </>
);

export const GROUPS: Readonly<Record<string, () => ReactNode>> = { forms: Forms, dates: Dates, dialogs: Dialogs, menus: Menus, navigation: Navigation, notices: Notices, display: Display, chat: Chat };
