/** What the four pages with a phone number, a signature and a QR code share. */
import { change } from './ui-basics-setup.ts';

export const ADDRESS = 'https://example.com/deliveries/1204';
export const PREFERRED = ['KR', 'US', 'DE'] as const;
export const sent = (values: object): void => change('sent', JSON.stringify(values));
