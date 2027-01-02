/** A phone number that shapes itself while it is typed, and is one E.164 text for the server. Nothing here knows a framework. */
import { AsYouType, type CountryCode, getCountries, getCountryCallingCode, isSupportedCountry, parsePhoneNumberFromString } from 'libphonenumber-js';
import type { Item, ListEntry } from '@flowact/ui';

export interface Phone {
  /** Two letters, such as `KR`. */
  readonly country: CountryCode;
  /** What the box shows. */
  readonly text: string;
  /** E.164, such as `+821012345678`. Empty until the number is long enough to be one. */
  readonly value: string;
}
export type { CountryCode };

/**
 * The countries as rows of a Combobox, by name in the language of the page. Each says its name and its calling code in
 * words and no flag, and is found by its name, its code and its two letters.
 */
export function countries({ locale = 'en', preferred = [], only = getCountries() }: { locale?: string; preferred?: readonly CountryCode[]; only?: readonly CountryCode[] } = {}): readonly ListEntry[] {
  const names = new Intl.DisplayNames(locale, { type: 'region' });
  const item = (code: CountryCode): Item => ({ value: code, label: `${names.of(code)} (${code}) +${getCountryCallingCode(code)}` });
  const rest = only.filter((code) => !preferred.includes(code)).map(item).sort((a, b) => a.label.localeCompare(b.label, locale));
  return preferred.length ? [...preferred.map(item), { type: 'separator' }, ...rest] : rest;
}

const shape = (text: string, country: CountryCode): Phone => {
  const typed = new AsYouType(country);
  const shown = typed.input(text);
  // A number with its `+` says its country itself.
  const own = text.trim().startsWith('+') ? typed.getCountry() : undefined;
  const number = typed.getNumber();
  return { country: own ?? country, text: shown, value: number?.isPossible() ? number.number : '' };
};

/** The number a form starts with: an E.164 text, or none. */
export const startPhone = (value: string, country: CountryCode): Phone => {
  const number = parsePhoneNumberFromString(value);
  return number?.country ? shape(number.formatNational(), number.country) : shape(value, country);
};

/** What the browser and a Field say about it: nothing for an empty box, which `required` checks. */
const check = (input: HTMLInputElement, phone: Phone): Phone => {
  input.setCustomValidity(phone.text !== '' && phone.value === '' ? 'Enter the whole phone number.' : '');
  return phone;
};

const digits = (text: string) => text.replace(/[^\p{Nd}+]/gu, '').length;

/** After each change of the box. The caret stays behind the digit it was behind. */
export function typePhone(input: HTMLInputElement, phone: Phone): Phone {
  const text = input.value;
  const next = shape(text, phone.country);
  // While text is taken away it stays as it is: a bracket that comes back by itself cannot be deleted.
  if (text.length < phone.text.length) return check(input, { ...next, text });
  if (next.text !== text) {
    const before = digits(text.slice(0, input.selectionStart ?? text.length));
    input.value = next.text;
    let caret = 0;
    while (digits(next.text.slice(0, caret)) < before) caret += 1;
    if (input === document.activeElement) input.setSelectionRange(caret, caret);
  }
  return check(input, next);
}

/** Once the box is left, a number that was cut is shaped again. */
export const leavePhone = (input: HTMLInputElement, phone: Phone): Phone => check(input, shape(phone.text, phone.country));

/** Another country keeps the digits. */
export function movePhone(input: HTMLInputElement, phone: Phone, country: string | null): Phone {
  if (!country || !isSupportedCountry(country) || country === phone.country) return phone;
  const national = phone.text.startsWith('+') ? (parsePhoneNumberFromString(phone.text)?.nationalNumber ?? '') : phone.text;
  return check(input, shape(national, country));
}
