/** What the four feedback pages share: the texts, the limits and the work a toast waits for. */
import { change } from './ui-basics-setup.ts';

export { change, mountPage } from './ui-basics-setup.ts';

export const wait = (ms: number, fail = false): Promise<string> => new Promise((done, stop) => setTimeout(() => (fail ? stop(new Error('No network')) : done('plan.pdf')), ms));
export const PROMISE = { loading: 'Uploading', success: (file: string) => `Uploaded ${file}`, danger: (error: unknown) => ({ title: 'Upload failed', description: (error as Error).message }) };
/** Its loading says more than its end, and asks for less time than the work takes. */
export const CANCELLABLE = { loading: { title: 'Sending', description: 'Two files', duration: 300, action: { label: 'Cancel', onPress: (): void => change('toast', 'cancel') } }, success: 'Sent' };
/** `weekend` once the booked days are there. */
export const booked = (date: string): boolean => date === '2026-12-22' || weekend(date);
export const weekend = (date: string): boolean => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
/** One night another guest has. */
export const taken = (date: string): boolean => date === '2026-12-16';
export const STAY = { start: '2026-12-01', end: '2026-12-02' };
export const files = (value: number | null, max: number): string => (value === null ? 'Counting files' : `${value} of ${max} files`);
export const pageHref = (page: number): string => `#page-${page}`;
/** What a router does with a press: the page stays loaded. */
export const routed = (page: number, event: Event): void => {
  event.preventDefault();
  change('route', String(page));
};
export const GERMAN = { previousMonth: 'Voriger Monat', nextMonth: 'Nächster Monat', weekNumber: 'KW', clear: (label: string) => `${label} leeren` };
export const said = (name: string) => (value: unknown) => change(name, typeof value === 'object' ? JSON.stringify(value) : String(value));

/** Logs what the form would send. */
export function submitted(event: Event): void {
  event.preventDefault();
  change('form', new URLSearchParams([...new FormData(event.target as HTMLFormElement)].map(([k, v]) => [k, String(v)])).toString());
}
