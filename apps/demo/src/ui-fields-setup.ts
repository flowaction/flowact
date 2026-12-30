/** What the four fields pages share: the options, a hand-written Standard Schema and a pretend server. */
import type { FormErrors, FormValues, Item, ItemGroup, StandardIssue, StandardSchema } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export const PLACES: readonly (Item | ItemGroup)[] = [
  { value: 'home', label: 'Home' },
  { type: 'group', label: 'Europe', items: [{ value: 'lisbon', label: 'Lisbon' }, { value: 'oslo', label: 'Oslo' }] },
  { type: 'group', label: 'Asia', items: [{ value: 'seoul', label: 'Seoul' }, { value: 'tokyo', label: 'Tokyo', disabled: true }] },
];
export const STATUS: readonly Item[] = [
  { value: 'todo', label: 'To do' },
  { value: 'done', label: 'Done' },
];
export const TYPES = ['text', 'email', 'url', 'tel', 'search', 'number', 'date', 'time', 'file'] as const;
export const SIZES = ['sm', 'md', 'lg'] as const;
export const TWO_ERRORS = ['Use at least 8 characters.', 'Add a number.'];
export const ICON_SEARCH = 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0';

export interface SignUp {
  email: string;
  password: string;
  address: { city: string };
}

/** Stands in for Zod or Valibot: the kit reads the interface only. */
export const SCHEMA: StandardSchema<unknown, SignUp> = {
  '~standard': {
    version: 1,
    vendor: 'demo',
    validate(input) {
      const value = input as SignUp;
      const issues: StandardIssue[] = [];
      if (!value.email.includes('@')) issues.push({ message: 'Enter your work email.', path: ['email'] });
      if (value.password.length < 8) issues.push({ message: 'Use at least 8 characters.', path: ['password'] });
      if (!/\d/.test(value.password)) issues.push({ message: 'Add a number.', path: ['password'] });
      if (value.address.city === '') issues.push({ message: 'Name a city.', path: ['address', 'city'] });
      return issues.length ? { issues } : { value };
    },
  },
};

/** Refuses `taken@example.com` by field, and a city it does not know by a name no field has. */
export async function save(values: SignUp): Promise<FormErrors | undefined> {
  change('save', JSON.stringify(values));
  await new Promise((done) => setTimeout(done, 400));
  if (values.email === 'taken@example.com') return { email: 'This email is already in use.' };
  if (values.address.city === 'nowhere') return { '': 'The server does not serve this city.' };
  change('saved', values.email);
  return undefined;
}
/** Answers after a while, as a check on a server does. */
export const LATE: StandardSchema<unknown, { name: string }> = {
  '~standard': {
    version: 1,
    vendor: 'demo',
    async validate(input) {
      await new Promise((done) => setTimeout(done, 200));
      const value = input as { name: string };
      const message = 'This name is taken.';
      return value.name === 'bad' ? { issues: [{ message, path: ['secret'] }, { message, path: ['name'] }] } : { value };
    },
  },
};
export const sendLate = (values: { name: string }): void => change('late', values.name);
export const note = (values: FormValues): void => change('plain', JSON.stringify(values));
