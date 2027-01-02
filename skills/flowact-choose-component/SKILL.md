---
name: flowact-choose-component
description: Chooses which flowact component, view, or ready-made block fits a screen in an app that uses the npm package "flowact". Use before building a page, table, form, dialog, dashboard, calendar, board, or plan with flowact, when two parts look alike (Grid or Table, Gantt or Scheduler or TimelineView, Chart or Plot, Dialog or Sheet), or when about to write by hand something flowact may already have.
license: Apache-2.0
---

# Choose the flowact part for a screen

Go from the largest part to the smallest, and stop at the first that fits.

1. **A block.** About 200 parts of a page are there as code to copy and change. Ask `get_block` with words for what it does, such as "approve a request", then again with the name it gives. Without the MCP server, read `docs/blocks.md` in `node_modules/flowact` and then the file of the block in the folder `docs/blocks`.
2. **A view**, for records with dates, many rows, or links between them.
3. **Basic components**, for the rest: forms, dialogs, menus, navigation, notices, layout.

Blocks worth knowing: `app-shell` and `list-detail` for the frame of an app, `filter-builder` and `table-states` for tables, `form-steps` and `create-dialog` for forms, `kpi-row` for a dashboard, and `plan-views` and `schedule-toolbar` for plans.

## Which view

| The user needs to | Part |
|---|---|
| Plan tasks that depend on each other, with a critical path or a baseline | `Gantt` |
| Put events on days and hours, repeat them, or book people and rooms | `Scheduler` |
| See several items in one row per person, room, or project, with no dependencies | `TimelineView` |
| Sort, filter, group, edit, or total many rows | `Grid` |
| Move cards from one status to the next | `Kanban` |
| Follow records or their changes over time: burndown, cumulative flow, lead time | `Chart` |
| Draw values by category or number: bars, lines, pies, scatter, gauges | `Plot` |
| Draw steps and links: a flowchart, an org chart, a mind map, a network | `Graph` |

Two views of the same records go over one store. The skill `flowact-schedule-views` has the details.

## Parts that look alike

- `Table` shows a few fixed rows. `Grid` is the one that sorts, edits, and holds many rows. `DataList` is for the labels and values of one record.
- `Select` is for a short list, `Combobox` for a long one that is found by typing, and `RadioGroup` for a few choices that should all be seen. `TreeSelect` is for a choice inside groups.
- `Dialog` is for a task of its own, and `AlertDialog` for a question that has to be answered, such as a delete. `Sheet` stands at one side, for the details of a row. `Drawer` is a sheet that a finger drags shut or to another size. `Popover` is for a small task beside its button, and `Tooltip` for a few words.
- `Alert` is a message in the page, `Banner` one for the whole app, and a toast is a message that leaves by itself. Put `Toaster` in the app once.
- `DatePicker` and `DateTimePicker` are for forms and take text. `TimeEditor` edits the `TimeValue` that a date field of a schedule record reads.
- `Tabs` changes a part of the page. `TabNav` has links to pages with addresses of their own.
- `SortableList` puts a few rows in order. `Kanban` has columns.
- `EventTimeline` is a list of what happened. `TimelineView` is a schedule.

## Rules for putting parts together

- Put every control in a `Field` with a `label`. It ties the label, the hint, and the error to the control. A control alone needs an `aria-label`.
- Use `Form` and read the values by the `name` of each `Field` in `onSubmit`. With a form library the app already has, leave `Form` out and pass the text of the error to `error` of `Field`.
- Give `value` with `onChange` when the app holds the value, or `defaultValue` when the component does. Do not give both.
- Lay out with `Stack`, `Columns`, and `Container` before you write CSS. Use `variant`, `tone`, and `size` before you write colors.
- Names and props are the same in all four frameworks. How a value leaves a part, and how content goes in, follow the framework. The table "What differs" in `docs/ui-react.md`, `docs/ui-vue.md`, `docs/ui-svelte.md`, and `docs/ui-angular.md` lists it.

```tsx
import { useState } from 'react';
import { Button, DatePicker, Dialog, Field, Form, Input, Select, type FormValues } from 'flowact/react';

const teams = [{ value: 'design', label: 'Design' }, { value: 'build', label: 'Build' }];

export function NewTask({ add }: { add: (values: FormValues) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog title="New task" open={open} onOpenChange={setOpen} trigger={<Button>New task</Button>}>
      <Form onSubmit={(values) => { add(values); setOpen(false); }}>
        <Field name="name" label="Name" required><Input /></Field>
        <Field name="team" label="Team"><Select items={teams} /></Field>
        <Field name="due" label="Due date"><DatePicker /></Field>
        <Button type="submit" variant="primary">Add</Button>
      </Form>
    </Dialog>
  );
}
```

## Before you write the code

Call `get_props` and `get_example` for each part you chose, in the framework of the app. They answer from the version that is installed. `search_docs` finds a part by what it does. If nothing fits, say so and build it from basic components. Do not invent a name: a part that `get_props` does not know is not there.
