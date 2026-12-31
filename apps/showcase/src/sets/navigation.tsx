import { line } from '@flowact/theme/icons/line';
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, Command, Menubar, Pagination, Stepper, TableOfContents, TabPanel, Tabs, Toolbar, ToolbarButton, ToolbarGroup, ToolbarInput, ToolbarSeparator, TreeView } from '@flowact/ui-react';
import { Cell } from './cell.tsx';

const MENUS = [
  { label: 'File', items: [{ value: 'new', label: 'New plan' }, { value: 'open', label: 'Open a file' }] },
  { label: 'Edit', items: [{ value: 'undo', label: 'Undo' }, { value: 'redo', label: 'Redo' }] },
  { label: 'View', items: [{ value: 'zoom', label: 'Zoom in' }] },
];
const TABS = [{ value: 'tasks', label: 'Tasks', count: 42 }, { value: 'files', label: 'Files', count: 5 }, { value: 'people', label: 'People' }];
const STEPS = [{ value: 'survey', label: 'Survey' }, { value: 'glass', label: 'Order glass' }, { value: 'build', label: 'Build' }, { value: 'hand', label: 'Hand over' }];
const FILES = [{ value: 'plans', label: 'Plans', children: [{ value: 'roof', label: 'Roof.pdf' }, { value: 'floor', label: 'Floor.pdf' }] }, { value: 'photos', label: 'Photos', children: [{ value: 'may', label: 'May' }] }, { value: 'offers', label: 'Offers' }];
const COMMANDS = [
  { type: 'group', label: 'Go to', items: [{ value: 'plan', label: 'Plan', icon: line.icons.calendar! }, { value: 'settings', label: 'Settings', icon: line.icons.settings! }] },
  { type: 'group', label: 'Create', items: [{ value: 'task', label: 'New task', icon: line.icons.plus!, shortcut: 'mod+shift+n' }, { value: 'export', label: 'Export the plan', icon: line.icons.download! }] },
] as const;

export default function Navigation() {
  return (
    <>
      <Cell title="Inside a project" span={8}>
        <Breadcrumb><BreadcrumbList><BreadcrumbItem><a href="#navigation">Projects</a></BreadcrumbItem><BreadcrumbItem><a href="#navigation">Lisbon</a></BreadcrumbItem><BreadcrumbItem><span aria-current="page">Greenhouse retrofit</span></BreadcrumbItem></BreadcrumbList></Breadcrumb>
        <Menubar label="Plan" menus={MENUS} />
        <Tabs label="Project" items={TABS} defaultValue="tasks" variant="underline">
          <TabPanel value="tasks">42 tasks, 3 of them late.</TabPanel><TabPanel value="files">Five files, the last one from Monday.</TabPanel><TabPanel value="people">Hana, Ola, Kenji, and Ruth.</TabPanel>
        </Tabs>
        <Toolbar label="Tasks"><ToolbarGroup label="Order"><ToolbarButton>By day</ToolbarButton><ToolbarButton>By person</ToolbarButton></ToolbarGroup><ToolbarSeparator /><ToolbarInput label="Find a task" placeholder="Find a task" /></Toolbar>
      </Cell>
      <Cell title="By name"><Command label="Commands" items={COMMANDS} /></Cell>
      <Cell title="Step by step, page by page" span={8}><Stepper label="Order" defaultValue="glass" items={STEPS} /><Pagination total={420} defaultPage={3} /></Cell>
      <Cell title="Through folders"><TreeView label="Files" items={FILES} defaultExpanded={['plans']} defaultValue={['roof']} /></Cell>
      <Cell title="Along a long page" span={12}><TableOfContents target="#glass-guide" headings="h4" label="In this guide" /><div id="glass-guide"><h4>Measure the frame</h4><p>Take the height at both sides, and keep the smaller one.</p><h4>Order the glass</h4><p>Leave three millimeters at every edge.</p><h4>Set it</h4><p>Two people, and no wind.</p></div></Cell>
    </>
  );
}
