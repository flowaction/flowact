import { Slider } from '@flowact/ui-react';

export default function Example() {
  return <Slider aria-label="Price" valueLabel="text" min={0} max={500} step={10} defaultValue={[120, 340]} />;
}
