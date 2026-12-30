/**
 * One iCalendar component (RFC 5545 3.6). Content lines stay as written, unfolded, so an exporter can write every line
 * nobody edited back unchanged; readers parse them on demand.
 */
export interface IcsComponent {
  /** The name after BEGIN, upper case: VCALENDAR, VEVENT, VTODO, VTIMEZONE, VALARM, ... */
  readonly name: string;
  /** Its own content lines in file order, unfolded (RFC 5545 3.1), without BEGIN, END and line ends. */
  readonly properties: readonly string[];
  /** The components inside it, in file order. */
  readonly components: readonly IcsComponent[];
}

/** A VEVENT or VTODO as a store record. */
export interface IcsRecord extends IcsComponent {
  /** The UID, followed by a space and the RECURRENCE-ID value on a component that overrides one instance. */
  readonly id: string;
  /**
   * The VTIMEZONE components of the record's calendar, set by `readIcs` when it has any. They give the offsets of a TZID
   * that is not an IANA name. Copies of the record keep them.
   */
  readonly timezones?: readonly IcsComponent[];
}

/**
 * A line `readIcs` could not split into a property (RFC 5545 3.1), such as Apple's
 * X-APPLE-STRUCTURED-LOCATION with an unescaped `;` in a parameter. Nothing is read from it.
 */
export interface IcsUnreadable {
  /** Its line number in the unfolded input, from 1. */
  readonly line: number;
  /** The line as written, unfolded. It stays in `component.properties`, so an unedited file writes back unchanged. */
  readonly text: string;
  /** The name the line starts with, upper case; undefined when it starts with none. */
  readonly name: string | undefined;
  /** The component that holds the line. A value this component needs, DTSTART say, is missing when the name is its. */
  readonly component: IcsComponent;
}

export interface IcsFile {
  /** Every VCALENDAR object in the input, in order. Its VEVENT and VTODO children are the records below. */
  readonly calendars: readonly IcsComponent[];
  /** Every VEVENT and VTODO of every calendar, in file order. */
  readonly records: readonly IcsRecord[];
  /** Every line no property could be read from, in file order. Empty for a file every line of which was understood. */
  readonly unreadable: readonly IcsUnreadable[];
}

/** One content line split into its parts. `params` keep each name and value as written, quotes included. */
export interface Property {
  readonly name: string;
  readonly head: string;
  readonly params: readonly (readonly [string, string])[];
  readonly value: string;
}

const PARAM = /;([^=;:]+)=((?:"[^"]*"|[^";:,]*)(?:,(?:"[^"]*"|[^";:,]*))*)/y;

/** `line` split at the first colon outside quotes (RFC 5545 3.1, 3.2), or undefined when it is not a content line. */
export function parseLine(line: string): Property | undefined {
  const head = /^[A-Za-z0-9-]+/.exec(line)?.[0];
  if (head === undefined) return undefined;
  const params: [string, string][] = [];
  let i = head.length;
  while (line[i] === ';') {
    PARAM.lastIndex = i;
    const m = PARAM.exec(line);
    if (!m) return undefined;
    params.push([m[1]!, m[2]!]);
    i = PARAM.lastIndex;
  }
  return line[i] === ':' ? { name: head.toUpperCase(), head, params, value: line.slice(i + 1) } : undefined;
}

/** The value of parameter `name` without its quotes, or undefined. */
export const param = (p: Property, name: string): string | undefined =>
  p.params.find(([k]) => k.toUpperCase() === name)?.[1].replace(/^"(.*)"$/, '$1');

/** Every property `name` of `c`, parsed. */
export const properties = (c: IcsComponent, name: string): Property[] =>
  c.properties.map(parseLine).filter((p): p is Property => p?.name === name);

/** The first property `name` of `c`, parsed. */
export const property = (c: IcsComponent, name: string): Property | undefined => properties(c, name)[0];

/** A record's id: its UID, followed by a space and the RECURRENCE-ID value on an override. Undefined without UID. */
export function idOf(c: IcsComponent): string | undefined {
  const uid = property(c, 'UID')?.value;
  const rid = property(c, 'RECURRENCE-ID')?.value;
  return uid === undefined || rid === undefined ? uid : `${uid} ${rid}`;
}

