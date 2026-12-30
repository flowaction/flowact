/** The open record of a screen: beside the views while there is room, so they are seen to follow an edit, else over them. */
import { Button, Heading, Sheet, Stack, Text } from '@flowact/ui-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { returnFocus } from './return-focus.ts';

const WIDE = matchMedia('(min-width: 1100px)');
const onWide = (changed: () => void) => {
  WIDE.addEventListener('change', changed);
  return () => WIDE.removeEventListener('change', changed);
};

/** `title` undefined when no record is open. */
export function RecordPanel({ title, note, onClose, children }: { title: string | undefined; note: string; onClose: () => void; children: ReactNode }) {
  const wide = useSyncExternalStore(onWide, () => WIDE.matches);
  if (!wide) return <Sheet title={title ?? ''} description={note} open={title !== undefined} onOpenChange={(open) => open || onClose()}>{children}</Sheet>;
  if (title === undefined) return null;
  return (
    <aside className="work-side" aria-label="Open record">
      <Stack direction="row" justify="between" align="start" gap={2}>
        <Stack gap={1}>
          <Heading as="h2" size={4}>{title}</Heading>
          <Text size="sm" tone="muted">{note}</Text>
        </Stack>
        <Button size="sm" variant="ghost" onClick={() => { returnFocus(); onClose(); }}>Close</Button>
      </Stack>
      {children}
    </aside>
  );
}
