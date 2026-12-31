/** What the four pages of the guide components share, so each page draws the same thing. */
import type { FormValues, StandardSchema } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export const LINES = [{ title: 'Frames', size: 'm' }, { title: 'Glass', size: 'l' }];
export const SIZES = [{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }];

/** Every line has a title. */
export const ORDER: StandardSchema<unknown, FormValues> = {
  '~standard': {
    version: 1,
    vendor: 'demo',
    validate(value) {
      const lines = ((value as FormValues)['lines'] ?? []) as readonly { title: string }[];
      const issues = lines.flatMap((line, at) => (line.title ? [] : [{ message: 'Say what it is.', path: ['lines', at, 'title'] }]));
      return issues.length ? { issues } : { value: value as FormValues };
    },
  },
};
export const saved = (values: FormValues): void => change('saved', JSON.stringify(values));
