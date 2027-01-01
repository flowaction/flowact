/** What the four pages of the input components share: the options and texts, so each page draws the same thing. */
import type { ColorSwatch, FileStatus, FormValues, SliderMark } from '@flowact/ui';
import { change } from './ui-basics-setup.ts';

export const EURO: Intl.NumberFormatOptions = { style: 'currency', currency: 'EUR' };
export const PERCENT: Intl.NumberFormatOptions = { style: 'percent' };
export const STEP_WORDS = { increase: 'Plus', decrease: 'Moins' } as const;

export const SIZES: readonly SliderMark[] = [
  { value: 0, label: 'None' },
  { value: 50, label: 'Half' },
  { value: 100, label: 'Full' },
];
export const QUARTERS: readonly number[] = [0, 25, 50, 75, 100];
export const degrees = (value: number): string => `${value} °C`;
export const RANGE_WORDS = { start: 'Du', end: 'Au' } as const;
export const EARLY_LATE: readonly string[] = ['Earliest hour', 'Latest hour'];

export const HEX = /[0-9a-f]/i;

export const HEART = 'M12 20C5 15 3 12 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 12 19 15 12 20';
export const SCORE_WORDS = { score: (value: number, max: number): string => `${value} sur ${max}` } as const;

/** Takes letters only, in lower case. */
export const tidy = (tag: string): boolean | string => /^[a-z ]+$/i.test(tag) && tag.toLowerCase();
export const TAG_WORDS = { tags: 'Mots', remove: (tag: string): string => `Enlever ${tag}`, clear: 'Tout enlever' } as const;

const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="#3b6ea8" d="M0 0h8v8H0z"/><circle cx="4" cy="4" r="2" fill="#fff"/></svg>';
export const FILES: readonly File[] = [
  new File([PICTURE], 'logo.svg', { type: 'image/svg+xml' }),
  new File(['a'.repeat(48_000)], 'plan.pdf', { type: 'application/pdf' }),
  new File(['a'.repeat(2_400)], 'notes.txt', { type: 'text/plain' }),
  new File(['a'.repeat(900)], 'waiting.csv', { type: 'text/csv' }),
];
const STATUS: Record<string, FileStatus> = { 'logo.svg': { state: 'done' }, 'plan.pdf': { progress: 40 }, 'notes.txt': { state: 'error', detail: 'The connection was lost.' }, 'waiting.csv': { progress: null } };
export const fileStatus = (file: File): FileStatus | undefined => STATUS[file.name];
export const noDraft = (file: File): string | undefined => (file.name.startsWith('draft') ? 'Finish the draft first.' : undefined);
export const FILE_WORDS = { drop: 'Posez un fichier ici', browse: 'Parcourir' } as const;

export const SWATCHES: readonly (string | ColorSwatch)[] = [{ value: '#e5484d', label: 'Red' }, { value: '#30a46c', label: 'Green' }, { value: '#0091ff', label: 'Blue' }, '#8e4ec6', '#f5d90a'];
export const COLOR_WORDS = { color: 'Couleur', placeholder: 'Aucune' } as const;

/** What the app holds and never gives up: it refuses every change. */
export const KEPT = { tags: ['kept'], number: 5, code: '12', score: 2, slider: 30, color: '#30a46c' } as const;
export const refuse = (next: unknown): void => change('refused-value', String(next));

/** What a form sent, names in order. A file by its name. */
export const sent = (_values: FormValues, { data }: { data: FormData }): void => change('form', [...data].map(([name, value]) => `${name}=${typeof value === 'string' ? value : value.name}`).join('&'));
export const names = (files: readonly { name: string }[]): string => files.map((file) => file.name).join('+');
