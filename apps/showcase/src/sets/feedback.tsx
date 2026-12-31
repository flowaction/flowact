import { Alert, AlertDescription, AlertTitle, Button, Empty, EmptyActions, EmptyDescription, EmptyTitle, Indicator, Progress, ProgressCircle, Skeleton, Spinner, Stack, toast } from '@flowact/ui-react';
import { Cell } from './cell.tsx';

const NOTES = [['success', 'The plan was saved', 'Everyone sees it now.'], ['warning', 'The glass comes two days late', 'Move the crew, or order elsewhere.'], ['danger', 'The order was not sent', 'The supplier did not answer.']] as const;

export default function Feedback() {
  return (
    <>
      <Cell title="It happened">{NOTES.map(([tone, title, text]) => <Alert key={tone} tone={tone}><AlertTitle>{title}</AlertTitle><AlertDescription>{text}</AlertDescription></Alert>)}</Cell>
      <Cell title="It still runs">
        <Progress label="Sending photos" value={40} showValue />
        <Progress label="Budget used" value={80} tone="warning" showValue />
        <Stack direction="row" gap={5} align="center"><ProgressCircle label="Tasks done" value={72} size="lg" showValue /><Spinner label="Loading the plan" /><Indicator count={3} label="3 new messages"><Button>Inbox</Button></Indicator></Stack>
        <Stack gap={2} aria-hidden="true"><Skeleton style={{ height: 14 }} /><Skeleton style={{ height: 14, width: '70%' }} /></Stack>
      </Cell>
      <Cell title="Nothing here yet">
        <Empty><EmptyTitle>No tasks yet</EmptyTitle><EmptyDescription>Add the first one, or bring in a file.</EmptyDescription><EmptyActions><Button variant="primary" onPress={() => void toast.success('The task is in the plan')}>Add a task</Button></EmptyActions></Empty>
      </Cell>
    </>
  );
}
