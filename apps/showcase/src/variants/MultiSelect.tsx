import { Select } from '@flowact/ui-react';

const states = [{ value: 'todo', label: 'To do' }, { value: 'doing', label: 'In progress' }, { value: 'done', label: 'Done' }];

export default function Example() {
  return <Select multiple aria-label="States" items={states} placeholder="Any state" defaultValue={['todo', 'doing']} />;
}
