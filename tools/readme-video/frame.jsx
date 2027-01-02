// One scene of the README film: the real components, blocks, and templates of this version, over the records the
// showcase site uses. `?scene=` picks it. tools/readme-video.mjs builds this page, drives it, and films it.
import { gridFormatRules, gridPivot } from '@flowact/grid';
import { ja } from '@flowact/locales/ja';
import { Gantt, Grid, Language, Scheduler } from '@flowact/react';
import { applyPreset } from '@flowact/theme';
import { PRESETS } from '@flowact/theme/presets';
import { line } from '@flowact/theme/icons/line';
import { valueLanes, ZOOM_LEVELS } from '@flowact/timeline';
import {
  Accordion, AccordionItem, Alert, AlertDescription, AlertTitle, AvatarGroup, Badge, Breadcrumb, BreadcrumbItem, BreadcrumbList, Bubble, Button, ButtonGroup, Calendar, CheckboxGroup, ColorPicker, Combobox, Command, DropdownMenu,
  Field, Indicator, Input, Kbd, KbdGroup, NumberInput, OtpInput, Pagination, PasswordInput, Progress, ProgressCircle, RadioGroup, Rating, SearchInput, Select, Sidebar, Skeleton, Slider, SortableList, Spinner,
  SplitButton, Stack, Stat, StatChange, StatLabel, StatValue, Stepper, Switch, TabPanel, Tabs, TagsInput, TimePicker, toast, Toaster, ToggleGroup, Tooltip, TreeView, TypingIndicator,
} from '@flowact/ui-react';
import { Fragment, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../apps/demo/src/ui-screens.css';
import '../../apps/showcase/src/app/live/[screen]/live.css';
import '../../apps/showcase/src/templates/templates.css';
import './frame.css';
import { HOUSE } from '../../apps/showcase/src/house.ts';
import { at, calendar, color, fields, isTask, ofTask, PROJECTS, scheduler, START, store, TODAY, wall } from '../../apps/showcase/src/views/plan-data.ts';

const query = new URLSearchParams(location.search);
/** The driver changes the look of a scene with this. */
window.look = (name, mode) => applyPreset(document.documentElement, PRESETS.find((one) => one.name === name) ?? HOUSE, { mode });
window.look(query.get('preset'), query.get('mode') ?? 'light');
if (query.has('rtl')) document.documentElement.dir = 'rtl';

const blocks = import.meta.glob('../../apps/showcase/src/blocks/*.tsx');
const block = (id) => lazy(blocks[`../../apps/showcase/src/blocks/${id}.tsx`]);

// A window of its own for the parts that open over the page. `press` opens them.
const own = (id, press) => <iframe title={id} src={`?scene=block&block=${id}&press=${press}`} />;
const WALL = [
  [480, ['bulk-actions', 'comparison-chart', 'app-shell', 'plan-views', 'upload-list', 'filter-builder']],
  [330, ['donut-total', 'assistant-panel', own('plan-export', 'Export'), 'time-slots', 'order-summary']],
  [330, ['sign-in', own('create-dialog', 'New task'), 'prompt-tools', 'goal-rings', 'task-checklist']],
  [480, ['team-calendar', 'org-chart', 'pivot-table', 'funnel-card', 'permission-matrix', 'comment-thread']],
].map(([width, tiles]) => [width, tiles.map((one) => (typeof one === 'string' ? [one, block(one)] : [one.props.title, () => one]))]);
const Wall = () => <div className="wall">{WALL.map(([width, tiles], i) => <div key={i} style={{ width }}>{tiles.map(([id, Block]) => <div key={id} className="tile"><Block /></div>)}</div>)}</div>;
const One = query.has('block') ? block(query.get('block')) : undefined;

const TEAMS = [{ value: 'design', label: 'Design' }, { value: 'field', label: 'Field crew' }];
const RIGHTS = [{ value: 'read', label: 'Read' }, { value: 'edit', label: 'Edit' }, { value: 'invite', label: 'Invite' }];
const SCALES = ['Day', 'Week', 'Month'].map((value) => ({ value, label: value }));
const Components = () => (
  <div className="pad board">
    <section>
      <Field label="Name"><Input defaultValue="Order the lamps" /></Field>
      <Field label="Team"><Select items={TEAMS} defaultValue="field" /></Field>
      <ToggleGroup label="Scale" variant="segmented" items={SCALES} defaultValue={['Week']} emptiable={false} />
      <Stack direction="row" gap={2}><Button variant="primary">Save task</Button><Button>Cancel</Button></Stack>
    </section>
    <section><Calendar aria-label="Due" defaultValue="2027-01-22" /></section>
    <section>
      <Switch label="Remind me" />
      <Field label="Share of the week"><Slider defaultValue={60} step={10} valueLabel="text" format={(value) => `${value}%`} /></Field>
      <CheckboxGroup label="Rights" items={RIGHTS} defaultValue={['read', 'edit']} />
      <AvatarGroup label="Team" items={['Hana Seo', 'Kenji Arai', 'Ola Berg'].map((name) => ({ name }))} />
    </section>
  </div>
);

const list = (...labels) => labels.map((label) => ({ value: label, label }));
const { icons } = line;
const COMMANDS = [{ type: 'group', label: 'Create', items: [{ value: 'task', label: 'New task', icon: icons.plus, shortcut: 'mod+shift+n' }, { value: 'export', label: 'Export the plan', icon: icons.download }] }, { type: 'group', label: 'Go to', items: [{ value: 'settings', label: 'Settings', icon: icons.settings }] }];
const FILES = [{ value: 'plans', label: 'Plans', children: list('Roof.pdf', 'Floor.pdf') }, { value: 'photos', label: 'Photos', children: list('May', 'June') }, { value: 'offers', label: 'Offers' }];
const ACTIONS = [{ value: 'rename', label: 'Rename', icon: icons.pencil }, { value: 'link', label: 'Copy link', icon: icons.link }, { type: 'separator' }, { value: 'delete', label: 'Delete', icon: icons.trash, tone: 'danger' }];
const STEPS = list('Survey', 'Order', 'Build');
/** Basic components only, side by side, and at work: `beat` counts on while the camera is on them. */
const fieldOf = ({ beat }) => [
  [
    <Stack direction="row" gap={2} wrap><Button variant="primary">Save</Button><Button>Cancel</Button><Button tone="danger">Delete</Button><Button variant="ghost">Skip</Button></Stack>,
    <TreeView label="Files" items={FILES} defaultExpanded={['plans', 'photos']} defaultValue={['Roof.pdf']} />,
    <AvatarGroup label="Team" items={['Hana Seo', 'Kenji Arai', 'Ola Berg', 'Ruth Okafor'].map((name) => ({ name }))} />,
    <Rating aria-label="Rating" value={Math.min(5, 1 + beat)} onChange={() => {}} />,
    <Alert tone="success"><AlertTitle>The plan was saved</AlertTitle><AlertDescription>Everyone sees it now.</AlertDescription></Alert>,
    <Field label="Skills"><TagsInput defaultValue={['glass', 'heating']} /></Field>,
    <SearchInput aria-label="Find a person" placeholder="Find a person" />,
  ], [
    <Pagination total={60} page={Math.min(5, 1 + beat)} siblings={0} />,
    <Command label="Commands" items={COMMANDS} />,
    <Progress label="Sending photos" value={Math.min(100, 20 + beat * 14)} showValue />,
    <Stack direction="row" gap={4} align="center"><SplitButton variant="primary" items={list('Save a copy')}>Publish</SplitButton><Tooltip text="Opens a copy" side="bottom" open onOpenChange={() => {}} trigger={<Button>Copy</Button>} /></Stack>,
    <RadioGroup label="Hours" variant="card" items={[{ value: 'full', label: 'Full time', description: 'Five days a week' }, { value: 'part', label: 'Part time', description: 'Three days a week' }]} value={beat % 4 < 2 ? 'full' : 'part'} onChange={() => {}} />,
    <OtpInput aria-label="Code" length={6} value={'482917'.slice(0, beat)} onChange={() => {}} />,
  ], [
    <div style={{ height: 150 }}><Combobox aria-label="Place" items={list('Lisbon', 'Oslo', 'Quito')} defaultValue="Oslo" open onOpenChange={() => {}} /></div>,
    <ColorPicker aria-label="Color" inline defaultValue="#1740c8" />,
    <Breadcrumb><BreadcrumbList><BreadcrumbItem><a href="#a">Projects</a></BreadcrumbItem><BreadcrumbItem><span aria-current="page">Lisbon</span></BreadcrumbItem></BreadcrumbList></Breadcrumb>,
    <Switch label="Send a note" checked={beat % 4 > 1} onChange={() => {}} />,
    <Stepper label="Order" orientation="vertical" value={STEPS[Math.min(2, beat >> 1)].value} onChange={() => {}} items={STEPS} />,
    <SearchInput aria-label="Find" placeholder="Find a task" />,
  ], [
    <Tabs label="Project" items={[{ value: 'a', label: 'Tasks', count: 42 }, { value: 'b', label: 'Files' }, { value: 'c', label: 'Team' }]} value={'abc'[(beat >> 1) % 3]} onChange={() => {}} variant="underline"><TabPanel value="a">42 tasks, 3 of them late.</TabPanel><TabPanel value="b">Five files.</TabPanel><TabPanel value="c">Hana, Ola, and Kenji.</TabPanel></Tabs>,
    <Stack direction="row" gap={5} align="center"><ProgressCircle label="Done" value={Math.min(100, 30 + beat * 9)} size="lg" showValue /><Spinner label="Loading" /><Indicator count={3 + beat} label="New messages"><Button>Inbox</Button></Indicator></Stack>,
    <Accordion defaultValue={['heat']}><AccordionItem value="heat" label="Does the heating stay on?">Yes. It is off for one night.</AccordionItem><AccordionItem value="rain" label="What if it rains?">The glass waits a day.</AccordionItem></Accordion>,
    <Field label="Start of work"><TimePicker defaultValue="08:30" /></Field>,
    <Stack gap={2}><Bubble>The glass is here.</Bubble><TypingIndicator label="Ola is typing" /></Stack>,
    <Field label="Password"><PasswordInput defaultValue="garden-gate" autoComplete="off" /></Field>,
  ], [
    <div style={{ height: 176 }}><DropdownMenu items={ACTIONS} open onOpenChange={() => {}} trigger={<Button>Actions</Button>} /></div>,
    <Field label="Share of the week"><Slider value={Math.min(100, 20 + beat * 10)} step={10} valueLabel="text" format={(value) => `${value}%`} /></Field>,
    <Stack gap={2}><Skeleton style={{ height: 14 }} /><Skeleton style={{ height: 14, width: '70%' }} /></Stack>,
    <Stat><StatLabel>Tasks done</StatLabel><StatValue>{120 + beat}</StatValue><StatChange direction="up" tone="success">12%</StatChange></Stat>,
    <Stack direction="row" gap={2} wrap><Badge tone="success">Done</Badge><Badge tone="info">Now</Badge><Badge tone="danger">Late</Badge><KbdGroup><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdGroup></Stack>,
    <SortableList label="Steps" items={list('Measure the rooms', 'Order the frames', 'Fit the windows')} onChange={() => {}} />,
    <Field label="Pay for a day"><NumberInput defaultValue={240} /></Field>,
  ],
];
const Many = () => {
  const [beat, setBeat] = useState(0);
  useEffect(() => { const on = setInterval(() => setBeat((n) => n + 1), 300); toast.success('Task saved'); return () => clearInterval(on); }, []);
  return <div className="many">{fieldOf({ beat }).map((column, i) => <div key={i}>{column.map((one, j) => <div key={j} className="tile">{one}</div>)}</div>)}</div>;
};

const PAGES = [
  { value: 'today', label: 'Overview', icon: line.icons.calendar, href: '#today' }, { value: 'inbox', label: 'Inbox', icon: line.icons.info, href: '#inbox', badge: 3 },
  { value: 'files', label: 'Files', icon: line.icons.download, href: '#files' }, { value: 'settings', label: 'Settings', icon: line.icons.settings, href: '#settings' },
];
const PARTS = ['kpi-row', 'comparison-chart', 'task-checklist'].map((id) => [id, block(id)]);
const Page = () => (
  <Sidebar label="App" items={PAGES} value="today" width={160}>
    <div className="pad page">{PARTS.map(([id, Block]) => <div key={id} data-part={id}><Block /></div>)}</div>
  </Sidebar>
);

const Deliveries = lazy(async () => {
  const { store: rows, COLUMNS, PIVOT_TEXT } = await import('../../apps/demo/src/screens/analysis-data.ts');
  const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const columns = [...COLUMNS, { id: 'weekday', header: 'Weekday', width: 128, value: (one) => one.day % 7, format: (day) => week[Number(day)] }];
  const pivot = { rows: ['depot', 'carrier'], columns: ['weekday'], values: [{ column: 'late', fn: 'avg' }] };
  const columnState = { columns: [], sort: [], filters: {}, formatRules: [{ col: 'late', kind: 'bar', color: 'danger' }, { col: 'value:0', kind: 'scale', colors: ['none', 'danger'] }] };
  const VIEWS = [{ value: 'table', label: 'Table' }, { value: 'pivot', label: 'Pivot' }];
  const formatRules = gridFormatRules();
  return { default: function DeliveryGrid() {
    const [view, setView] = useState('table');
    return (
      <div className="pad deliveries">
        <ToggleGroup label="View" variant="segmented" items={VIEWS} value={[view]} onChange={([next]) => setView(next)} emptiable={false} />
        <Grid key={view} source={rows} columns={view === 'pivot' ? columns : COLUMNS} columnState={columnState} formatRules={formatRules} {...(view === 'pivot' && { pivot, pivotEngine: gridPivot })} messages={PIVOT_TEXT} rowHeight={36} locale="en-US" label="Deliveries" />
      </div>
    );
  } };
});

const site = {
  sankey: lazy(() => import('../../apps/showcase/src/charts/sankey.tsx')), radar: lazy(() => import('../../apps/showcase/src/charts/radar.tsx')),
  load: lazy(() => import('../../apps/showcase/src/views/load.tsx')), weeks: lazy(() => import('../../apps/showcase/src/views/weeks.tsx')),
  diagram: lazy(() => import('../../apps/showcase/src/views/network.tsx')), month: lazy(() => import('../../apps/showcase/src/views/calendar.tsx')),
  shop: lazy(() => import('../../apps/showcase/src/templates/shop.tsx').then((m) => ({ default: m.Shop }))),
  files: lazy(() => import('../../apps/showcase/src/parts/opener.tsx').then((m) => ({ default: m.Opener }))),
};

const columns = [{ id: 'name', header: 'Task', width: 168, value: (task) => task.name }, { id: 'end', header: 'End', width: 78, time: at('end'), dateFormat: { month: 'short', day: 'numeric' } }];
const zoomLevels = ZOOM_LEVELS.map((level) => ({ ...level, pxPerDay: { day: 27, week: 15 }[level.name] ?? level.pxPerDay }));
/** The first project alone is open, and the pane stands on its first weeks. From right to left that is its right edge. */
const toPlan = (gantt) => {
  if (!gantt) return;
  for (const id of ['portal', 'training']) gantt.setCollapsed(id, true);
  gantt.scrollToTime(START + (document.dir === 'rtl' ? 38 : 0) * 1440);
};
const PlanGantt = ({ locale = 'en-US', zoom = 'week' }) => <Gantt ref={toPlan} store={store} fields={fields} calendar={calendar} scheduler={scheduler} summaryDates="rollup" columns={columns} gridWidth={246} rowHeight={28} zoom={zoom} zoomLevels={zoomLevels} hideNonWorking barColor={color} now={() => TODAY} zone="UTC" locale={locale} label="Plan" />;

const month = { fields: { start: ofTask('start'), end: ofTask('end') }, groups: { field: valueLanes('project'), list: PROJECTS.map((project, i) => ({ key: project.id, name: project.name, color: `var(--fs-chart-${i + 1})` })) } };
const Board = block('board-toolbar');

const SCENES = {
  wall: Wall, components: Components, many: Many, page: Page, grid: Deliveries, diagram: () => <div className="pad diagram"><site.diagram /></div>,
  block: () => <div className="pad" style={{ padding: 16 }}><One /></div>,
  charts: () => <div className="pad charts"><site.sankey /><site.radar /></div>,
  plan: () => <div className="pad plan"><PlanGantt zoom="day" /><div className="under"><site.load /><site.weeks /></div></div>,
  calendar: () => <div className="pad"><site.month /></div>,
  board: () => <div className="pad"><Board /></div>,
  files: () => <div className="pad"><site.files /></div>,
  japanese: () => <Language pack={ja} style={{ display: 'block', height: '100%' }}><div className="pad"><Scheduler store={store} {...month} title={(task) => (isTask(task) ? task.name : `${task.name}, done`)} views={['month', 'agenda']} view="month" date={wall(TODAY + 9 * 1440)} now={() => wall(TODAY)} calendar={calendar} zone="UTC" label="Calendar" /></div></Language>,
  rtl: () => <PlanGantt locale="ar" />,
  shop: () => <main className="screen is-shop"><site.shop /></main>,
};
const Scene = SCENES[query.get('scene')];
const root = createRoot(document.getElementById('root'));
const press = query.get('press');
let turn = 0;
/** Draws the scene, and draws it anew when called again, so a chart plays its entrance on camera. */
window.play = () => {
  root.render(<Fragment key={turn++}><Suspense><Scene /></Suspense><Toaster /></Fragment>);
  const look = press && setInterval(() => {
    const button = [...document.querySelectorAll('button')].find((one) => `${one.textContent}${one.ariaLabel}`.includes(press));
    if (button) (clearInterval(look), button.click());
  }, 50);
};
window.play();
