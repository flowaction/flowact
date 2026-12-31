import { Columns, Resizable, ResizableHandle, ResizablePanel, ScrollArea, Separator, Stack, Text } from '@flowact/ui-react';
import { Cell } from './cell.tsx';

const Box = ({ children }: { children: string }) => <div className="set-box">{children}</div>;

export default function Layout() {
  return (
    <>
      <Cell title="Panes that a person sizes" span={8}>
        <Resizable defaultSizes={[34, 66]} className="set-panes"><ResizablePanel minSize={20}><Box>List</Box></ResizablePanel><ResizableHandle label="Resize the list" grip /><ResizablePanel minSize={30}><Box>Task</Box></ResizablePanel></Resizable>
      </Cell>
      <Cell title="A place that scrolls"><ScrollArea label="Notes of the site" className="set-notes" fade tabIndex={0}><Stack gap={3}>{['Monday. The old frames are out.', 'Tuesday. Rain, so we cut the wood inside.', 'Wednesday. The glass came, two panes are cracked.', 'Thursday. New panes are on the way.', 'Friday. The west side is closed.', 'Saturday. Nobody on site.'].map((one) => <Text key={one}>{one}</Text>)}</Stack></ScrollArea></Cell>
      <Cell title="Columns that become rows" span={12}><Columns columns={{ base: 1, sm: 2, md: 4 }} gap={3}><Box>One</Box><Box>Two</Box><Box>Three</Box><Box>Four</Box></Columns><Separator>or</Separator><Stack direction="row" gap={3} wrap><Box>As wide as its word</Box><Box>And the next one</Box></Stack></Cell>
    </>
  );
}
