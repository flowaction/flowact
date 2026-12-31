import { DatePicker } from '@flowact/ui-react';

export default function Example() {
  return <DatePicker range aria-label="Trip" defaultValue={{ start: '2027-01-12', end: '2027-01-15' }} />;
}
