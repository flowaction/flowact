// The week of a locale: the day it starts on and which one is week 1, for a DatePicker that takes a whole week.
import { weekRows, type WeekNumbering } from '@flowact/time-editor';

// The tables are the week data of the Unicode CLDR by region. `Intl.Locale` no longer gives the days week 1 needs, and
// some browsers give no week data at all. A region in none of them starts its week on Monday.
const SUNDAY =
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW';
const SATURDAY = 'AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY';
/** Where week 1 is the first with four days in the year, as in ISO 8601. Elsewhere it is the week of January 1. */
const FOUR_DAYS = 'AD AT AX BE BG CH CZ DE DK EE ES FI FJ FO FR GB GF GG GI GP GR HU IE IM IS IT JE LI LT LU MC MQ NL NO PL PT RE RU SE SI SJ SK SM VA';

/** `weekStart` replaces the first day of the locale. */
export function weekRules(locale: string | undefined, weekStart?: number): WeekNumbering {
  const region = new Intl.Locale(locale ?? new Intl.DateTimeFormat().resolvedOptions().locale).maximize().region ?? '';
  const among = (list: string) => region !== '' && list.includes(region);
  return { firstDay: weekStart ?? (among(SUNDAY) ? 0 : among(SATURDAY) ? 6 : region === 'MV' ? 5 : 1), minimalDays: among(FOUR_DAYS) ? 4 : 1 };
}

/** The week holding an epoch day: its first day, its number, and the year it is counted in. */
export const weekOf = (day: number, rules: WeekNumbering): { start: number; number: number; year: number } => weekRows(rules.firstDay, rules).week(day);