/** The text of property `name` (SUMMARY, LOCATION, DESCRIPTION, ...) with RFC 5545 3.3.11 escapes undone, or undefined. */
export function icsText(component: IcsComponent, name: string): string | undefined {
  const v = property(component, name.toUpperCase())?.value;
  return v === undefined ? undefined : unescapeText(v);
}

/** RFC 5545 3.3.11 TEXT escapes undone. */
export const unescapeText = (v: string) => v.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

declare const TextDecoder: new () => { decode(bytes: Uint8Array): string };

/**
 * Unfolds on octets, since a fold may split a UTF-8 sequence (RFC 5545 3.1), then decodes. A string input was decoded
 * already, so a fold inside a character has broken it before this sees it: pass the bytes when that can happen.
 */
function unfold(input: string | Uint8Array): string {
  if (typeof input === 'string') return input.replace(/^﻿/, '').replace(/\r?\n[ \t]/g, '');
  const out = new Uint8Array(input.length);
  let n = 0;
  for (let i = 0; i < input.length; i++) {
    const b = input[i]!;
    if (b === 13 && input[i + 1] === 10 && (input[i + 2] === 32 || input[i + 2] === 9)) i += 2;
    else if (b === 10 && (input[i + 1] === 32 || input[i + 1] === 9)) i += 1;
    else out[n++] = b;
  }
  return new TextDecoder().decode(out.subarray(0, n));
}

interface Building {
  readonly name: string;
  readonly properties: string[];
  readonly components: Building[];
  id?: string;
  timezones?: IcsComponent[];
}

/**
 * The iCalendar objects in `input` (RFC 5545 3.4) and their VEVENT and VTODO components as records. Takes only what the
 * caller passes; nothing is fetched. A line no property can be read from stays in its component as written and is
 * listed in `unreadable`, so one such line does not cost the file. Throws SyntaxError for broken structure: BEGIN and
 * END that do not pair, content outside VCALENDAR, a VEVENT or VTODO without UID, or two records with one id.
 */
export function readIcs(input: string | Uint8Array): IcsFile {
  const calendars: Building[] = [];
  const records: Building[] = [];
  const unreadable: IcsUnreadable[] = [];
  const ids = new Set<string>();
  const stack: Building[] = [];
  unfold(input).split(/\r?\n/).forEach((line, i) => {
    if (line === '') return;
    const fail = (why: string): never => {
      throw new SyntaxError(`iCalendar line ${i + 1}: ${why}`);
    };
    const p = parseLine(line);
    const top = stack.at(-1);
    if (!p) {
      const component = top ?? fail('content outside VCALENDAR');
      component.properties.push(line);
      unreadable.push({ line: i + 1, text: line, name: /^[A-Za-z0-9-]+/.exec(line)?.[0].toUpperCase(), component });
    } else if (p.name === 'BEGIN') {
      const c: Building = { name: p.value.toUpperCase(), properties: [], components: [] };
      if (top) top.components.push(c);
      else if (c.name === 'VCALENDAR') calendars.push(c);
      else fail(`${c.name} outside VCALENDAR`);
      if (top?.name === 'VCALENDAR' && (c.name === 'VEVENT' || c.name === 'VTODO')) records.push(c);
      stack.push(c);
    } else if (p.name === 'END') {
      if (top?.name !== p.value.toUpperCase()) fail(`END:${p.value} does not close ${top?.name ?? 'anything'}`);
      stack.pop();
      if (records.at(-1) === top) {
        const id = idOf(top!) ?? fail(`${top!.name} without UID`);
        if (ids.has(id)) fail(`a second record with id ${id}`);
        ids.add(id);
        top!.id = id;
      }
    } else (top ?? fail('content outside VCALENDAR')).properties.push(line);
  });
  if (stack.length) throw new SyntaxError(`iCalendar: ${stack.at(-1)!.name} is not closed`);
  for (const cal of calendars) {
    const timezones = cal.components.filter((c) => c.name === 'VTIMEZONE');
    if (timezones.length) for (const c of cal.components) if (c.id !== undefined) c.timezones = timezones;
  }
  return { calendars, records: records as IcsRecord[], unreadable };
}
