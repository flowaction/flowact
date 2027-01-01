/** What the four pages of the guide components share, so each page draws the same thing. */
import type { FloatingPlace, FormValues, StandardSchema, TourStep } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export const LINES: readonly { title: string; size: string; count: number | null }[] = [{ title: 'Frames', size: 'm', count: 8 }, { title: 'Glass', size: 'l', count: null }];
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
export const STEPS: readonly TourStep[] = [
  { target: '#new-order', title: 'Start here', description: 'Every order begins with this button.', side: 'bottom', align: 'start' },
  { target: '#far', title: 'Orders that are done', side: 'top' },
  { title: 'That is all', description: 'Find this tour again under Help.' },
];
export const CHAPTERS = [{ id: 'cut', title: 'Cut the frame' }, { title: 'Glue the corners', parts: ['Mix the glue'] }, { title: 'Set the glass' }];
export const PLACE = { x: 20, y: 60, width: 300, height: 240 };
export const placed = (place: FloatingPlace): void => change('place', [place.x, place.y, place.width, place.height].join(' '));
export const saved = (values: FormValues): void => change('saved', JSON.stringify(values));
