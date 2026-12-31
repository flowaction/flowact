import { Textarea } from '@flowact/ui-react';

export default function Example() {
  return <Textarea aria-label="Note" autoResize minRows={2} maxRows={8} defaultValue={'The frames come out on Thursday.\nOla needs a second pair of hands.\nThe crane is booked until noon.'} />;
}
