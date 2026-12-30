import { icsFields } from './fields.ts';
import { param, parseLine, property, type IcsComponent, type IcsFile, type IcsRecord } from './read.ts';

/** RFC 5545 3.1: a line over 75 octets goes on in lines that start with a space, split between UTF-8 characters. */
function fold(line: string): string {
  let out = '';
  let octets = 0;
  for (const ch of line) {
    const cp = ch.codePointAt(0)!;
    const size = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
    if (octets + size > 75) {
      out += '\r\n ';
      octets = 1;
    }
    out += ch;
    octets += size;
  }
  return out;
}

const contentLines = (c: IcsComponent): string[] => [`BEGIN:${c.name}`, ...c.properties, ...c.components.flatMap(contentLines), `END:${c.name}`];

const isRecord = (c: IcsComponent): c is IcsRecord => 'id' in c;

/**
 * `r`, or RangeError when a line of it has a control character other than HTAB, which no content line may hold (RFC
 * 5545 3.1: a UID or value with CR or LF would write extra lines), or when its end comes before its start (3.8.2.2,
 * 3.8.2.3). The order is checked here and not in `icsFields.start.write`: a move writes the start before the end, so a
 * start past the old end is a step on the way.
 */
function valid(r: IcsRecord): IcsRecord {
  if (contentLines(r).some((l) => /[\x00-\x08\x0a-\x1f\x7f]/.test(l))) throw new RangeError(`${JSON.stringify(r.id)}: a control character in a content line`);
  const start = icsFields.start.read(r, 'UTC');
  const end = icsFields.end.read(r, 'UTC');
  if (start && end && end.wall < start.wall) throw new RangeError(`${r.id}: the end comes before the start`);
  return r;
}

/** Every TZID that `r`'s properties name. */
const zonesOf = (r: IcsComponent) => r.properties.map((l) => parseLine(l)).flatMap((p) => (p && param(p, 'TZID')) ?? []);

/**
 * The calendar a record new to the file goes into: the one with its UID, else the first with a VTIMEZONE for each TZID
 * it names. RangeError when there is none, as a TZID must name a VTIMEZONE of its calendar (RFC 5545 3.2.19).
 */
function home(calendars: readonly { components: IcsComponent[] }[], r: IcsRecord) {
  const uid = property(r, 'UID')?.value;
  const defines = (cal: { components: IcsComponent[] }, tzid: string) => cal.components.some((c) => c.name === 'VTIMEZONE' && property(c, 'TZID')?.value === tzid);
  const cal =
    calendars.find((cal) => cal.components.some((c) => isRecord(c) && property(c, 'UID')?.value === uid)) ??
    calendars.find((cal) => zonesOf(r).every((z) => defines(cal, z)));
  if (!cal) throw new RangeError(`${r.id}: no calendar has a VTIMEZONE for TZID ${[...new Set(zonesOf(r))].join(', ')}`);
  return cal;
}

/**
 * The iCalendar text of `file` with its VEVENT and VTODO components replaced by `records`, the store's records now. A
 * record with the id of a component takes its place, a component no record has is left out, and a record new to the
 * file goes at the end of a calendar (`home`); with no calendar, a new VCALENDAR holds them. Every other line is
 * written as read. A record is unedited only when it is the component object `file` holds; any other record, a copy
 * with the same lines included, is checked (`valid`), and one that fails makes the whole call throw RangeError, as do
 * two records with one id and a new record whose TZID no calendar has a VTIMEZONE for (`home`). Properties come before
 * sub-components, the order RFC 5545 3.6 gives. Lines end in CRLF and fold at 75 octets. Returns the text; nothing is
 * sent.
 */
export function writeIcs(file: Pick<IcsFile, 'calendars'>, records: Iterable<IcsRecord>): string {
  const now = new Map<string, IcsRecord>();
  for (const r of records) {
    if (now.has(r.id)) throw new RangeError(`Two records with id ${JSON.stringify(r.id)}`);
    now.set(r.id, r);
  }
  const calendars = file.calendars.map((cal) => ({
    ...cal,
    components: cal.components.flatMap((c) => {
      if (!isRecord(c)) return [c];
      const r = now.get(c.id);
      now.delete(c.id);
      return r ? [r === c ? r : valid(r)] : [];
    }),
  }));
  if (!calendars.length && now.size) calendars.push({ name: 'VCALENDAR', properties: ['VERSION:2.0', 'PRODID:-//flowact//icalendar//EN'], components: [] });
  for (const r of now.values()) home(calendars, r).components.push(valid(r));
  return calendars.flatMap(contentLines).map((l) => `${fold(l)}\r\n`).join('');
}
