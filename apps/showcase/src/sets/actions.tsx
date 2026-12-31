import { line } from '@flowact/theme/icons/line';
import { Button, ButtonGroup, ContextMenu, CopyButton, DropdownMenu, IconButton, Item, ItemActions, ItemContent, ItemDescription, ItemTitle, SplitButton, Stack, toast, Toggle, ToggleGroup } from '@flowact/ui-react';
import { Cell } from './cell.tsx';

const TASK = [
  { value: 'rename', label: 'Rename', icon: line.icons.pencil!, shortcut: 'mod+r' }, { value: 'link', label: 'Copy link', icon: line.icons.link! },
  { type: 'submenu', label: 'Move to', items: [{ value: 'week-3', label: 'Week 3' }, { value: 'week-4', label: 'Week 4' }] },
  { type: 'separator' }, { value: 'delete', label: 'Delete', icon: line.icons.trash!, tone: 'danger' },
] as const;
const LATER = [{ value: 'draft', label: 'Save as a draft' }, { value: 'copy', label: 'Save a copy' }] as const;
const SCALES = [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }];
const more = <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>;
const tell = (what: string) => () => void toast(what);

export default function Actions() {
  return (
    <>
      <Cell title="Save the plan">
        <Stack direction="row" gap={2} wrap><SplitButton variant="primary" items={LATER} onPress={tell('The plan is saved')}>Save</SplitButton><Button onPress={tell('Nothing was changed')}>Cancel</Button></Stack>
        <Stack direction="row" gap={2} wrap><Button variant="secondary">Preview</Button><Button variant="ghost">Skip</Button><Button tone="danger">Delete</Button></Stack>
        <Stack direction="row" gap={2} wrap><Button loading>Sending</Button><Button disabled>Publish</Button></Stack>
      </Cell>
      <Cell title="Change what the plan shows">
        <ToggleGroup label="Scale" variant="segmented" items={SCALES} defaultValue={['week']} emptiable={false} />
        <ButtonGroup aria-label="Move in time"><Button>Back</Button><Button>Today</Button><Button>Next</Button></ButtonGroup>
        <Stack direction="row" gap={2}><Toggle defaultPressed>Weekends</Toggle><Toggle>Late only</Toggle></Stack>
      </Cell>
      <Cell title="Work on one task">
        <Item variant="outline">
          <ItemContent><ItemTitle>Install the glass</ItemTitle><ItemDescription>Week 4, field crew</ItemDescription></ItemContent>
          <ItemActions><CopyButton value="Install the glass" size="sm" variant="ghost" /><DropdownMenu align="end" trigger={<IconButton label="More for this task" size="sm" variant="ghost">{more}</IconButton>} items={TASK} /></ItemActions>
        </Item>
        <ContextMenu trigger={<div className="set-area" tabIndex={0} role="group" aria-label="Area with a menu">Right click here, or hold</div>} items={TASK} />
      </Cell>
    </>
  );
}
