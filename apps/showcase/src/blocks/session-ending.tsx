/** Nobody has done anything for a while. A last minute to stay, then the way back in. */
import { Button, Dialog, Empty, EmptyActions, EmptyDescription, EmptyTitle, Progress, Stack, Text } from '@flowact/ui-react';
import { useEffect, useState } from 'react';

const LAST = 30;

export default function SessionEnding() {
  const [left, setLeft] = useState<number>();
  const open = left !== undefined && left > 0;
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setLeft((now) => now! - 1), 1000);
    return () => clearTimeout(timer);
  }, [open, left]);
  if (left === 0) return <Empty style={{ marginInline: 'auto' }}><EmptyTitle>You are signed out</EmptyTitle><EmptyDescription>What you wrote is still here.</EmptyDescription><EmptyActions><Button variant="primary" onPress={() => setLeft(undefined)}>Sign in again</Button></EmptyActions></Empty>;
  return (
    <Stack gap={3} align="center">
      <Text tone="muted">After 20 minutes without a key or a click, this comes up.</Text>
      <Dialog title="Are you still there?" size="sm" closeOnOutsidePress={false} open={open} onOpenChange={(next) => setLeft(next ? LAST : undefined)} trigger={<Button>Skip the 20 minutes</Button>}>
        <Stack gap={4}>
          <Text>You are signed out in {left} {left === 1 ? 'second' : 'seconds'}, so that nobody else uses your account.</Text>
          <Progress label="Time left" hideLabel size="sm" value={left ?? 0} max={LAST} tone={(left ?? 0) > 10 ? 'primary' : 'danger'} />
          <Stack direction="row" gap={2} justify="end"><Button variant="ghost" onPress={() => setLeft(0)}>Sign out now</Button><Button variant="primary" onPress={() => setLeft(undefined)}>Stay signed in</Button></Stack>
        </Stack>
      </Dialog>
    </Stack>
  );
}
