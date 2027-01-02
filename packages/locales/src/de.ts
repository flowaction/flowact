import { formatMinute, formatWorkDuration, type BarInfo, type LinkInfo } from '@flowact/gantt';
import { fileDetail } from '@flowact/ui';
import type { CalculatedMessages, FormulaError } from '@flowact/grid';
import type { LanguagePack } from './en.ts';
import { relativeText } from './internal.ts';

type Minute = BarInfo['start'];

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
const rows = (count: number): string => counted(count, 'Zeile', 'Zeilen');
const cols = (count: number): string => counted(count, 'Spalte', 'Spalten');
const cells = (count: number): string => counted(count, 'Zelle', 'Zellen');
const minutesText = (count: number): string => counted(count, 'Minute', 'Minuten');
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const range = (from: string, to: string): string => `${from} bis ${to}`;
const refused = (list: readonly { readonly message: string }[]): string => (list.length ? `, ${list.length} abgelehnt: ${list[0]?.message}` : '');
const history = (kind: 'undo' | 'redo'): string => (kind === 'undo' ? 'Rückgängig gemacht' : 'Wiederholt');
const percent = (p: number): string => `${Math.round(p * 100)}\u00a0%`;
const time = (hours: number, minutes: number): string => `${hours} Std.${minutes ? ` ${minutes} Min.` : ''}`;
const decimal = new Intl.NumberFormat('de', { maximumFractionDigits: 2 });
const WHERE = { before: 'vor', after: 'nach' } as const;
const placed = (place: string, target: string): string => `${place === 'before' || place === 'after' ? WHERE[place] : 'in'} ${target}`;
const readOnly = (name: string): string => `${name}: schreibgeschützt`;
const cannotDrop = (name: string): string => `${name}: Ablegen hier nicht möglich`;
const edit = (name: string): string => `${name} bearbeiten`;

const UNITS = { day: 'Tag', week: 'Woche', month: 'Monat', quarter: 'Quartal', year: 'Jahr' } as const;
const SHARES = { 'percent-of-total': '% der Gesamtsumme', 'percent-of-row': '% der Zeilensumme', 'percent-of-column': '% der Spaltensumme', 'running-total-down': 'laufende Summe nach unten', 'running-total-across': 'laufende Summe nach rechts' } as const;
const AGGREGATES = { sum: 'Summe', avg: 'Mittelwert', min: 'Minimum', max: 'Maximum', count: 'Anzahl', countUnique: 'Eindeutige Anzahl' } as const;

const SPANS = { day: ['Tag', 'Tage', 'Tagen'], week: ['Woche', 'Wochen', 'Wochen'], month: ['Monat', 'Monate', 'Monaten'], quarter: ['Quartal', 'Quartale', 'Quartalen'], year: ['Jahr', 'Jahre', 'Jahren'] } as const;
const relativeDates = relativeText({
  near: {
    day: ['Gestern', 'Heute', 'Morgen'],
    week: ['Letzte Woche', 'Diese Woche', 'Nächste Woche'],
    month: ['Letzter Monat', 'Dieser Monat', 'Nächster Monat'],
    quarter: ['Letztes Quartal', 'Dieses Quartal', 'Nächstes Quartal'],
    year: ['Letztes Jahr', 'Dieses Jahr', 'Nächstes Jahr'],
  },
  last: (count, unit) => `Letzte ${count} ${SPANS[unit][1]}`,
  next: (count, unit) => `Nächste ${count} ${SPANS[unit][1]}`,
  ago: (count, unit) => `vor ${count} ${SPANS[unit][count === 1 ? 0 : 2]}`,
  ahead: (count, unit) => `in ${count} ${SPANS[unit][count === 1 ? 0 : 2]}`,
  span: (from, to) => `Zeitraum: ${from} bis ${to}`,
});

const FORMULA_ERRORS: Readonly<Record<FormulaError['kind'], (text: string) => string>> = {
  empty: () => 'Schreiben Sie eine Formel, zum Beispiel [Preis] * 2',
  syntax: (text) => text ? `„${text}“ passt hier nicht` : 'Die Formel ist noch nicht fertig',
  column: (text) => `Es gibt keine Spalte ${text}`,
  function: (text) => `Es gibt keine Funktion „${text}“`,
  arguments: (text) => `${text} hat zu wenige oder zu viele Werte`,
  cycle: (text) => `${text} wird aus dieser Spalte berechnet`,
  total: (text) => `„${text}“ geht nur in einer Pivot-Tabelle`,
  single: (text) => `${text} braucht eine Zusammenfassung, wie in sum(${text})`,
  size: () => 'Die Formel ist zu lang',
};
const calculated: CalculatedMessages = {
  addCalculated: 'Berechnete Spalte hinzufügen',
  editCalculated: 'Formel bearbeiten',
  removeCalculated: 'Berechnete Spalte entfernen',
  addCalculatedValue: 'Berechneten Wert hinzufügen',
  calculatedValues: 'Berechnete Werte',
  calculatedColumn: (formula) => `Berechnet: ${formula}`,
  formulaName: 'Bezeichnung',
  formula: 'Formel',
  formulaTotal: 'Gesamtwert',
  noTotal: 'Keiner',
  fromTotals: 'Formel aus den Gesamtwerten',
  suggestions: 'Spalten und Funktionen',
  saveFormula: 'Speichern',
  cancelFormula: 'Abbrechen',
  deleteFormula: 'Entfernen',
  firstRow: (value) => `Erste Zeile: ${value}`,
  formulaComplete: 'Die Formel ist vollständig',
  formulaError: ({ kind, from, text }) => `${FORMULA_ERRORS[kind](text)} (Zeichen ${from + 1})`,
  formulaFault: (fault, column) => (fault === 'column' ? `Keine Spalte „${column}“` : fault === 'cycle' ? 'Aus sich selbst berechnet' : 'Falsche Art von Wert'),
  calculatedSaved: (name) => `${name} gespeichert.`,
  calculatedRemoved: (name) => `${name} entfernt.`,
};

const grid: LanguagePack['grid'] = {
  ...calculated,
  bandMenu: (name) => `Menü der Spaltengruppe ${name}`,
  bandToggled: (name, collapsed, columns) => `${name} ${collapsed ? 'eingeklappt' : 'ausgeklappt'}, ${columns} ${columns === 1 ? 'Spalte' : 'Spalten'} sichtbar`,
  bandMoved: (name, place, target) => `${name} ${place === 'before' ? 'vor' : 'hinter'} ${target} verschoben`,
  bandNotMoved: (name, why, parent) => (why === 'parent' ? `${name} kann ${parent} nicht verlassen` : why === 'pinned' ? `${name} kann die fixierte Seite nicht verlassen` : `Auf dieser Seite von ${name} folgt keine Spalte mehr`),
  selectColumn: 'Auswählen',
  selectAll: 'Alle Zeilen auswählen',
  selectRow: 'Zeile auswählen',
  toggleRow: (collapsed) => (collapsed ? 'Erweitern' : 'Reduzieren'),
  total: 'Gesamt',
  sheet: 'Tabelle1',
  aggregate: (fn) => AGGREGATES[fn],
  groupRow: (label) => label,
  groupTotal: (group) => `${group} gesamt`,
  staleAggregates: 'nicht gespeicherte Änderungen noch nicht berücksichtigt',
  loading: 'Wird geladen…',
  loadError: (message) => `Zeilen konnten nicht geladen werden: ${message}`,
  retry: 'Erneut versuchen',
  checking: 'Wird geprüft…',
  notNumber: (text) => `„${text}“ ist keine Zahl`,
  notDate: (text) => `„${text}“ ist kein Datum im Format YYYY-MM-DD`,
  notDateTime: (text) => `„${text}“ ist weder ein Datum noch ein Datum mit Uhrzeit`,
  notDuration: (text) => `„${text}“ ist keine Dauer`,
  notOption: (text) => `„${text}“ steht nicht zur Auswahl`,
  writeFailed: reason,
  incomplete: 'Geben Sie einen vollständigen Wert ein',
  editDiscarded: (header) => `${header}: Änderung verworfen, die Zelle wird nicht mehr angezeigt`,
  editRefused: (header) => `${header}: Änderung verworfen, die Zelle kann nicht mehr geändert werden`,
  cellChanged: (header, value) => `${header} geändert: ${value || 'leer'}`,
  changedElsewhere: (header, value) => `${header} wurde an anderer Stelle geändert: ${value || 'leer'}. Beim Speichern wird dieser Wert durch Ihre Eingabe ersetzt`,
  changedWhileChecking: (header, value) => `${header} wurde während der Prüfung an anderer Stelle geändert: ${value || 'leer'}. Dieser Wert bleibt bestehen`,
  rowEditing: (name, count) => `${name} wird bearbeitet, ${cells(count)}. Tab wechselt zwischen den Zellen, Eingabetaste speichert, Esc bricht ab.`,
  rowInvalid: (list) => `Zeile nicht gespeichert. ${list.map((c) => `${c.header}: ${c.message}`).join('. ')}`,
  rowSaved: (count) => (count ? `${cells(count)} gespeichert` : 'Keine Änderungen'),
  rowCancelled: 'Bearbeitung der Zeile abgebrochen',
  saveRow: 'Zeile speichern',
  cancelRow: 'Bearbeitung der Zeile abbrechen',
  noneSelected: 'Keine Zellen ausgewählt',
  rangeSelected: (r, c) => `${rows(r)} mal ${cols(c)} ausgewählt`,
  rangesSelected: (ranges, count) => `${counted(ranges, 'Bereich', 'Bereiche')}, ${cells(count)} ausgewählt`,
  rowsSelected: (r) => `${rows(r)} ausgewählt`,
  selectionSummary: ({ cells: all, numbers, sum, average, min, max }, show) =>
    numbers ? `Anzahl ${numbers}${numbers < all ? ` von ${cells(all)}` : ''} · Summe ${show(sum)} · Mittelwert ${show(average!)} · Minimum ${show(min!)} · Maximum ${show(max!)}` : `${cells(all)}, keine Zahlen`,
  allSelected: (except) => (except ? `Alle Zeilen außer ${except} ausgewählt` : 'Alle Zeilen ausgewählt'),
  filled: (count, rejected = []) => `${cells(count)} ausgefüllt${refused(rejected)}`,
  cleared: (count, rejected = []) => `${cells(count)} geleert${refused(rejected)}`,
  fillMode: (r, c, rtl) =>
    `Ausfüllmodus, Quelle ${rows(r)} mal ${cols(c)}. Umschalt mit Pfeil nach unten oder ${rtl ? 'links' : 'rechts'} vergrößert den Bereich, Umschalt mit Pfeil nach oben oder ${rtl ? 'rechts' : 'links'} verkleinert ihn, Eingabetaste füllt aus, Esc bricht ab.`,
  fillTarget: (count, down, rtl) => (count ? `${down ? rows(count) : cols(count)} nach ${down ? 'unten' : rtl ? 'links' : 'rechts'} ausfüllen` : 'Nichts auszufüllen'),
  fillCancelled: 'Ausfüllen abgebrochen',
  pasteNeedsRange: 'Zum Einfügen ist ein einzelner rechteckiger Bereich erforderlich',
  pasted: (written, rejected, cutRows, cutCols) => {
    const cut = [...(cutRows ? [rows(cutRows)] : []), ...(cutCols ? [cols(cutCols)] : [])];
    return `${cells(written)} eingefügt${refused(rejected)}${cut.length ? `; aus Platzmangel ausgelassen: ${cut.join(' und ')}` : ''}`;
  },
  copyNeedsShape: 'Diese Bereiche können nicht zusammen kopiert werden: Sie müssen dieselben Zeilen oder dieselben Spalten umfassen',
  copied: (r, c) => `${rows(r)} mal ${cols(c)} kopiert`,
  cut: (count, rejected = []) => `${cells(count)} ausgeschnitten${refused(rejected)}`,
  history,
  cannotSort: (header) => `Der Server kann nicht nach ${header} sortieren`,
  maxSort: (max) => `Der Server sortiert nach höchstens ${cols(max)}`,
  noServerFilter: 'Kein Serverfilter',
  cannotFilter: (header) => `Der Server kann nicht nach ${header} filtern`,
  whereRefused: 'Dieser Filter wurde verworfen: Die Zeilen werden nicht danach gefiltert',
  rowsFound: (r) => `${rows(r)} gefunden`,
  found: (found, header, text) => (found ? `Treffer ${found.at} von ${found.count}, ${header}, ${text || 'leer'}` : 'Keine Treffer'),
  cannotSearch: 'In dieser Tabelle ist keine Suche möglich',
  numberColumn: 'Zeile',
  moveColumn: 'Verschieben',
  moveRow: (name) => `${name} verschieben`,
  moveUp: 'Nach oben',
  moveDown: 'Nach unten',
  moveOut: 'Eine Ebene höher stufen',
  moveIn: 'Der Zeile darüber unterordnen',
  rowsMoved: (r, place, target) => `${rows(r)} verschoben: ${placed(place, target)}`,
  moveSorted: 'Zeilen können nicht verschoben werden, solange die Tabelle sortiert ist. Heben Sie zuerst die Sortierung auf.',
  moveGrouped: 'Zeilen können nicht verschoben werden, solange die Tabelle gruppiert ist. Heben Sie zuerst die Gruppierung auf.',
  moveRefused: 'Die Zeile kann nicht dorthin verschoben werden',
  detailColumn: 'Details',
  editValue: edit,
  toggleDetail: (open, name) => `Details zu ${name} ${open ? 'einblenden' : 'ausblenden'}`,
  detailOf: (name) => `Details zu ${name}`,
  openNote: 'Notiz öffnen',
  noteOn: (header) => `Notiz zu ${header}`,
  editNote: 'Bearbeiten',
  deleteNote: 'Löschen',
  saveNote: 'Speichern',
  cancelNote: 'Abbrechen',
  sortPriority: (header, priority) => `${header}, Sortierpriorität ${priority}`,
  columnMenu: (header) => `Spaltenmenü für ${header}`,
  groupByColumn: 'Nach dieser Spalte gruppieren',
  groupByUnit: (unit) => `Nach ${UNITS[unit]} gruppieren`,
  ungroup: 'Gruppierung aufheben',
  rowsGrouped: (headers) => (headers.length ? `Gruppiert nach ${headers.join(', ')}` : 'Nicht gruppiert'),
  sortAscending: 'Aufsteigend sortieren',
  sortDescending: 'Absteigend sortieren',
  unsort: 'Sortierung aufheben',
  pinLeft: 'Links fixieren',
  pinRight: 'Rechts fixieren',
  unpin: 'Fixierung aufheben',
  moveLeft: 'Nach links',
  moveRight: 'Nach rechts',
  autosize: 'Breite automatisch anpassen',
  resizeWithKeyboard: 'Breite mit der Tastatur ändern',
  hideColumn: 'Spalte ausblenden',
  manageColumns: 'Spalten verwalten',
  columns: 'Spalten',
  filterValues: (header) => `Filterwerte für ${header}`,
  findValues: (header) => `Werte für ${header} suchen`,
  findPlaceholder: 'Suchen',
  selectValues: (found) => (found ? 'Alle gefundenen auswählen' : 'Alle auswählen'),
  valuesFound: (count) => (count ? `${count} ${count === 1 ? 'Wert' : 'Werte'} gefunden` : 'Keine Werte gefunden'),
  empty: '(leer)',
  filterOperator: (header) => `Filterbedingung für ${header}`,
  operator: (op) => ({ contains: 'enthält', notContains: 'enthält nicht', equals: 'gleich', notEquals: 'ungleich', startsWith: 'beginnt mit', endsWith: 'endet mit' })[op],
  compareNumber: (op) => ({ equals: 'Gleich', notEquals: 'Ungleich', greaterThan: 'Größer als', lessThan: 'Kleiner als' })[op],
  numberRange: 'Zwischen',
  isBlank: 'Ist leer',
  isNotBlank: 'Ist nicht leer',
  relativeDates,
  filterCondition: 'Nach Bedingung filtern',
  filter: (header) => `Filter für ${header}`,
  filterPlaceholder: 'Filtern',
  minimum: (header) => `Minimum für ${header}`,
  maximum: (header) => `Maximum für ${header}`,
  from: (header) => `${header} von`,
  to: (header) => `${header} bis`,
  dateRange: 'Zwischen',
  noDate: 'Ohne Datum',
  hasDate: 'Mit Datum',
  clearFilter: (header) => `Filter für ${header} zurücksetzen`,
  setFilter: (count) => (count === null ? 'Alle' : `${count} ausgewählt`),
  setFilterName: (header, summary) => `Filter für ${header}: ${summary}`,
  pivotWeek: (day) => `Woche vom ${day}`,
  pivotQuarter: (quarter, year) => `Q${quarter} ${year}`,
  pivotRange: range,
  pivotOutside: '(außerhalb)',
  pivotUnreadable: '(nicht lesbar)',
  pivotRowHeader: (headers) => headers.join(' / '),
  pivotCountUnique: 'Eindeutige Anzahl',
  pivotShare: (show) => SHARES[show],
  pivotTooLarge: (maxCells) => `Die Pivot-Tabelle hat mehr als ${maxCells} Zellen. Grenzen Sie den Filter ein oder wählen Sie eine größere Datumseinheit.`,
  pivotPartialData: 'Die Pivot-Tabelle benötigt alle Datensätze, es sind aber nur einige geladen. Der Server berechnet diese Pivot-Tabelle nicht.',
  pivotFailed: (error) => `Pivot-Tabelle konnte nicht geladen werden: ${reason(error)}`,
  pivotStale: 'Änderungen nach der Berechnung durch den Server sind in der Pivot-Tabelle nicht enthalten.',
  pivotOthers: 'Übrige',
  pivotKept: (header, count, pick, by) => `${header} (${pick === 'largest' ? 'größte' : 'kleinste'} ${count} nach ${by})`,
  pivotTotal: (counted) => `Gesamt (${counted === 'all' ? 'mit übrigen' : counted === 'none' ? 'ohne übrige' : 'ohne einen Teil der übrigen'})`,
  formatRange: (from, to) => (from === null ? `bis ${to}` : to === null ? `ab ${from}` : `von ${from} bis ${to}`),
  formatRank: (count, pick) => (count === 1 ? (pick === 'largest' ? 'der größte Wert' : 'der kleinste Wert') : `einer der ${count} ${pick === 'largest' ? 'größten' : 'kleinsten'} Werte`),
  formatAverage: (side) => (side === 'over' ? 'über dem Durchschnitt' : 'unter dem Durchschnitt'),
  formatScale: 'Farbstufe nach Wert',
  formatBar: 'Länge nach Wert',
  formatTone: (tone) => ({ danger: 'Kritisch', warning: 'Warnung', success: 'Gut', info: 'Hinweis', neutral: 'Neutral' })[tone],
  formatCell: (tone, rule) => (tone === null ? rule : `${tone}: ${rule}`),
  formatPlace: (percent) => `${percent} % des Wegs vom kleinsten zum größten Wert`,
  formatShare: (percent) => `${percent} % des größten Werts`,
  formatRules: 'Formatierungsregeln',
  formatRulesOf: (header) => `Formatierungsregeln für ${header}`,
  formatNoRules: 'Keine Regeln',
  formatNewRule: 'Neue Regel',
  formatKind: 'Zellen',
  formatKindName: (kind) => ({ match: 'Bedingung', largest: 'Größte Zahlen', smallest: 'Kleinste Zahlen', over: 'Über dem Durchschnitt', under: 'Unter dem Durchschnitt', scale: 'Farbstufe nach Wert', bar: 'Länge nach Wert' })[kind],
  formatCount: 'Anzahl',
  formatMeaning: 'Bedeutung',
  formatMeaningAt: (place) => ({ smallest: 'Bedeutung des kleinsten Werts', middle: 'Bedeutung der Mitte', largest: 'Bedeutung des größten Werts' })[place],
  formatNoTone: 'Keine',
  formatNoMiddle: 'Ohne Mitte',
  formatName: 'Bezeichnung (optional)',
  formatAdd: 'Regel hinzufügen',
  formatDone: 'Fertig',
  formatAct: (act, rule) => `${{ earlier: 'Früher anwenden', later: 'Später anwenden', delete: 'Regel löschen' }[act]}: ${rule}`,
  formatSaid: (act, rule, position, count) => (act === 'deleted' ? `Regel gelöscht: ${rule}. ${counted(count, 'Regel', 'Regeln')}.` : `Regel ${act === 'added' ? 'hinzugefügt' : 'verschoben'}: ${rule}. Regel ${position} von ${count}.`),
  formatRefused: (why, max) => (why === 'value' ? 'Geben Sie einen gesuchten Wert ein.' : why === 'count' ? `Geben Sie eine Zahl von 1 bis ${max} ein.` : `Eine Tabelle hat höchstens ${max} Regeln.`),
  viewFilter: (column, filter) => (filter === null ? `${column}: kein Filter` : `${column}: ${filter}`),
  viewConditions: (conditions) => (conditions === null ? 'Keine Bedingungen' : `Bedingungen: ${conditions}`),
  viewCondition: (column, filter, not) => (not ? `nicht (${column}: ${filter})` : `${column}: ${filter}`),
  viewJoined: (kind, conditions) => (conditions.length === 1 ? conditions[0]! : `(${conditions.join(kind === 'and' ? ' und ' : ' oder ')})`),
  viewSorted: (columns) => (columns.length ? `Sortiert nach ${columns.map(({ column, dir }) => `${column} ${dir === 'asc' ? 'aufsteigend' : 'absteigend'}`).join(', dann ')}` : 'Nicht sortiert'),
  viewGrouped: (columns) => (columns.length ? `Gruppiert nach ${columns.map(({ column, unit }) => (unit ? `${column} (${{ day: 'Tag', week: 'Woche', month: 'Monat', quarter: 'Quartal', year: 'Jahr' }[unit]})` : column)).join(', dann ')}` : 'Nicht gruppiert'),
  viewColumns: (act, columns) => `${act === 'hidden' ? 'Ausgeblendet' : 'Eingeblendet'}: ${columns.join(', ')}`,
  viewRule: (act, column, rule) => `${act === 'added' ? 'Formatregel' : 'Formatregel gelöscht'}: ${column}, ${rule}`,
  viewOther: (what) => ({ rules: 'Formatregeln in anderer Reihenfolge', layout: 'Spalten verschoben, fixiert oder in der Breite geändert', calculated: 'Berechnete Spalten geändert' })[what],
  viewRefused: (part, why, column) => {
    const name = { answer: 'die Antwort', sort: 'Sortierung', filters: 'Filter', where: 'Bedingungen', group: 'Gruppierung', columns: 'Spalten', formatRules: 'Formatregel' }[part];
    if (why === 'column') return `Es gibt keine Spalte „${column ?? ''}“`;
    if (why === 'value') return `Diesen Wert gibt es in ${column ?? ''} nicht`;
    if (why === 'many') return `Zu viele auf einmal: ${name}`;
    if (why === 'shape' || column === null) return `Nicht verstanden: ${name}`;
    return `${why === 'server' ? 'Vom Server nicht unterstützt' : 'Für diese Spalte nicht möglich'}: ${column}, ${name}`;
  },
};

const REST = { group: 'Als ein Element „Übrige“', hide: 'Ausgeblendet, in Gesamtwerten enthalten', drop: 'Auch nicht in Gesamtwerten enthalten' } as const;

const pivotPanel: LanguagePack['pivotPanel'] = {
  ...calculated,
  panel: 'Pivot-Einstellungen',
  zone: (zone) => ({ fields: 'Felder', rows: 'Zeilen', columns: 'Spalten', values: 'Werte' })[zone],
  toolbar: (zone) => `Aktionen für ${zone}`,
  moveUp: 'Nach oben',
  moveDown: 'Nach unten',
  settings: 'Einstellungen',
  remove: 'Entfernen',
  settingsOf: (item) => `Einstellungen für ${item}`,
  addTo: (zone) => `Zu „${zone}“ hinzufügen`,
  moveTo: (zone) => `Nach „${zone}“ verschieben`,
  groupBy: 'Gruppieren nach',
  unit: (unit) => UNITS[unit],
  summarizeBy: 'Zusammenfassen nach',
  aggregate: (fn) => AGGREGATES[fn],
  ownAggregate: 'Eigene Formel',
  showAs: 'Anzeigen als',
  share: (show) => (show === 'value' ? 'Wert' : SHARES[show]),
  shownAs: (item, share) => `${item} angezeigt als ${share}.`,
  dateLevel: (item, unit) => `${item} nach ${unit}`,
  rangesLevel: (item) => `${item} nach Zeitraum`,
  value: (item, fn) => `${item} (${fn})`,
  from: (item) => `${item} von`,
  to: (item) => `${item} bis`,
  relativeDates,
  filterOperator: grid.filterOperator,
  dateRange: grid.dateRange,
  added: (item, zone, position, count) => `${item} zu „${zone}“ hinzugefügt, ${position} von ${count}.`,
  moved: (item, zone, position, count) => `${item} nach „${zone}“ verschoben, ${position} von ${count}.`,
  reordered: (item, up, position, count) => `${item} nach ${up ? 'oben' : 'unten'} verschoben, ${position} von ${count}.`,
  removed: (item, zone) => `${item} aus „${zone}“ entfernt.`,
  grouped: (item, unit) => `${item} gruppiert nach ${unit}.`,
  summarized: (item, fn) => `${item} zusammengefasst nach ${fn}.`,
  topMembers: 'Elemente anzeigen',
  topCount: 'Anzahl',
  topBy: 'Rangfolge nach',
  topOthers: 'Übrige Elemente',
  topPick: (pick) => ({ all: 'Alle', largest: 'Größte', smallest: 'Kleinste' })[pick],
  topRest: (others) => REST[others],
  topLevel: (level, count, pick) => `${level}, ${pick === 'largest' ? 'größte' : 'kleinste'} ${count}`,
  topSet: (field, count, pick, by, others) => (count === null ? `${field}: alle Elemente angezeigt.` : `${field}: die ${pick === 'largest' ? 'größten' : 'kleinsten'} ${count} nach ${by}. Übrige Elemente: ${REST[others]}.`),
};

const JOINS = { and: 'alle', or: 'mindestens eine' } as const;

const filterPanel: LanguagePack['filterPanel'] = {
  ...grid,
  panel: 'Filter',
  group: (join, depth) => `Erfüllte Bedingungen: ${JOINS[join]}${depth === 1 ? '' : `, Gruppe auf Ebene ${depth}`}`,
  match: 'Erfüllte Bedingungen',
  join: (join) => JOINS[join],
  condition: (position, count) => `Bedingung ${position} von ${count}`,
  column: 'Spalte',
  compare: 'Vergleich',
  is: 'ist',
  isNot: 'ist nicht',
  values: (header) => `Werte für ${header}`,
  addCondition: 'Bedingung hinzufügen',
  addGroup: 'Gruppe hinzufügen',
  removeCondition: 'Bedingung entfernen',
  removeGroup: 'Gruppe entfernen',
  added: (item, position, count) => `${item} hinzugefügt, ${position} von ${count}.`,
  removed: (item) => `${item} entfernt.`,
  joined: (join) => `Erfüllte Bedingungen: ${join}.`,
  apply: 'Anwenden',
  applied: 'Filter angewendet.',
  noColumns: 'Keine Spalte kann auf diese Weise gefiltert werden',
  notEditable: 'kann hier nicht bearbeitet werden',
};

const columnPanel: LanguagePack['columnPanel'] = {
  ...grid,
  findColumn: 'Spalte suchen',
  columnsFound: (count) => (count === 0 ? 'Keine Spalte gefunden' : count === 1 ? '1 Spalte gefunden' : `${count} Spalten gefunden`),
  placeOf: (column) => `Position von ${column}`,
  pinnedSide: (side) => (side === 'left' ? 'Links fixiert' : 'Rechts fixiert'),
  showAllColumns: 'Alle einblenden',
  resetColumns: 'Zurücksetzen',
  columnShown: (column) => `${column} eingeblendet.`,
  columnHidden: (column) => `${column} ausgeblendet.`,
  columnMoved: (column, up, position, count) => `${column} nach ${up ? 'oben' : 'unten'} verschoben, ${position} von ${count}.`,
  columnPinned: (column, side) => (side ? `${column} ${side === 'left' ? 'links' : 'rechts'} fixiert.` : `Fixierung von ${column} aufgehoben.`),
  allColumnsShown: 'Alle Spalten eingeblendet.',
  columnsReset: 'Spalten zurückgesetzt.',
  lastColumn: (column) => `${column} bleibt: Eine Spalte muss sichtbar sein.`,
};

const refusals = {
  large: 'Diese Datei ist zu groß für den Import.',
  locked: 'Diese Datei hat ein Passwort. Speichern Sie eine Kopie ohne Passwort und wählen Sie diese.',
  kind: 'Das ist keine Excel-Datei (.xlsx) und keine CSV-Datei.',
  damaged: 'Diese Datei ist beschädigt und kann nicht gelesen werden.',
  empty: 'Diese Datei hat keine Zeilen.',
};

const fileImport: LanguagePack['fileImport'] = {
  required: 'Ein Wert ist nötig',
  number: (text) => `„${text}“ ist keine Zahl`,
  date: (text) => `„${text}“ ist kein Datum`,
  option: (text, options, more) => `„${text}“ ist keiner dieser Werte: ${options.join(', ')}${more ? ` und ${more} weitere` : ''}`,
  boolean: (text) => `„${text}“ ist weder Ja noch Nein`,
  reading: (text) => `„${text}“ lässt sich auf zwei Arten lesen`,
  cell: (text) => `Die Datei hat hier den Fehler ${text}`,
  refused: (why) => refusals[why],
};

const ambiguousTime = (zone: string): string => `Diese Uhrzeit kommt in ${zone} zweimal vor, und dieses Feld kann nur die frühere speichern`;
const shared: LanguagePack['timeEditor'] = {
  zone: (name, offset) => `${name} (UTC${offset})`,
  recordZone: (name, offset) => `Gespeichert in ${name} (UTC${offset})`,
  incomplete: 'Geben Sie einen vollständigen Wert ein',
  emptySegment: 'Leer',
  floating: 'Gleiche Uhrzeit in jeder Zeitzone',
  gap: (at) => `Wegen der Zeitumstellung übersprungen, wird als ${at} übernommen`,
  start: (label) => `${label}: Start`,
  end: (label) => `${label}: Ende`,
  endBeforeStart: 'Das Ende liegt vor dem Start',
  ambiguousTime,
  ambiguousDelete: (zone) => `Diese Uhrzeit kommt in ${zone} zweimal vor, und die Serie kann nur die frühere auslassen`,
  rangeDays: (days) => counted(days, 'Tag', 'Tage'),
  rangeTime: time,
  nonWorking: 'Arbeitsfreier Tag',
  workTotal: (hours, minutes, hoursPerDay) => `= ${time(hours, minutes)} Arbeitszeit bei ${decimal.format(hoursPerDay)} Std. pro Tag`,
  elapsed: 'Fortlaufende Zeit in Stunden und Minuten',
  elapsedTotal: (hours, minutes) => `= ${time(hours, minutes)} fortlaufende Zeit`,
  units: { w: 'W', d: 'T', h: 'h', m: 'min' },
  invalidWork: 'Geben Sie eine Dauer wie 1T 4h ein',
  invalidElapsed: 'Geben Sie Stunden und Minuten wie 12h 30min ein',
  tooLarge: 'Zu groß zum Speichern',
  tooEarly: 'Zu früh zum Speichern',
  pickTime: (label) => `Uhrzeit für ${label} auswählen`,
  hours: 'Stunden',
  minutes: 'Minuten',
  dayPeriod: 'Tageshälfte (AM/PM)',
  setTime: 'Uhrzeit übernehmen',
  shortcuts: (label) => `Schnellauswahl für ${label}`,
  pickDate: (label) => `Datum für ${label} auswählen`,
  pickRange: (label) => `Zeitraum für ${label} auswählen`,
  pickEnd: 'Start markiert. Wählen Sie das Enddatum aus',
  picked: (date) => `${date} ausgewählt`,
  pickedRange: (first, last) => `${range(first, last)} ausgewählt`,
  previousMonth: 'Vorheriger Monat',
  nextMonth: 'Nächster Monat',
  weekNumber: 'KW',
  week: (week) => `Kalenderwoche ${week}`,
  loading: 'Wird geladen',
  pickMonth: (month) => `${month} ganz auswählen`,
  pickYear: (year) => `${year} ganz auswählen`,
  showMonth: 'Monat',
  showYear: 'Jahr',
  clear: (label) => `${label} leeren`,
  repeat: 'Wiederholung',
  frequency: (freq) => (freq ? { YEARLY: 'Jährlich', MONTHLY: 'Monatlich', WEEKLY: 'Wöchentlich', DAILY: 'Täglich', HOURLY: 'Stündlich', MINUTELY: 'Jede Minute' }[freq] : 'Keine Wiederholung'),
  interval: (freq) => `Intervall in ${{ YEARLY: 'Jahren', MONTHLY: 'Monaten', WEEKLY: 'Wochen', DAILY: 'Tagen', HOURLY: 'Stunden', MINUTELY: 'Minuten' }[freq]}`,
  weekdays: 'Wochentage',
  weekday: (day) => ({ MO: 'Montag', TU: 'Dienstag', WE: 'Mittwoch', TH: 'Donnerstag', FR: 'Freitag', SA: 'Samstag', SU: 'Sonntag' })[day],
  month: 'Monat',
  monthName: (month) => ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][month - 1]!,
  repeatsOn: 'Wiederholen am',
  repeatsOnKind: (kind) => (kind === 'day' ? 'Tag des Monats' : 'Wochentag im Monat'),
  monthDay: 'Tag',
  occurrence: 'Welcher',
  ordinal: (nth) => ({ 1: 'Erster', 2: 'Zweiter', 3: 'Dritter', 4: 'Vierter', [-1]: 'Letzter' })[nth]!,
  weekdayOfMonth: 'Wochentag',
  noSuchDay: 'Diesen Tag gibt es in diesem Monat nicht',
  ends: 'Endet',
  ending: (kind) => ({ never: 'Nie', count: 'Nach einer bestimmten Anzahl', until: 'An einem Datum' })[kind],
  count: 'Anzahl der Termine',
  until: 'Letztes Datum',
  wholeNumber: 'Geben Sie eine ganze Zahl ab 1 ein',
  noWeekday: 'Wählen Sie mindestens einen Tag aus',
  untilBeforeStart: 'Das letzte Datum liegt vor dem Start',
  keptParts: (parts) => `Weitere Wiederholungsregeln (${parts}) bleiben unverändert`,
  exceptions: 'Ausgelassene Termine',
  exceptionDate: 'Auszulassendes Datum',
  addException: 'Datum auslassen',
  removeException: (date) => `${date} entfernen`,
  pickUntil: 'Letztes Datum auswählen',
  pickException: 'Auszulassendes Datum auswählen',
};

const LINKS = { FS: 'Ende-Start', SS: 'Start-Start', FF: 'Ende-Ende', SF: 'Start-Ende' } as const;
/** Up to three names, and how many more. */
const someOf = (names: readonly string[]): string => `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` und ${names.length - 3} weitere` : ''}`;
type ConstraintType = Parameters<LanguagePack['gantt']['constraintName']>[0];
const CONSTRAINTS: Readonly<Record<ConstraintType, string>> = {
  ASAP: 'so früh wie möglich',
  ALAP: 'so spät wie möglich',
  SNET: 'Start nicht früher als',
  SNLT: 'Start nicht später als',
  FNET: 'Ende nicht früher als',
  FNLT: 'Ende nicht später als',
  MSO: 'muss starten am',
  MFO: 'muss enden am',
};
const LENGTHS = { work: (m: number) => formatWorkDuration(m, 480, shared.units), clock: (m: number) => formatWorkDuration(m, 1440, shared.units) };
type Lengths = typeof LENGTHS;
const tasks = (count: number): string => counted(count, 'Vorgang', 'Vorgänge');
const dayOf = (t: Minute): string => formatMinute(t).slice(0, 10);
const startText = (b: BarInfo): string => (b.dateOnly ? dayOf(b.start) : formatMinute(b.start));
const endText = (b: BarInfo): string => (b.dateOnly ? dayOf((b.end - 1) as Minute) : formatMinute(b.end));
const dateText = (b: BarInfo, t: Minute, end = false): string => (b.dateOnly && t % 1440 === 0 ? dayOf((end ? t - 1 : t) as Minute) : formatMinute(t));
const datesText = (b: BarInfo): string => (b.single ? (b.single === 'end' ? `Ende ${endText(b)}` : `Start ${startText(b)}`) : b.kind === 'milestone' ? startText(b) : `Start ${startText(b)}, Ende ${endText(b)}`);
const lacks = (b: BarInfo): string => (b.single === 'end' ? 'Start' : 'Ende');
const lengthText = (b: Pick<BarInfo, 'duration' | 'elapsed'>, write: Lengths): string => (b.elapsed ? `${write.clock(b.duration)} fortlaufend` : write.work(b.duration));
const planText = (word: string, b: BarInfo, start: Minute | undefined, end: Minute | undefined): string =>
  start === undefined || end === undefined ? '' : `, ${word} ${b.kind === 'milestone' ? dateText(b, start) : range(dateText(b, start), dateText(b, end, true))}`;
const workText = (b: BarInfo, write: Lengths): string =>
  b.actualStart === undefined ? '' : `, gestartet ${dateText(b, b.actualStart)}${b.actualEnd !== undefined ? `, beendet ${dateText(b, b.actualEnd, true)}` : b.remaining === undefined ? '' : `, verbleibend ${write.work(b.remaining)}`}`;
/** All a bar says after its dates: its work, plans, deadline, constraints and state. */
const restText = (b: BarInfo, write: Lengths): string =>
  [
    workText(b, write),
    planText('Basisplan', b, b.baselineStart, b.baselineEnd),
    ...(b.baselines ?? []).slice(b.baselineStart === undefined ? 0 : 1).map((x) => planText(x.name === undefined ? 'Basisplan' : `Basisplan ${x.name}`, b, x.start, x.end)),
    planText('Alternativplan', b, b.alternativeStart, b.alternativeEnd),
    b.deadline === undefined ? '' : `, Stichtag ${dateText(b, b.deadline, true)}${b.late ? ', Stichtag überschritten' : ''}`,
    ...[b.constraint, b.secondConstraint].map((c) => (c && c.type !== 'ASAP' ? `, ${CONSTRAINTS[c.type]}${'date' in c ? ` ${dateText(b, c.date, c.type[0] === 'F' || c.type === 'MFO')}` : ''}` : '')),
    b.conflict ? ', Terminkonflikt' : '',
    b.inactive ? ', inaktiv' : '',
    b.manual ? ', manuell geplant' : '',
    b.critical ? ', kritisch' : '',
    b.unloaded?.length ? `, wartet auf ${b.unloaded.map((u) => `${u.name ?? String(u.id)}${u.start === undefined || u.end === undefined ? '' : ` ${range(formatMinute(u.start), formatMinute(u.end))}`}`).join(', ')}, nicht geladen` : '',
    b.selected ? ', ausgewählt' : '',
  ].join('');
const linkText = (l: LinkInfo, write: Lengths): string =>
  `${l.name} (${LINKS[l.type]}${l.lag ? `, Zeitabstand ${l.lagUnit === 'percent' ? `${l.lag}\u00a0%` : l.lagUnit === 'elapsed' ? `${write.clock(l.lag)} fortlaufend` : write.work(l.lag)}` : ''}${l.unscheduled ? ', nicht geplant' : ''})`;
const others = (count: number, done: boolean): string => (count ? `, ${count} ${count === 1 ? 'weiterer Vorgang' : 'weitere Vorgänge'} ${done ? 'verschoben' : count === 1 ? 'wird verschoben' : 'werden verschoben'}` : '');

const linkName = (a: string, b: string, t: keyof typeof LINKS): string => `${a} mit ${b}, ${LINKS[t]}`;
const linked = (a: string, b: string, t: keyof typeof LINKS): string => `Verknüpft: ${linkName(a, b, t)}`;
const linkSelected = (a: string, b: string, t: keyof typeof LINKS): string => `Verknüpfung von ${linkName(a, b, t)}. Entf löscht sie, Esc hebt die Auswahl auf.`;
const unlinked = (n: number, a: string, b: string, t: keyof typeof LINKS): string => (n > 1 ? `${n} Verknüpfungen gelöscht` : `Verknüpfung gelöscht: ${linkName(a, b, t)}`);

const gantt: LanguagePack['gantt'] = {
  timeline: 'Zeitachse',
  splitter: 'Größe von Tabelle und Zeitachse ändern',
  bar: (b, write = LENGTHS) =>
    b.single
      ? `${b.name}, ${b.kind === 'milestone' ? 'Meilenstein, ' : ''}${datesText(b)}, kein ${lacks(b)}${restText(b, write)}`
      : b.kind === 'milestone'
        ? `${b.name}, Meilenstein, ${startText(b)}${restText(b, write)}`
        : `${b.name}, ${b.kind === 'summary' ? 'Sammelvorgang, ' : ''}${datesText(b)}, Dauer ${lengthText(b, write)}${b.hidden ? `, ${write.clock(b.hidden)} nicht angezeigt` : ''}${b.segments ? `, ${counted(b.segments, 'Abschnitt', 'Abschnitte')}` : ''}${restText(b, write)}${b.rollup?.length ? `, enthält ${b.rollup.map((r) => `${r.name} ${r.start === r.end ? dateText(b, r.start) : range(dateText(b, r.start), dateText(b, r.end, true))}`).join(', ')}` : ''}`,
  segment: (s, write = LENGTHS) => `Abschnitt ${s.index} von ${s.count}, Start ${formatMinute(s.start)}, Ende ${formatMinute(s.end)}, Dauer ${lengthText(s, write)}`,
  links: (p, s, write = LENGTHS) => [p.length ? `Vorgänger: ${p.map((l) => linkText(l, write)).join(', ')}.` : '', s.length ? `Nachfolger: ${s.map((l) => linkText(l, write)).join(', ')}.` : ''].filter(Boolean).join(' '),
  affected: (n) => `${tasks(n)} ${n === 1 ? 'wird' : 'werden'} verschoben`,
  moveMode: (b) =>
    b.single
      ? `${b.name} wird verschoben, kein ${lacks(b)}. Pfeiltasten verschieben ${b.single === 'end' ? 'das Ende' : 'den Start'} um einen Schritt, Eingabetaste speichert, Esc bricht ab.`
      : `${b.name} wird verschoben. Pfeiltasten verschieben um einen Schritt, Umschalt mit Pfeiltasten ändert das Ende, Alt mit Pfeiltasten ändert den Start, Eingabetaste speichert, Esc bricht ab.`,
  editAt: (b, n, mode, write = LENGTHS) =>
    `${mode === 'resize-end' ? `Ende ${endText(b)}, Dauer ${lengthText(b, write)}` : mode === 'resize-start' ? `Start ${startText(b)}, Dauer ${lengthText(b, write)}` : datesText(b)}${others(n, false)}`,
  saved: (b, n) => `${b.name} gespeichert, ${datesText(b)}${others(n, true)}`,
  finishMoved: (before, after) => `Projektende von ${before} auf ${after}`,
  linked,
  linkSelected,
  loadSelected: (names) => `${tasks(names.length)}${names.length ? ': ' : ''}${names.slice(0, 5).join(', ')}${names.length > 5 ? ` und ${names.length - 5} weitere` : ''}`,
  unlinked,
  unlink: 'Verknüpfung löschen',
  legend: (part) =>
    ({
      task: 'Vorgang',
      critical: 'Kritischer Vorgang',
      summary: 'Sammelvorgang',
      milestone: 'Meilenstein',
      progress: 'Fortschritt',
      actual: 'Erledigte Arbeit',
      baseline: 'Basisplan',
      alternative: 'Alternativplan',
      slack: 'Pufferzeit',
      deadline: 'Stichtag',
      link: 'Verknüpfung',
      today: 'Heute',
      statusDate: 'Statusdatum',
      progressLine: 'Fortschrittslinie',
    })[part],
  cancelled: (name) => `Abgebrochen, ${name} unverändert`,
  linkMode: (source) => `Verknüpfen ab ${source}. Pfeil nach oben und unten wählen den Nachfolger, Pfeil nach links und rechts ändern den Typ, Eingabetaste speichert, Esc bricht ab.`,
  linkAt: linkName,
  statusDate: (at, project) => `Statusdatum${project === undefined ? '' : ` von ${project}`} ${formatMinute(at)}`,
  progressMode: (b, p) => `Fortschritt von ${b.name} wird geändert, ${percent(p)}. Pfeiltasten ändern ihn um 10\u00a0%, Umschalt mit Pfeiltasten um 1\u00a0%, Eingabetaste speichert, Esc bricht ab.`,
  progressAt: percent,
  progressSaved: (name, p) => `${name} gespeichert, Fortschritt ${percent(p)}`,
  moved: (name, place, target) => `${name} verschoben: ${placed(place, target)}`,
  copied: (count) => `${tasks(count)} kopiert`,
  cut: (count) => `${tasks(count)} ausgeschnitten. Einfügen verschiebt ${count === 1 ? 'ihn' : 'sie'}`,
  pasted: (count, links) => `${tasks(count)}${links ? ` und ${counted(links, 'Verknüpfung', 'Verknüpfungen')}` : ''} eingefügt`,
  pasteNothing: 'Nichts zum Einfügen vorhanden',
  history,
  zoom: (level) => `Zoomstufe ${level}`,
  cannotSplit: (name) => `Nicht geteilt: ${name} hat auf einer Seite dieses Zeitpunkts keine Arbeit`,
  alternativeShown: (n) => `Alternativplan eingeblendet, ${tasks(n)}`,
  alternativeCleared: 'Alternativplan ausgeblendet',
  recalculated: (n) => `Neu berechnet, ${n ? `${tasks(n)} geändert` : 'kein Vorgang geändert'}`,
  loadPanel: 'Ressourcenauslastung',
  load: (l, write = LENGTHS) => `${l.resource}, ${formatMinute(l.start)}, ${write.work(l.load)} von ${write.work(l.available)}${l.over ? ', überlastet' : ''}`,
  quarter: (quarter, year) => `Q${quarter} ${year}`,
  groupDates: (start, end, dateOnly) => range(dateOnly ? dayOf(start) : formatMinute(start), dateOnly ? dayOf((end - 1) as Minute) : formatMinute(end)),
  resourceColumn: 'Ressource',
  wbsColumn: 'PSP-Code',
  predecessorColumn: 'Vorgänger',
  durationColumn: 'Dauer',
  notDuration: (text) => `${text} ist keine Dauer wie 1T 4h`,
  notElapsed: (text) => `${text} ist fortlaufende Zeit, die bei diesem Vorgang nicht möglich ist`,
  baselineColumn: (side, name) => `${name === undefined ? '' : `${name}: `}Abweichung ${{ start: 'Start', end: 'Ende', duration: 'Dauer' }[side]}`,
  newTask: 'Neuer Vorgang',
  branchLoading: 'Teilvorgänge werden geladen',
  branchFailed: 'Teilvorgänge konnten nicht geladen werden',
  notPredecessor: (item, text, problem) => `Eintrag ${item}, ${text}: ${problem === 'task' ? 'kein Vorgang mit diesem Namen' : problem === 'type' ? 'der Typ ist nicht FS, SS, FF oder SF' : 'der Zeitabstand ist keine Dauer wie +1T oder -4h'}`,
  unknownResource: (name) => `Keine Ressource mit dem Namen ${name}`,
  notUnits: (text) => `${text} ist keine Zuordnung wie 50%`,
  units: shared.units,
  elapsed: 'f',
  refused(r, name) {
    const why = (): string => {
      switch (r.kind) {
        case 'duplicate':
          return 'Die Verknüpfung ist bereits vorhanden';
        case 'self':
          return 'Ein Vorgang kann nicht mit sich selbst verknüpft werden';
        case 'subtree':
          return 'Ein Vorgang kann nicht in seine eigenen Teilvorgänge verschoben werden';
        case 'cycle':
          return `Zirkuläre Verknüpfung ${[...(r.cycles[0]?.tasks ?? []), r.cycles[0]?.tasks[0]].filter((t) => t !== undefined).map(name).join(' > ')}`;
        case 'conflict':
          return `Konflikt mit ${r.conflicts.map((c) => name(c.task)).join(', ')}`;
        case 'end-before-start':
          return `Das Ende läge vor dem Start bei ${r.tasks.map(name).join(', ')}`;
        case 'no-working-time':
          return `Keine Arbeitszeit mehr bei ${r.tasks.map(name).join(', ')}`;
        case 'actual':
          return `Bereits gestartet oder beendet: ${r.tasks.map(name).join(', ')}`;
      }
    };
    return `Nicht gespeichert: ${why()}`;
  },
  readOnly,
  cannotDrop,
  overlap: (task, resource, start, end) => `Nicht gespeichert: ${task} würde sich bei ${resource} überschneiden, ${range(formatMinute(start), formatMinute(end))}`,
  conflictTitle: 'Terminkonflikt',
  conflictText: (task, c, to) => `Durch das Ablegen wird ${task} entgegen der Einschränkung „${upper(CONSTRAINTS[c.type])} ${formatMinute(c.date)}“ auf ${formatMinute(to)} verschoben.`,
  conflictCancel: 'Abbrechen',
  conflictRemove: (n) => (n === 1 ? 'Einschränkung entfernen' : `${n} Einschränkungen entfernen`),
  conflictMove: (n) => (n === 1 ? 'Einschränkung auf das neue Datum verschieben' : `${n} Einschränkungen auf die neuen Termine verschieben`),
  editTask: edit,
  save: 'Speichern',
  nameField: 'Name',
  datesField: 'Termine',
  progressField: 'Fortschritt (%)',
  constraintField: 'Einschränkung',
  noConstraint: 'Keine',
  constraintDate: 'Einschränkungstermin',
  secondConstraintField: 'Zweite Einschränkung',
  secondConstraintDate: 'Zweiter Einschränkungstermin',
  constraintName: (type) => upper(CONSTRAINTS[type]),
  editSaved: (name, n) => `${name} gespeichert${others(n, true)}`,
  generalSection: 'Allgemein',
  assignmentSection: 'Zuordnungen',
  linkSection: 'Abhängigkeiten',
  calendarSection: 'Kalender und Einschränkungen',
  unitsField: 'Einheiten (%)',
  workField: 'Arbeit',
  totalWork: 'Gesamtarbeit',
  taskField: 'Vorgang',
  linkTypeField: 'Typ',
  lagField: 'Zeitabstand',
  linkTypeName: (type) => LINKS[type],
  successorField: 'Nachfolger',
  addAssignment: 'Ressource hinzufügen',
  addPredecessor: 'Vorgänger hinzufügen',
  addSuccessor: 'Nachfolger hinzufügen',
  removeRow: (name) => `${name} entfernen`,
  calendarField: 'Kalender',
  ownCalendarNone: 'Standardkalender',
  calendarName: (key) => key,
  saveEffect: ({ dates, finish, moves, writes }) =>
    [dates && `Nach dem Speichern: Anfang ${dates.start}, Ende ${dates.end}.`, moves.length > 0 && `Verschiebt ${someOf(moves)}.`, finish && `Verschiebt das Projektende von ${finish.before} auf ${finish.after}.`, writes.length > 0 && `Ändert die Verknüpfungen von ${someOf(writes)}.`].filter(Boolean).join(' '),
  notHours: (text) => `${text} ist keine Stundenangabe wie 4 oder 4h 30m`,
  planChange: (kind) => ({ added: 'Hinzugefügt', removed: 'Entfernt', moved: 'Verschoben', changed: 'Geändert' })[kind],
  planColumn: (column) => ({ change: 'Änderung', before: 'Vorher', after: 'Nachher' })[column],
  planField: (field) =>
    ({ name: 'Name', kind: 'Art', parent: 'Sammelvorgang', dates: 'Termine', duration: 'Dauer', segments: 'Segmente', progress: 'Fortschritt', constraint: 'Einschränkung', secondConstraint: 'Zweite Einschränkung', calendar: 'Kalender', deadline: 'Stichtag', manual: 'Manuell geplant', active: 'Aktiv', actualStart: 'Tatsächlicher Anfang', actualEnd: 'Tatsächliches Ende', remaining: 'Verbleibende Arbeit', work: 'Arbeit', fixed: 'Fester Wert', projectKey: 'Projekt', predecessors: 'Vorgänger', assignments: 'Ressource' })[field],
  planFlag: (on) => (on ? 'Ja' : 'Nein'),
  planRestored: (count, moved, left) => `${count ? `${tasks(count)} wiederhergestellt` : 'Nichts wiederhergestellt'}${others(moved, true)}${left ? `, ${left} ${left === 1 ? 'Angabe' : 'Angaben'} nicht wiederherstellbar` : ''}`,
  planLeft: ({ kind, task, other, fields }) =>
    ({
      link: `${task}: keine Verknüpfung von ${other}, der Vorgang fehlt`,
      assignment: `${task}: nicht ${other} zugeordnet, die Ressource fehlt`,
      parent: `${task}: kein Sammelvorgang, weil ${other} fehlt`,
      loop: `${task}: nicht nach ${other} verschoben, weil das ein eigener Teilvorgang ist`,
      children: `${task}: nicht entfernt, weil Teilvorgänge bleiben`,
      locked: `${task} ist schreibgeschützt`,
      schedule: `${task}: die automatische Planung ergab andere Werte: ${fields?.join(', ')}`,
    })[kind],
  levelReason: (reason, task) =>
    `${task} ${{
      started: 'hat begonnen',
      pinned: 'hat ein festes Datum',
      split: 'ist geteilt',
      early: 'beginnt vor dem abgeglichenen Zeitraum',
      capacity: 'braucht mehr, als im abgeglichenen Zeitraum je verfügbar ist',
      slack: 'hat nicht genug Puffer für einen freien Platz',
      schedule: 'würde auf einem freien Platz eine Einschränkung verletzen',
      range: 'findet im abgeglichenen Zeitraum keinen freien Platz',
      pushed: 'endet jetzt nach dem abgeglichenen Zeitraum',
    }[reason]}`,
  totals: 'Summen',
  total: (t) => `${t.label}, ${t.from}${t.to ? ` bis ${t.to}` : ''}${t.value && `: ${t.value}`}${t.need ? ` von ${t.need}` : ''}${t.short ? `, ${t.short} fehlen` : ''}`,
  totalFrom: 'Von',
  totalTo: 'Bis',
  totalNeed: (label) => `${label}, Bedarf`,
  shownRange: 'Angezeigter Bereich',
  shown: (from, to) => `${from} bis ${to}`,
  zoomIn: 'Vergrößern',
  zoomOut: 'Verkleinern',
  jumpTo: (name, from) => `Zu ${name}, ${from}`,
  jumped: (name, from, to) => `${name}, ${from} bis ${to}, sichtbar`,
};

type View = Parameters<LanguagePack['scheduler']['view']>[0];
const VIEWS: Readonly<Record<View, string>> = {
  day: 'Tag',
  week: 'Woche',
  'week-agenda': 'Wochenagenda',
  'month-list': 'Monatsliste',
  'day-timeline': 'Tageszeitachse',
  month: 'Monat',
  year: 'Jahr',
  agenda: 'Agenda',
  grid: 'Tabelle',
  'resource-day': 'Ressourcen: Tag',
  'resource-week': 'Ressourcen: Woche',
  'resource-two-weeks': 'Ressourcen: 2 Wochen',
  'resource-month': 'Ressourcen: Monat',
  'resource-period': 'Ressourcen: Zeitraum',
  units: 'Ressourcenspalten',
  'units-period': 'Ressourcen je Tag',
  period: 'Zeitraum',
};
const PREVIOUS = { day: 'Vorheriger Tag', week: 'Vorherige Woche', month: 'Vorheriger Monat', quarter: 'Vorheriges Quartal', year: 'Vorheriges Jahr', period: 'Vorheriger Zeitraum' } as const;
const NEXT = { day: 'Nächster Tag', week: 'Nächste Woche', month: 'Nächster Monat', quarter: 'Nächstes Quartal', year: 'Nächstes Jahr', period: 'Nächster Zeitraum' } as const;
/** The button that moves `view` by its length: `some` is the word before a number of days or weeks. */
const stepText = (view: View, days: number, names: Readonly<Record<keyof typeof NEXT, string>>, some: string): string => {
  if (view === 'agenda') return days === 1 ? names.day : `${some} ${days} Tage`;
  if (view === 'resource-two-weeks') return `${some} 2 Wochen`;
  return names[view === 'units' ? 'day' : view === 'grid' ? 'month' : view === 'day-timeline' ? 'week' : (view.replace(/resource-|units-|-agenda|-list/, '') as keyof typeof NEXT)];
};
const nth = (n: number): string => (n === -1 ? 'letzten' : n === -2 ? 'vorletzten' : n < 0 ? `${-n}.-letzten` : `${n}.`);
const events = (count: number): string => counted(count, 'Termin', 'Termine');
const moreEvents = (count: number): string => `${count} ${count === 1 ? 'weiterer Termin' : 'weitere Termine'}`;
const SHIFT = ', mit Umschalt ändern sie das Ende';
const EVENT_KEYS = 'F2 bearbeitet ihn, Entf löscht ihn.';
const at = (resource: string | undefined): string => (resource === undefined ? '' : `${resource}, `);

const scheduler: LanguagePack['scheduler'] = {
  scheduler: 'Terminplaner',
  viewGroup: 'Ansicht',
  groups: 'Gruppen',
  readOnlyGroup: 'schreibgeschützt',
  readOnly,
  cannotDrop,
  repeating: (title) => `${title} ist eine Terminserie. Ändern Sie die Zeiten in einer Kalenderansicht`,
  today: 'Heute',
  view: (view) => VIEWS[view],
  previous: (view, days) => stepText(view, days, PREVIOUS, 'Vorherige'),
  next: (view, days) => stepText(view, days, NEXT, 'Nächste'),
  weeks: (count, part) => (part === 'previous' ? (count === 1 ? 'Vorherige Woche' : `Vorherige ${count} Wochen`) : part === 'next' ? (count === 1 ? 'Nächste Woche' : `Nächste ${count} Wochen`) : count === 1 ? '1 Woche' : `${count} Wochen`),
  weeksEdge: (side, count, title, when) => `${side === 'start' ? 'Anfang' : 'Ende'} der Ansicht ${count === 1 ? '1 Woche' : `${count} Wochen`}. ${title}, ${when}`,
  viewShown: (view, title) => `Ansicht ${VIEWS[view]}, ${title}`,
  help(layout, snap, create) {
    const by = minutesText(snap);
    const slot = (arrows: string): string => `Esc auf einem Termin wechselt zu seinem Zeitfenster. Dort führen ${arrows}${create ? ', Eingabetaste erstellt einen neuen Termin' : ''}, und E oder Umschalt+E wechselt zum nächsten oder vorherigen Termin.`;
    const pick = (moves: string): string => `Leertaste auf einem Termin wählt ihn aus, Eingabetaste nimmt ihn zum Verschieben auf: ${moves}. ${EVENT_KEYS}`;
    switch (layout) {
      case 'time':
        return `Pfeiltasten wechseln zwischen Terminen, auch zu anderen Tagen und in die Zeile für ganztägige Termine. Leertaste auf einem Termin wählt ihn aus, Eingabetaste nimmt ihn zum Verschieben auf. ${EVENT_KEYS} ${slot(`Pfeiltasten um ${by} oder einen Tag weiter`)}`;
      case 'month':
        return `Pfeiltasten wechseln zwischen Tagen oder zwischen den Terminen eines Tages und über Tage hinweg, Pos1 und Ende zum ersten und letzten Termin des Tages. Leertaste auf einem Termin wählt ihn aus, Eingabetaste nimmt ihn zum Verschieben auf. ${EVENT_KEYS} Beim Verschieben ändert Umschalt mit einer Pfeiltaste das Ende. Esc auf einem Termin wechselt zu seinem Tag. Dort wechselt E oder Umschalt+E zum nächsten oder vorherigen Termin${create ? ', und Eingabetaste erstellt einen neuen Termin' : ''}.`;
      case 'year':
        return 'Pfeiltasten wechseln zwischen Tagen, Bild auf und Bild ab zwischen Monaten. Eingabetaste oder Leertaste auf einem Tag listet seine Termine auf.';
      case 'timeline':
        return `Pfeil nach links und rechts wechseln zwischen den Terminen einer Ressource, Pfeil nach oben und unten zum nächstgelegenen Termin einer anderen Ressource. ${pick('Pfeil nach links und rechts verschieben ihn zeitlich, mit Umschalt ändern sie sein Ende, Pfeil nach oben und unten verschieben ihn zu einer anderen Ressource')} ${slot('Pfeiltasten um einen Schritt oder eine Ressource weiter')}`;
      case 'units':
        return `Pfeil nach oben und unten wechseln zwischen den Terminen einer Ressource und in die Zeile für ganztägige Termine, Pfeil nach links und rechts zum nächstgelegenen Termin einer anderen Ressource. ${pick(`Pfeil nach oben und unten verschieben ihn um ${by}, mit Umschalt ändern sie sein Ende, Pfeil nach links und rechts verschieben ihn zu einer anderen Ressource`)} ${slot(`Pfeil nach oben und unten um ${by} weiter und Pfeil nach links und rechts zu einer anderen Ressource`)}`;
      case 'units-period':
        return `Jede Spalte ist eine Ressource an einem Tag. Pfeil nach oben und unten wechseln zwischen den Terminen einer Spalte und in die Zeile für ganztägige Termine, Pfeil nach links und rechts zum nächstgelegenen Termin einer anderen Spalte, mit Strg oder Cmd zur gleichen Spalte des nächsten Tages oder der nächsten Ressource. ${pick(`Pfeil nach oben und unten verschieben ihn um ${by}, mit Umschalt ändern sie sein Ende, Pfeil nach links und rechts verschieben ihn in eine andere Spalte`)} ${slot(`Pfeil nach oben und unten um ${by} weiter und Pfeil nach links und rechts zu einer anderen Spalte`)}`;
      case 'day-timeline':
        return `Pfeil nach links und rechts wechseln zwischen den Terminen eines Tages, Pfeil nach oben und unten zum nächstgelegenen Termin eines anderen Tages. ${pick(`Pfeil nach links und rechts verschieben ihn um ${by}, mit Umschalt ändern sie sein Ende, Pfeil nach oben und unten verschieben ihn um einen Tag`)} ${slot(`Pfeil nach links und rechts um ${by} und Pfeil nach oben und unten um einen Tag weiter`)}`;
      case 'agenda':
        return 'Pfeil nach oben und unten wechseln zwischen Terminen. Leertaste wählt einen Termin aus, Eingabetaste oder F2 bearbeitet ihn, Entf löscht ihn.';
    }
  },
  time: 'Uhrzeit',
  times: 'Uhrzeiten',
  allDay: 'Ganztägig',
  period: range,
  allDayPeriod: (days) => `${days}, ganztägig`,
  selected: 'ausgewählt',
  slot: (when, resource) => `Zeitfenster, ${at(resource)}${when}`,
  total: (when, total) => `${when}, gesamt ${total}`,
  folded: (resource, collapsed, count) => `${resource} ${collapsed ? 'reduziert' : 'erweitert'}, ${counted(count, 'Ressource', 'Ressourcen')}`,
  foldKeys: 'Minus reduziert die Gruppe der Zeile, Plus erweitert sie.',
  more: (count) => `+${count} weitere`,
  moreEvents: (count, when) => `+${moreEvents(count)}, ${when}`,
  moreOnDay: (count, day) => `${moreEvents(count)} am ${day}`,
  yearDay: (day, count) => `${day}, ${events(count)}`,
  monthListKeys: 'Pfeiltasten wählen einen Tag, Pos1 und Ende den ersten und letzten Tag seiner Woche, Bild auf und Bild ab denselben Tag eines anderen Monats. Eingabetaste wechselt zu den Terminen des Tages, Esc zurück.',
  monthScrollKeys: 'Bild auf und Bild ab gehen zum selben Tag eines anderen Monats. Die Wochen gehen ohne Ende weiter.',
  noEvents: 'Keine Termine',
  until: (end) => `Bis ${end}`,
  continues: (day, before, after) => `Abschnitt ${day}, ${before && after ? 'Fortsetzung vom Vortag, geht am Folgetag weiter' : before ? 'Fortsetzung vom Vortag' : 'geht am Folgetag weiter'}`,
  ends: (day) => `Endet am ${day}`,
  unassigned: 'Nicht zugewiesen',
  resource: 'Ressource',
  repeats(r) {
    if (!r) return 'wiederholt sich';
    const [one, many] = ({ YEARLY: ['jährlich', 'Jahre'], MONTHLY: ['monatlich', 'Monate'], WEEKLY: ['wöchentlich', 'Wochen'], DAILY: ['täglich', 'Tage'], HOURLY: ['stündlich', 'Stunden'], MINUTELY: ['jede Minute', 'Minuten'] } as const)[r.freq];
    const days = r.days.length ? ` am ${r.days.map((d) => (d.nth === undefined ? d.name : `${nth(d.nth)} ${d.name}`)).join(', ')}` : '';
    const dates = r.monthDays.length ? ` am ${r.monthDays.map((d) => (d < 0 ? `${nth(d)} Tag` : `${d}.`)).join(', ')}` : '';
    return `wiederholt sich ${r.interval === 1 ? one : `alle ${r.interval} ${many}`}${days}${dates}${r.count !== undefined ? `, ${r.count}-mal` : r.until !== undefined ? `, bis ${r.until}` : ''}`;
  },
  newEvent: 'Neuer Termin',
  keys(k) {
    const shift = k.resize ? SHIFT : '';
    const by = minutesText(k.snap);
    const sideways = 'Pfeil nach links und rechts verschieben';
    const upright = 'Pfeil nach oben und unten verschieben';
    if (k.units) {
      const across = k.rows ? `${sideways} ${k.columns ? 'zur nächsten Spalte, mit Strg oder Cmd zur gleichen Spalte des nächsten Tages oder der nächsten Ressource' : 'zu einer anderen Ressource'}` : '';
      if (k.layout !== 'time') return across || 'Verschieben mit Pfeiltasten nicht möglich';
      return `${upright} um ${by}${shift}${across ? `, ${across}` : ''}`;
    }
    if (k.days) return k.layout === 'time' ? `${sideways} um ${by}${shift}, ${upright} um einen Tag` : `Pfeiltasten verschieben um einen Tag${shift}`;
    if (k.lane) return `${sideways} um ${k.layout === 'time' ? by : 'einen Tag'}${shift}${k.rows ? `, ${upright} zu einer anderen Ressource` : ''}`;
    if (k.layout === 'time') return `${upright} um ${by}${shift}, ${sideways} um einen Tag`;
    return k.layout === 'month' ? `Pfeiltasten verschieben um einen Tag oder eine Woche${shift}` : `${sideways} um einen Tag${shift}`;
  },
  moving: (title, keys) => `Verschieben: ${title}. ${keys}. Eingabetaste legt ab, Esc bricht ab.`,
  creating: (when, keys, resource) => `Neuer Termin, ${at(resource)}${when}. ${keys}. Eingabetaste erstellt ihn, Esc bricht ab.`,
  edge: (side, view, title, when) => `${side === 'start' ? 'Anfang' : 'Ende'} der Ansicht ${VIEWS[view]}. ${title}, ${when}`,
  createCancelled: 'Erstellen abgebrochen',
  moveCancelled: 'Verschieben abgebrochen',
  keepsResources: (title) => `${title} ist eine Terminserie und behält daher ihre Ressourcen`,
  created: (when, resource, denied) => `Termin erstellt, ${at(resource)}${when}${denied === undefined ? '' : `, nicht zugewiesen: ${denied}`}`,
  moved: (title, when, resource) => `${title} verschoben: ${at(resource)}${when}`,
  copied: (count) => `${events(count)} kopiert`,
  pasted: (count) => `${events(count)} eingefügt`,
  pasteNothing: 'Nichts zum Einfügen vorhanden',
  group: (title, count) => `${title} und ${count} ${count === 1 ? 'weiterer' : 'weitere'}`,
  notMoved: (title, resource) => `Nicht verschoben: ${title}, nicht möglich bei ${resource}`,
  overlap: (title, resource, when) => `Nicht verschoben: ${title}, Überschneidung bei ${resource}, ${when}`,
  blocked: (when) => `Nicht verfügbar: ${when} ist gesperrt`,
  refused: (title) => `Nicht gespeichert: Die Änderung an ${title} wurde abgelehnt`,
  recurring: (action) => (action === 'edit' ? 'Terminserie bearbeiten' : 'Terminserie löschen'),
  scopePrompt: (action, title) => (action === 'edit' ? `Änderung an ${title} anwenden auf:` : `${title} löschen:`),
  scope: (scope) => ({ this: 'Nur diesen Termin', following: 'Diesen und alle folgenden Termine', all: 'Alle Termine' })[scope],
  scopeRefused: (label) => `„${label}“ ist nicht möglich: Die Wiederholungsregel kann diese Verschiebung nicht abbilden, zum Beispiel den zweiten Dienstag um einen Tag verschoben. Wählen Sie eine andere Option oder brechen Sie ab.`,
  rdateRefused: (label) => `„${label}“ ist nicht möglich: Die Serie enthält auch zusätzliche Termine, die diese Option nicht ändern kann. Wählen Sie eine andere Option oder brechen Sie ab.`,
  exceptionsLost: (label, n) => `„${label}“ entfernt ${n === 1 ? 'einen einzeln geänderten Termin, den' : `${n} einzeln geänderte Termine, die`} die neue Regel nicht mehr enthält. Wählen Sie die Option noch einmal, um fortzufahren.`,
  editEvent: edit,
  saved: (title) => `${title} gespeichert`,
  deleted: (title) => `${title} gelöscht`,
  delete: 'Löschen',
  cancel: 'Abbrechen',
  save: 'Speichern',
  loading: 'Termine werden geladen…',
  loadError: (message) => `Termine konnten nicht geladen werden: ${message}`,
  retry: 'Erneut versuchen',
  titleField: 'Titel',
  startField: 'Start',
  endField: 'Ende',
  dateField: 'Datum',
  timeField: 'Uhrzeit',
  allDayField: 'Ganztägig',
  resourceField: 'Ressource',
  memberField: 'Kalender',
  recurrenceField: 'Wiederholungsregel',
  buffers: (before, after) => [before && `${minutesText(before)} davor`, after && `${minutesText(after)} danach`].filter(Boolean).join(', '),
  bufferBeforeField: 'Minuten davor',
  bufferAfterField: 'Minuten danach',
  zoneField: 'Zeitzone',
  links: (before, after) => [before.length ? `Vorgänger: ${before.join(', ')}` : '', after.length ? `Nachfolger: ${after.join(', ')}` : ''].filter(Boolean).join(', '),
  linkKeys: 'L auf einem Termin verknüpft ihn mit einem anderen, K wählt seine nächste Verknüpfung.',
  linkMode: (source) => `Verknüpfen ab ${source}. Pfeil nach oben und unten wählen den nachfolgenden Termin, Bild auf und Bild ab einen in einer anderen Zeile, Pfeil nach links und rechts ändern den Typ, Eingabetaste speichert, Esc bricht ab.`,
  linkAt: linkName,
  linkRefused: (why, a, b, circle) =>
    `Nicht verknüpft: ${why === 'self' ? 'Ein Termin kann nicht mit sich selbst verknüpft werden' : why === 'duplicate' ? `${a} ist bereits so mit ${b} verknüpft` : why === 'cycle' ? `Die Verknüpfungen würden einen Kreis bilden: ${circle.join(', ')}` : `${a} kann nicht mit ${b} verknüpft werden`}`,
  linkCancelled: 'Verknüpfen abgebrochen',
  linked,
  linkSelected,
  unlinked,
  unlink: 'Verknüpfung löschen',
};

const cards = (count: number): string => counted(count, 'Karte', 'Karten');

const kanban: LanguagePack['kanban'] = {
  board: 'Kanban-Board',
  help: (editable, related) =>
    `Leertaste nimmt die Karte oder die ausgewählten Karten auf, Pfeiltasten verschieben sie, Leertaste legt ab, Esc bricht ab. Strg+Leertaste wählt aus.${editable ? ' Eingabetaste bearbeitet die Karte.' : ''}${related ? ' R wechselt zur nächsten zugehörigen Karte, Umschalt+R zur vorherigen.' : ''}`,
  selected: 'ausgewählt',
  dropPosition: 'Ablageposition',
  card: 'Karte',
  wip: (state, inLane) => `${{ at: 'Limit erreicht', over: 'Limit überschritten', blocked: 'gesperrt' }[state]}${inLane ? ' in einer Swimlane' : ''}`,
  column: (label, count, limit, state) => `${label}, ${limit === null ? cards(count) : `${count} von ${cards(limit)}`}${state && `, ${state}`}`,
  lane: (label, count) => `${label}, ${cards(count)}`,
  toggleColumn: (collapsed, label) => `Spalte ${label} ${collapsed ? 'erweitern' : 'reduzieren'}`,
  toggleLane: (collapsed, label) => `Swimlane ${label} ${collapsed ? 'erweitern' : 'reduzieren'}`,
  cell: (name, shown, count, limit, state) =>
    `${name}, ${shown < count ? `${shown} von ${cards(count)} angezeigt${limit === null ? '' : `, Limit ${limit}`}` : limit === null ? cards(count) : `${count} von ${cards(limit)}`}${state && `, ${state}`}`,
  position: (name, index, of) => `${name}, Position ${index} von ${of}.`,
  refused(r, place) {
    switch (r.kind) {
      case 'wip':
        return `Limit für ${place}: ${cards(r.limit)}; nach dem Verschieben wären es ${r.count}.`;
      case 'unknown-column':
        return `${String(r.column)} ist keine Spalte, in die Karten verschoben werden können.`;
      case 'unknown-lane':
        return `${String(r.lane)} ist keine Swimlane, in die Karten verschoben werden können.`;
      case 'unknown-card':
        return 'Eine verschobene Karte ist nicht mehr vorhanden.';
      case 'stale':
        return 'Das Board wurde während des Verschiebens geändert. Versuchen Sie es erneut.';
      case 'not-allowed':
        return 'Diese Karte kann hier nicht abgelegt werden.';
    }
  },
  dropBlocked: (why) => `Ablegen hier nicht möglich. ${why}`,
  readOnly,
  cards,
  pickedUp: (name, position) => `${name} aufgenommen. ${position} Pfeiltasten verschieben, Leertaste legt ab, Esc bricht ab.`,
  dropped: (name, position) => `${name} abgelegt: ${position}`,
  notMoved: (name, position) => `${name} nicht verschoben: weiterhin ${position}`,
  cannotMove: (name, why) => `${name}: Verschieben nicht möglich. ${why}`,
  writeFailed: reason,
  moveCancelled: 'Verschieben abgebrochen.',
  sorted: 'Das Board ist sortiert: Innerhalb einer Zelle behalten die Karten die Sortierreihenfolge bei.',
  history,
  selection: (selected, count) => `${selected ? 'Ausgewählt' : 'Nicht ausgewählt'}, insgesamt ${count} ausgewählt.`,
  editCard: edit,
  related: (count) => `${count} ${count === 1 ? 'zugehörige Karte' : 'zugehörige Karten'}`,
  relatedCard: (index, of) => `Zugehörige Karte ${index} von ${of}.`,
  noRelated: 'Keine zugehörigen Karten angezeigt.',
  addRelation: 'Zugehörige Karte hinzufügen',
  relation: (name, kind) => (kind === undefined ? name : `${name} (${kind})`),
  missingCard: (id) => `Fehlende Karte ${String(id)}`,
  removeRelation: (relation) => `${relation} entfernen`,
  relationChanged: (added, relation) => `${relation} ${added ? 'hinzugefügt' : 'entfernt'}.`,
  editDiscarded: 'Änderung verworfen: Die Karte wurde entfernt.',
  overdue: 'Überfällig',
  cancel: 'Abbrechen',
  save: 'Speichern',
  columnKeys: 'Strg+Umschalt+Pfeil nach links und Strg+Umschalt+Pfeil nach rechts verschieben die Spalte, F2 benennt sie um.',
  columnName: (label) => `Name der Spalte ${label}`,
  columnMoved: (label, position, count) => `Spalte ${label} verschoben, ${position} von ${count}`,
  columnNotMoved: (label, position, count) => `Spalte ${label} nicht verschoben, ${position} von ${count}`,
  columnRenamed: (from, to) => `Spalte ${from} umbenannt in ${to}`,
  columnRefused: (label, why) => why || `Spalte ${label} kann nicht so geändert werden`,
};

const OF_THE = { day: 'des Tages', week: 'der Woche', month: 'des Monats', quarter: 'des Quartals' } as const;
const oneDecimal = new Intl.NumberFormat('de', { maximumFractionDigits: 1 });
const hoursText = (minutes: number): string => `${oneDecimal.format(minutes / 60)} Std.`;

const timelineView: LanguagePack['timelineView'] = {
  timeline: 'Zeitachse',
  lane: 'Swimlane',
  none: 'Keine',
  today: 'Heute',
  previous: (preset) => PREVIOUS[preset],
  next: (preset) => NEXT[preset],
  preset: (preset) => UNITS[preset],
  presets: 'Zeiteinheit',
  item: (title, when, lane) => `${title}, ${when}, ${lane}`,
  selected: 'ausgewählt',
  predecessors: (titles) => `Vorgänger: ${titles.join(', ')}`,
  untitled: 'Ohne Titel',
  more: (count, lane, when) => `${count} ${count === 1 ? 'weiteres Element' : 'weitere Elemente'}, ${lane}, ${when}`,
  periods: 'Zeiträume',
  period: (name, when) => `${name}, ${when}`,
  keys: 'Pfeiltasten wechseln zwischen Elementen, Pos1 und Ende zum ersten und letzten in einer Swimlane oder Liste, Bild auf und Bild ab um eine Seite. Leertaste wählt ein Element aus, Eingabetaste nimmt es zum Verschieben auf, F2 bearbeitet seine Termine und Swimlane.',
  moving: (title, periods) =>
    `${title} wird verschoben. Pfeil nach links und rechts verschieben das Element, mit Umschalt sein Ende, mit Alt seinen Start. Pfeil nach oben und unten ändern die Swimlane${periods ? ', und Pfeil nach oben in der obersten Swimlane führt zu den Zeiträumen' : ''}. Eingabetaste legt ab, Esc bricht ab.`,
  edge: (side, preset, title, when) => `${side === 'start' ? 'Anfang' : 'Ende'} ${OF_THE[preset]}. ${title}, ${when}`,
  endUnchanged: (title, when) => `Ende nicht geändert: ${title}, ${when}`,
  startUnchanged: (title, when) => `Start nicht geändert: ${title}, ${when}`,
  undated: 'Ohne Termine',
  moveCancelled: 'Verschieben abgebrochen',
  moved: (title, when, to) => `Verschoben: ${title}, ${when}, ${to}`,
  notMoved: (title, to) => `Nicht verschoben: ${title}, nicht möglich bei ${to}`,
  readOnly,
  cannotDrop,
  unschedule: 'Termine entfernen',
  unscheduled: (title) => `Verschoben: ${title}, ohne Termine`,
  cannotClear: (title) => `Nicht verschoben: ${title} behält die Termine`,
  refused: (title, to) => `Nicht verschoben: ${title}, abgelehnt für ${to}`,
  ambiguousTime,
  overlap: (title, lane, when) => `Nicht verschoben: ${title}, Überschneidung bei ${lane}, ${when}`,
  load: (lane, when, load, available, over) => `${lane}, ${when}, ${hoursText(load)} von ${hoursText(available)}${over ? ', überlastet' : ''}`,
  sum: (lane, when, sum) => `${lane}, ${when}, gesamt ${sum}`,
  overCount: (lane, count) => `${lane}: ${count} ${count === 1 ? 'überlastete Zelle' : 'überlastete Zellen'}`,
  assigned: (when) => `zugewiesen ${when}`,
  editItem: edit,
  dateField: 'Termine',
  timeField: 'Uhrzeiten',
  save: 'Speichern',
  cancel: 'Abbrechen',
  loading: 'Elemente werden geladen…',
  loadError: (message) => `Elemente konnten nicht geladen werden: ${message}`,
  retry: 'Erneut versuchen',
};

const workCalendar: LanguagePack['workCalendar'] = {
  week: 'Wöchentliche Arbeitszeiten',
  exceptions: 'Feiertage und Ausnahmen',
  ranges: 'Arbeitszeiten für einen Zeitraum',
  dayOff: 'Arbeitsfrei',
  add: 'Zeiten hinzufügen',
  remove: 'Entfernen',
  edit: 'Bearbeiten',
  set: 'Übernehmen',
  cancel: 'Abbrechen',
  start: 'Start',
  end: 'Ende',
  from: 'Erster Tag',
  to: 'Letzter Tag',
  name: 'Name',
  also: 'Gleiche Zeiten am',
  addException: 'Ausnahme hinzufügen',
  addRange: 'Zeitraum hinzufügen',
  working: 'Arbeitstag',
  year: 'Jahr',
  total: (count) => `${count} Std.`,
  action: (verb, what) => `${what} ${lower(verb)}`,
  incomplete: 'Geben Sie beide Uhrzeiten ein.',
  incompleteDate: 'Geben Sie beide Tage ein.',
  emptyHours: 'Start und Ende sind gleich.',
  overnight: (start, midnight, end) => `Geht über Mitternacht hinaus. Geben Sie hier ${range(start, midnight)} und am nächsten Tag ${range(midnight, end)} ein.`,
  overlapHours: 'Überschneidet sich mit anderen Zeiten dieses Tages.',
  overlap: (what) => `Überschneidet sich mit ${what}.`,
  backwards: 'Der letzte Tag liegt vor dem ersten.',
  tooLong: 'Länger als ein Jahr. Verwenden Sie Arbeitszeiten für einen Zeitraum.',
  tooLongRange: 'Länger als hundert Jahre.',
  pending: 'Übernehmen Sie zuerst diesen Eintrag oder brechen Sie die Eingabe ab.',
  noWork: 'Dieser Kalender enthält keine Arbeitszeit, daher kann kein Vorgang geplant werden.',
  yearly: 'Jedes Jahr',
  untilYear: 'Bis Jahr',
  writes: (years, days) => `Wird einmal pro Jahr eingetragen: ${years} ${years === '1' ? 'Jahr' : 'Jahre'}, insgesamt ${days} ${days === '1' ? 'Tag' : 'Tage'}.`,
  removeYearly: 'In allen Jahren entfernen',
  badYear: 'Geben Sie ein Jahr vom Jahr des ersten Tages bis 9999 ein.',
};

/** The one mark a view of the kit sets itself. Any other, and every kind, is the app's own text. */
const mark = (name: string): string => (name === 'critical' ? 'kritisch' : name);

/** What the graph waits for a press on. */
const PRESS = {
  connect: 'Knoten anklicken, zu dem die Verbindung führt',
  parent: 'Neuen übergeordneten Knoten anklicken, oder eine leere Stelle für keinen',
  end: 'Knoten anklicken, zu dem dieses Ende führt',
  move: 'Stelle anklicken, an die der Knoten kommt',
  resize: 'Stelle anklicken, an die diese Seite kommt',
} as const;
/** The sides nodes line up at. */
const SIDE = { left: 'Linke Kante', center: 'Horizontale Mitte', right: 'Rechte Kante', top: 'Obere Kante', middle: 'Vertikale Mitte', bottom: 'Untere Kante' } as const;
const ALIGN = { left: 'Links', center: 'Horizontal mittig', right: 'Rechts', top: 'Oben', middle: 'Vertikal mittig', bottom: 'Unten' } as const;

/** The edges that went along with the nodes of an edit. */
const links = (edges: number): string => (edges ? `, ${edges} ${edges === 1 ? 'Verbindung' : 'Verbindungen'}` : '');
const graph: LanguagePack['graph'] = {
  graph: 'Diagramm',
  help: 'Pfeiltasten wechseln zum nächstgelegenen Knoten in dieser Richtung, Pos1 und Ende zum ersten und letzten Knoten. ] und [ wechseln zu den ausgehenden und eingehenden Verbindungen; auf einer Verbindung wechselt Eingabetaste zum anderen Ende und Esc zurück. Plus und Minus ändern den Zoom. L auf einem Knoten beginnt eine Verbindung: Pfeiltasten wählen das Ziel, K die Art, Eingabetaste verbindet, Esc bricht ab. Auf einer Verbindung ändert K die Art, Entf löscht sie, und F2 öffnet ihren Editor, sofern vorhanden. Eingabetaste auf einem verschiebbaren Knoten beginnt das Verschieben: Pfeiltasten verschieben ihn, Eingabetaste speichert, Esc bricht ab. R auf einem Knoten mit änderbarer Größe beginnt ebenso die Größenänderung. F2 auf einem Knoten öffnet seinen Editor, sofern vorhanden, und N fügt einen Knoten hinzu, wo das möglich ist. Leertaste nimmt einen Knoten in die Auswahl auf oder entfernt ihn daraus, Umschalt+Leertaste wählt alle ab dem letzten aus; auf einem Gruppenknoten reduziert oder erweitert Leertaste ihn, und Strg+Leertaste wählt ihn aus. Wo ein Auswahlrahmen Knoten auswählen kann, wählt Strg+A alle Knoten aus, und Esc hebt die Auswahl auf. Beim Verschieben eines ausgewählten Knotens werden alle ausgewählten Knoten verschoben. Strg+Eingabetaste auf einem Knoten öffnet ihn in der App. P auf einem Knoten wählt den übergeordneten Knoten: Pfeiltasten wählen, Eingabetaste speichert, Entf entfernt den übergeordneten Knoten, Esc bricht ab.',
  zoom: (level) => `Zoom ${level}`,
  edge: (source, target, kind, marks = []) => `${source} zu ${target}${[...(kind === undefined ? [] : [kind]), ...marks.map(mark)].map((m) => `, ${m}`).join('')}`,
  portHelp: 'Während eine Verbindung erstellt wird, wählt O den Anschluss des erreichten Knotens oder des Startknotens.',
  port: (node, port) => `${node}, ${port}`,
  connectFrom: (source) => `Verbinden ab ${source}`,
  connectCancelled: 'Verbinden abgebrochen',
  saved: (edge) => `Gespeichert: ${edge}`,
  deleted: (edge) => `Gelöscht: ${edge}`,
  deletedMerged: (edge, more, drawn) => `Gelöscht: ${edge}, ${more} weitere noch dargestellt als ${drawn}`,
  refused: (refusal, edge) =>
    `Nicht gespeichert, ${refusal ? { self: 'ein Knoten kann nicht mit sich selbst verbunden werden', duplicate: 'diese Verbindung ist bereits vorhanden', cycle: 'es würde ein Kreis entstehen', 'read-only': 'die Verbindungen sind schreibgeschützt' }[refusal.kind] : 'die Änderung wurde abgelehnt'}: ${edge}`,
  save: 'Speichern',
  remove: 'Löschen',
  cancel: 'Abbrechen',
  moving: (node, x, y) => `${node} wird verschoben, ${x}, ${y}`,
  moved: (node, x, y) => `${node} verschoben nach ${x}, ${y}`,
  nodes: (count) => `${count} Knoten`,
  moveCancelled: 'Verschieben abgebrochen',
  collapsed: (group, hidden) => `${group} reduziert, enthält ${hidden} Knoten`,
  expanded: (group) => `${group} erweitert`,
  grouping: (node) => `Übergeordneten Knoten für ${node} auswählen`,
  inGroup: (node, group) => (group === undefined ? `${node} ohne übergeordneten Knoten` : `${node} in ${group}`),
  groupCancelled: 'Änderung des übergeordneten Knotens abgebrochen',
  parentReadOnly: (group) => `Nicht gespeichert, die Gruppierung ist hier schreibgeschützt: ${group}`,
  resizing: (node, width, height) => `Größe von ${node} wird geändert, ${width} mal ${height}`,
  resized: (node, width, height) => `Größe von ${node} geändert: ${width} mal ${height}`,
  resizeCancelled: 'Größenänderung abgebrochen',
  edited: (node) => `${node} gespeichert`,
  add: 'Knoten hinzufügen',
  added: (label) => `${label} hinzugefügt`,
  table: 'Datentabelle',
  node: 'Knoten',
  values: 'Werte',
  incoming: 'Eingehende Verbindungen',
  outgoing: 'Ausgehende Verbindungen',
  end: (e) => {
    const more = [e.port, e.kind, ...e.marks.map(mark), e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name} (${more.join(', ')})` : e.name;
  },
  links: (incoming, outgoing) => [incoming.length ? `Verbindungen von ${incoming.join(', ')}.` : '', outgoing.length ? `Verbindungen zu ${outgoing.join(', ')}.` : ''].filter(Boolean).join(' '),
  readOnly,
  selected: 'ausgewählt',
  selection: kanban.selection,
  historyHelp: 'Strg+Z macht rückgängig, mit Umschalt wird wiederholt.',
  removalHelp: 'Entf auf einem Knoten löscht ihn samt seinen Verbindungen; ist er ausgewählt, werden alle ausgewählten Knoten gelöscht.',
  clipboardHelp: 'Strg+C kopiert einen Knoten oder die ausgewählten Knoten, Strg+V fügt sie ein, und Strg+D dupliziert sie. Strg+X schneidet sie aus, wo Knoten gelöscht werden können.',
  history,
  removed: (node, edges) => `Gelöscht: ${node}${links(edges)}`,
  copied: (node) => `Kopiert: ${node}`,
  pasted: (node, edges) => `Eingefügt: ${node}${links(edges)}`,
  pasteNothing: 'Nichts zum Einfügen vorhanden',
  reconnectHelp: 'Auf einer Verbindung verschiebt S ihren Anfang und T ihr Ende: Pfeiltasten wählen den Knoten, Eingabetaste speichert, Esc bricht ab.',
  reconnecting: (edge, end) => `${end === 'source' ? 'Anfang' : 'Ende'} wird verschoben: ${edge}`,
  cannotConnect: (edge) => `Verbindung nicht möglich: ${edge}`,
  snapHelp: 'Während ein Knoten verschoben wird, verschiebt Alt mit einer Pfeiltaste ihn um ein Pixel. A richtet die ausgewählten Knoten aus oder verteilt sie.',
  lined: (side, node) => `${SIDE[side]} auf einer Linie mit ${node}`,
  align: 'Knoten ausrichten',
  alignTo: (side) => `${ALIGN[side]} ausrichten`,
  distribute: (axis) => `${axis === 'x' ? 'Horizontal' : 'Vertikal'} verteilen`,
  aligned: (nodes, side) => `Ausgerichtet: ${nodes}, ${ALIGN[side].toLowerCase()}`,
  distributed: (nodes, axis) => `Verteilt: ${nodes}, ${axis === 'x' ? 'horizontal' : 'vertikal'}`,
  alignFew: 'Wählen Sie mindestens zwei verschiebbare Knoten aus',
  nodeToolbarHelp: 'Die Tabulatortaste führt von einem ausgewählten Knoten zu seinen Aktionen. Nach „Verbinden“ oder „Verschieben“ schließt ein Klick auf das Ziel ab, ebenso die Eingabetaste, und Esc bricht ab.',
  nodeToolbar: (node) => `Aktionen für ${node}`,
  connectNode: 'Verbinden',
  moveNode: 'Verschieben',
  parentNode: 'Übergeordneten Knoten ändern',
  duplicateNode: 'Duplizieren',
  selectMore: 'Mehrere auswählen',
  pressTarget: (kind) => PRESS[kind],
  insertHelp: 'N auf einer Verbindung fügt einen Knoten in sie ein.',
  insertNode: (edge) => `Knoten in ${edge} einfügen`,
  insertKind: 'Art der Verbindung zum nächsten Knoten',
  inserted: (node, source, target) => `${node} zwischen ${source} und ${target} eingefügt`,
  arranging: 'Das Diagramm wird angeordnet…',
  arranged: 'Das Diagramm ist angeordnet',
  arrangeFailed: (error) => `Das Diagramm konnte nicht angeordnet werden: ${reason(error)}`,
  retry: 'Erneut versuchen',
};

const pert: LanguagePack['pert'] = {
  duration: (work, day = 480, units = shared.units) => formatWorkDuration(work, day, units),
  values: (t) => {
    const kind = t.kind === 'summary' ? 'Sammelvorgang, ' : t.kind === 'milestone' ? 'Meilenstein, ' : '';
    if (t.start === undefined && t.end === undefined) return `${kind}nicht geplant`;
    if (t.end === undefined) return `${kind}Start ${t.start}, kein Ende`;
    if (t.start === undefined) return `${kind}Ende ${t.end}, kein Start`;
    const dates = t.kind === 'milestone' ? t.start : `Start ${t.start}, Ende ${t.end}, Dauer ${t.duration}`;
    return `${kind}${dates}, ${t.scheduled ? `gesamte Pufferzeit ${t.totalSlack}, freie Pufferzeit ${t.freeSlack}${t.critical ? ', kritisch' : ''}` : 'nicht geplant'}`;
  },
  type: 'Typ',
  lag: 'Zeitabstand',
  notLag: 'Geben Sie eine Arbeitsdauer wie 1T 4h ein oder -2h für eine Überlappung',
  units: shared.units,
  elapsed: gantt.elapsed,
};

const amount = (count: number): string => counted(count, 'Wert', 'Werte');
const values = (count: number, first: string, last: string, low: string, high: string): string => `${amount(count)}, erster ${first}, letzter ${last}, niedrigster ${low}, höchster ${high}`;
const all = (counts: readonly { readonly series: string; readonly count: number }[]): string => counts.map(({ series, count }) => `${series} ${count}`).join(', ');
const brushed = (point: string, from: string, to: string): string => `${point}. Ausgewählt: ${range(from, to)}`;

const chart: LanguagePack['chart'] = {
  chart: 'Diagramm',
  summary: (name, count, from, to) => `${name}, ${amount(count)} von ${range(from, to)}`,
  empty: (name) => `${name}, keine Werte`,
  changes: (name, from, to, counts) => `${name}, ${range(from, to)}, zuletzt ${all(counts)}`,
  totals: (name, from, to, counts) => `${name}, ${range(from, to)}, insgesamt ${all(counts)}`,
  durations: (name, count, bin, to) => `${name}, ${amount(count)} in Klassen von ${bin} bis ${to}`,
  series: (key) => key,
  today: (now) => `Heute: ${now}`,
  area: (label, from, to) => `${label}: ${range(from, to)}`,
  marked: (summary, parts) => [summary, ...parts].join('. '),
  ranges: 'Achsenbereich',
  cell: (date, value) => `${date}: ${value ?? 'kein Wert'}`,
  noValue: 'Kein Wert',
  level: (from, to) => `${from}–${to}`,
  zoom: 'Angezeigter Bereich',
  shown: range,
  table: 'Datentabelle',
  time: 'Zeit',
  duration: 'Dauer',
  value: 'Wert',
  span: range,
  point: (when, points) => [when, points.map(({ series, value }) => `${series} ${value}`).join(', ')].filter(Boolean).join(': '),
  brushed,
  trend: values,
};

const plot: LanguagePack['plot'] = {
  plot: 'Diagramm',
  summary: (name, parts) => [name, ...parts].join('. '),
  empty: (name) => `${name}, keine Werte`,
  emptyText: 'Keine Daten',
  loading: (name) => `${name}, wird geladen`,
  loadingText: 'Wird geladen…',
  table: 'Datentabelle',
  category: 'Kategorie',
  series: (n) => `Datenreihe ${n}`,
  part: (series, head) => `${series}: ${head}`,
  point: (series, label, points) => `${label}, ${series}: ${points.join(', ')}`,
  noValue: 'Kein Wert',
  zoom: (axis) => (axis === undefined ? 'Angezeigter Bereich' : `Angezeigter Bereich von ${axis}`),
  shown: range,
  brushed,
};

/** A series' part of the image's name: what it has, or that it has nothing. */
const described = (series: string, count: number, text: string): string => `${series}: ${count === 0 ? 'keine Werte' : text}`;
const describeLine = (series: string, count: number, first: string, last: string, low: string, high: string): string => described(series, count, values(count, first, last, low, high));
/** The texts of a color map's legend. */
const steps = { step: range, below: (high: string) => `Unter ${high}`, above: (low: string) => `Ab ${low}` };

const plotParts: LanguagePack['plotParts'] = {
  bar: { ...steps, describe: describeLine, start: 'Start', end: 'Ende', range },
  boxPlot: {
    describe: (series, count, lowest, highest) => described(series, count, count === 1 ? `1 Box, Median ${lowest}` : `${count} Boxen, Mediane von ${range(lowest, highest)}`),
    low: 'Untergrenze',
    q1: 'Erstes Quartil',
    median: 'Median',
    q3: 'Drittes Quartil',
    high: 'Obergrenze',
    outliers: 'Ausreißer',
    outliersOf: (series) => `${series}: Ausreißer`,
    say: ({ low, q1, median, q3, high, outliers }) =>
      `Median ${median}, Box ${range(q1, q3)}, Whisker ${range(low, high)}${outliers.length === 0 ? '' : outliers.length > 5 ? `, ${outliers.length} Ausreißer` : `, Ausreißer ${outliers.join(', ')}`}`,
  },
  bullet: {
    describe: (series, count, reached) => described(series, count, `${amount(count)}, davon ${reached} mit erreichtem Zielwert`),
    value: 'Wert',
    target: 'Zielwert',
    say: (value, target) => (target === null ? value : `${value}, Zielwert ${target}`),
  },
  candlestick: {
    start: 'Start',
    max: 'Maximum',
    min: 'Minimum',
    end: 'Ende',
    value: (head, text) => `${head} ${text}`,
    rise: (series) => `${series}, steigend`,
    fall: (series) => `${series}, fallend`,
    describe: (series, count, first, last, low, high) => described(series, count, `${counted(count, 'Kerze', 'Kerzen')}, erster Start ${first}, letztes Ende ${last}, Minimum ${low}, Maximum ${high}`),
  },
  drill: {
    path: 'Ebenen',
    name: (plot, labels) => [plot, ...labels].join(', '),
    opened: (label, level) => `${label}, Ebene ${level}`,
    opens: (point) => `${point}. Eingabetaste öffnet die nächste Ebene`,
    failed: (label, error) => `${label} konnte nicht geladen werden: ${reason(error)}`,
    retry: 'Erneut versuchen',
  },
  errorBars: {
    value: 'Wert',
    low: 'Untergrenze',
    high: 'Obergrenze',
    say: (point, low, high) => `${point}${low !== null && high !== null ? `, von ${range(low, high)}` : low !== null ? `, Untergrenze ${low}` : high !== null ? `, Obergrenze ${high}` : ''}`,
  },
  funnel: { describe: (series, count, first, last) => described(series, count, `${counted(count, 'Abschnitt', 'Abschnitte')}, erster ${first}, letzter ${last}`), share: 'Anteil am ersten Abschnitt' },
  gauge: {
    measure: 'Messgröße',
    value: 'Wert',
    min: 'Minimum',
    max: 'Maximum',
    valueText: (value, side, min, max) => (side < 0 ? `${value}, unter dem Minimum ${min}` : side > 0 ? `${value}, über dem Maximum ${max}` : value),
    describe: (series, value, min, max) => `${series}: ${value}, Bereich ${range(min, max)}`,
  },
  heatmap: {
    ...steps,
    describe: (series, count, filled, low, high) => `${series}: ${cells(count)}, ${filled === 0 ? 'keine Werte' : `${filled} mit Werten, Minimum ${low}, Maximum ${high}`}`,
    cell: (x, y) => `${y}, ${x}`,
  },
  histogram: {
    describe: (series, all, bins, from, to, most) => described(series, all, `${counted(all, 'Wert', 'Werte')} in ${counted(bins, 'Klasse', 'Klassen')} von ${range(from, to)}, die meisten von ${range(most.from, most.to)}: ${most.count}`),
    range: (from, to) => `${from} bis unter ${to}`,
    bin: 'Bereich',
  },
  line: { describe: describeLine },
  pie: { describe: (series, count, total, largest, share) => described(series, count, `${counted(count, 'Segment', 'Segmente')}, gesamt ${total}, größtes ${largest} mit ${share}`), share: 'Anteil' },
  radar: { describe: (series, count, metric, value, max) => described(series, count, `${counted(count, 'Kennzahl', 'Kennzahlen')}, höchste ${metric} mit ${value} von ${max}`) },
  radial: { describe: describeLine },
  rangeArea: { describe: (series, count, low, high) => described(series, count, `${counted(count, 'Bereich', 'Bereiche')}, Minimum ${low}, Maximum ${high}`), low: 'Untergrenze', high: 'Obergrenze', range },
  sankey: {
    describe: (series, nodes, links, total) => `${series}: ${nodes} Knoten, ${counted(links, 'Verbindung', 'Verbindungen')}, Gesamtfluss ${total}`,
    link: (source, target) => `${source} zu ${target}`,
    flows: (incoming, outgoing) => `Zufluss ${incoming}, Abfluss ${outgoing}`,
    label: (name, value) => `${name} ${value}`,
    nodeTable: (series) => `${series}: Knoten`,
    linkTable: (series) => `${series}: Verbindungen`,
    node: 'Knoten',
    incoming: 'Zufluss',
    outgoing: 'Abfluss',
    source: 'Quelle',
    target: 'Ziel',
  },
  scatter: {
    ...steps,
    describe: (series, count, xLow, xHigh, yLow, yHigh) => (count === 0 ? `${series}: keine Punkte` : `${series}: ${counted(count, 'Punkt', 'Punkte')}, x von ${range(xLow, xHigh)}, y von ${range(yLow, yHigh)}`),
    x: 'X',
    y: 'Y',
    z: 'Größe',
    color: 'Farbwert',
    point: (series, parts) => `${series}: ${parts.map(([head, value]) => `${head} ${value}`).join(', ')}`,
  },
  overview: { zoomIn: 'Vergrößern', zoomOut: 'Verkleinern' },
  toolbar: { toolbar: (name) => `Werkzeuge für ${name}` },
  treemap: { ...steps, describe: (series, leaves, total, largest) => `${series}: ${counted(leaves, 'Element', 'Elemente')} auf der untersten Ebene, gesamt ${total}, größtes ${largest}`, trail: (names) => names.join(' / '), path: 'Pfad' },
  waterfall: {
    describe: (series, count, start, end) => described(series, count, `${counted(count, 'Schritt', 'Schritte')}, von ${range(start, end)}`),
    change: 'Veränderung',
    sum: 'Summe',
    say: (change, sum) => (change === null ? `gesamt ${sum}` : `${change}, Summe ${sum}`),
    rise: 'Zunahme',
    fall: 'Abnahme',
    total: 'Gesamt',
  },
};

// The basic UI.
const close = 'Schließen';
const clear = 'Leeren';
const loading = 'Wird geladen';
const back = 'Zurück';
const next = 'Weiter';
const resize = 'Größe ändern';
const remove = (name: string): string => `${name} entfernen`;
const removed = (name: string): string => `${name} entfernt`;
const results = (count: number): string => counted(count, 'Ergebnis', 'Ergebnisse');
const empty = 'Keine Ergebnisse';
/** "PDF, 1,2 MB": the only point `fileDetail` writes is the decimal one. */
const detail = (file: Parameters<typeof fileDetail>[0]): string => fileDetail(file).replace('.', ',');
/** A bare form field has no zone to name. */
const unzoned = { floating: '' };

const attachment: LanguagePack['attachment'] = { uploading: (done) => (done === undefined ? 'Wird hochgeladen' : `Wird hochgeladen, ${done}\u00a0%`), processing: 'Wird verarbeitet', error: 'Fehlgeschlagen', remove };
const avatar: LanguagePack['avatar'] = { online: 'Online', away: 'Abwesend', busy: 'Beschäftigt', offline: 'Offline' };
const copyButton: LanguagePack['copyButton'] = { copy: 'Kopieren', copied: 'Kopiert', failed: 'Kopieren fehlgeschlagen' };
const treeView: LanguagePack['treeView'] = { expanded: 'Erweitert', collapsed: 'Reduziert', loading: (label) => `${label} wird geladen`, loadFailed: (label) => `${label} konnte nicht geladen werden. Versuchen Sie es erneut.`, failed: 'Laden fehlgeschlagen' };
const datePicker: LanguagePack['datePicker'] = { ...shared, date: 'Datum', weekOf: (week, year) => `KW ${week}, ${year}`, unavailable: 'Dieses Datum ist nicht verfügbar' };
const monthPicker: LanguagePack['monthPicker'] = {
  month: 'Monat',
  placeholder: 'Monat auswählen',
  clear: shared.clear,
  pickMonth: (label) => `${label} auswählen`,
  previousYear: PREVIOUS.year,
  nextYear: NEXT.year,
  year: 'Jahr',
  quarter: grid.pivotQuarter,
  unavailable: 'Dieser Monat ist nicht verfügbar',
};

/** Every text of the kit in German. */
export const de: LanguagePack = {
  locale: 'de',
  grid,
  pivotPanel,
  filterPanel,
  columnPanel,
  fileImport,
  gantt,
  scheduler,
  kanban,
  timelineView,
  timeEditor: shared,
  workCalendar,
  graph,
  pert,
  chart,
  plot,
  plotParts,

  labels: { loading, breadcrumb: 'Navigationspfad', typing: 'Schreibt gerade', contents: 'Auf dieser Seite' },
  alertDialog: { cancel: 'Abbrechen', confirm: 'Fortfahren' },
  attachment,
  avatar,
  avatarGroup: { ...avatar, more: (count) => `${count} weitere` },
  carousel: {
    carousel: 'Karussell',
    slide: 'Folie',
    position: (slide, count) => `${slide} von ${count}`,
    previous: 'Vorherige Folie',
    next: 'Nächste Folie',
    play: 'Automatischen Wechsel starten',
    pause: 'Automatischen Wechsel anhalten',
    pages: 'Seite auswählen',
    page: (page) => `Seite ${page}`,
  },
  checkboxGroup: { selectAll: 'Alle auswählen' },
  close: { close },
  codeBlock: { ...copyButton, code: 'Code' },
  colorMode: { label: 'Farbmodus', system: 'System', light: 'Hell', dark: 'Dunkel' },
  colorPicker: { color: 'Farbe', placeholder: 'Farbe auswählen', area: 'Sättigung und Helligkeit', hue: 'Farbton', alpha: 'Deckkraft', text: 'Farbwert', swatches: 'Farbfelder', eyeDropper: 'Farbe vom Bildschirm aufnehmen', clear },
  combobox: {
    clear,
    open: 'Optionen anzeigen',
    remove,
    removed,
    loading,
    empty,
    error: 'Optionen konnten nicht geladen werden',
    results,
    create: (text) => `„${text}“ erstellen`,
    createError: (text) => `„${text}“ konnte nicht erstellt werden. Versuchen Sie es erneut`,
    creating: 'Wird erstellt',
  },
  command: { placeholder: 'Befehl eingeben oder suchen', empty, loading, error: 'Ergebnisse konnten nicht geladen werden', back },
  copyButton,
  datePicker,
  dateTimePicker: { ...shared, ...datePicker, ...unzoned, dateTime: 'Datum und Uhrzeit', unavailable: 'Dieser Zeitpunkt ist nicht verfügbar' },
  drawer: { close, resize },
  field: {
    valueMissing: 'Dieses Feld ist erforderlich.',
    typeMismatch: (el) => (el.type === 'email' ? 'Geben Sie eine gültige E-Mail-Adresse ein.' : el.type === 'url' ? 'Geben Sie eine vollständige Webadresse ein, zum Beispiel https://example.com.' : 'Geben Sie einen gültigen Wert ein.'),
    patternMismatch: 'Verwenden Sie das vorgegebene Format.',
    tooLong: (el) => `Geben Sie höchstens ${(el as HTMLInputElement).maxLength} Zeichen ein.`,
    tooShort: (el) => `Geben Sie mindestens ${(el as HTMLInputElement).minLength} Zeichen ein.`,
    rangeUnderflow: (el) => `Der Wert muss mindestens ${(el as HTMLInputElement).min} sein.`,
    rangeOverflow: (el) => `Der Wert darf höchstens ${(el as HTMLInputElement).max} sein.`,
    stepMismatch: 'Dieser Wert entspricht keinem der zulässigen Schritte.',
    badInput: 'Geben Sie einen gültigen Wert ein.',
    count: (length, max) => (max === undefined ? String(length) : `${length} / ${max}`),
  },
  fileUpload: {
    drop: 'Dateien hier ablegen oder',
    browse: 'Dateien auswählen',
    files: 'Dateien',
    remove,
    progress: (name) => `${name} wird hochgeladen`,
    processing: 'Wird verarbeitet',
    done: 'Hochgeladen',
    error: 'Fehlgeschlagen',
    size: (bytes) => detail({ name: '', size: bytes }),
    wrongType: (accept) => `Dieser Dateityp ist nicht zulässig. Zulässig: ${accept}.`,
    tooLarge: (max) => `Größer als ${max}.`,
    tooSmall: (min) => `Kleiner als ${min}.`,
    tooMany: (max) => `Höchstens ${counted(max, 'Datei', 'Dateien')}.`,
    duplicate: 'Diese Datei ist bereits vorhanden.',
    added: (count) => `${counted(count, 'Datei', 'Dateien')} hinzugefügt.`,
    removed: (name) => `${removed(name)}.`,
  },
  floatingPanel: {
    close,
    move: 'Verschieben',
    resize,
    hint: 'Verwenden Sie die Pfeiltasten, mit Umschalt für größere Schritte.',
    placed: ({ x, y, width, height }) => `${width} mal ${height} Pixel, ${x} vom seitlichen Rand, ${y} vom oberen Rand`,
  },
  inputClear: { clear },
  mention: { list: 'Vorschläge', none: 'Keine Treffer', loading, count: (count) => counted(count, 'Vorschlag', 'Vorschläge') },
  messageScroller: { label: 'Nachrichten', toEnd: 'Zur neuesten Nachricht', unread: (count) => `${count} neu` },
  monthPicker,
  quarterPicker: { ...monthPicker, month: 'Quartal', placeholder: 'Quartal auswählen', unavailable: 'Dieses Quartal ist nicht verfügbar' },
  navigationMenu: { more: (label) => `Mehr unter ${label}` },
  numberInput: { increase: 'Erhöhen', decrease: 'Verringern' },
  pagination: {
    label: 'Seitennavigation',
    page: (page) => `Seite ${page}`,
    first: 'Erste Seite',
    previous: 'Vorherige Seite',
    previousText: 'Vorherige',
    next: 'Nächste Seite',
    nextText: 'Nächste',
    last: 'Letzte Seite',
    status: (page, count) => `Seite ${page} von ${count}`,
  },
  passwordInput: { show: 'Passwort anzeigen' },
  promptInput: {
    ...attachment,
    send: 'Senden',
    stop: 'Stoppen',
    attach: 'Dateien anhängen',
    files: 'Anhänge',
    detail,
    changed: ({ added, removed: gone, rejected }) => {
      const names = (files: readonly File[]): string => files.map((file) => file.name).join(', ');
      return [added.length && `Hinzugefügt: ${names(added)}.`, gone.length && `Entfernt: ${names(gone)}.`, rejected.length && `Nicht zulässig: ${names(rejected.map((one) => one.file))}.`].filter(Boolean).join(' ');
    },
  },
  questionnaire: { back, next, skip: 'Überspringen', submit: 'Absenden', progress: (current, total) => `Frage ${current} von ${total}`, required: 'Beantworten Sie diese Frage.', other: 'Sonstiges' },
  rating: { score: (value, max, only) => (only ? `${value} von ${max} Sternen` : counted(value, 'Stern', 'Sterne')) },
  search: { search: 'Suchen', clear: 'Suche leeren', loading: 'Suche läuft' },
  select: { placeholder: 'Auswählen', clear, more: (count) => `${count} weitere` },
  sidebar: { toggle: 'Seitenleiste ein- oder ausblenden', resize: 'Größe der Seitenleiste ändern', expand: (label) => `Seiten unter ${label}`, loading, close },
  skipLink: { skip: 'Zum Inhalt springen' },
  slider: { start: 'Minimum', end: 'Maximum' },
  sortableList: {
    move: (label) => `${label} verschieben`,
    hint: 'Leertaste nimmt auf, Pfeiltasten verschieben, Leertaste legt ab, Esc bricht ab.',
    lifted: (label, position, count) => `${label} aufgenommen, Position ${position} von ${count}`,
    moved: (label, position, count) => `${label}, Position ${position} von ${count}`,
    dropped: (label, position, count) => `${label} abgelegt, Position ${position} von ${count}`,
    canceled: (label) => `${label} ist wieder an der ursprünglichen Position`,
  },
  splitButton: { more: 'Weitere Aktionen' },
  stepper: { completed: 'Abgeschlossen', invalid: 'Fehler', optional: 'Optional', loading, previous: back, next },
  tag: { remove },
  tagsInput: { tags: 'Tags', remove, clear: 'Alle entfernen', added: (tag) => `${tag} hinzugefügt`, removed, duplicate: (tag) => `${tag} ist bereits vorhanden`, full: (max) => `Höchstens ${max}`, refused: (tag) => `${tag} ist nicht zulässig` },
  tileLayout: {
    move: (label) => `${label} verschieben`,
    hint: 'Eingabetaste nimmt auf, Pfeiltasten verschieben, Umschalt mit Pfeiltasten ändert die Größe, Eingabetaste legt ab, Esc bricht ab.',
    arrange: (label) => `${label} anordnen`,
    moveLeft: 'Nach links verschieben',
    moveRight: 'Nach rechts verschieben',
    moveUp: 'Nach oben verschieben',
    moveDown: 'Nach unten verschieben',
    wider: 'Breiter machen',
    narrower: 'Schmaler machen',
    taller: 'Höher machen',
    shorter: 'Niedriger machen',
    lifted: (label, { row, column, columns }) => `${label} aufgenommen, Zeile ${row}, Spalte ${column} von ${columns}`,
    moved: (label, { row, column, columns }) => `${label}, Zeile ${row}, Spalte ${column} von ${columns}`,
    resized: (label, { width, height }) => `${label}, Spalten: ${width}, Zeilen: ${height}`,
    dropped: (label, { row, column, columns }) => `${label} abgelegt, Zeile ${row}, Spalte ${column} von ${columns}`,
    canceled: (label) => `${label} ist wieder an der ursprünglichen Position`,
    blocked: (label) => `${label}: weiter geht es nicht`,
  },
  timePicker: { ...shared, ...unzoned, pickTime: (label) => `${label} auswählen`, time: 'Uhrzeit', unavailable: 'Diese Uhrzeit ist nicht verfügbar' },
  toast: { region: 'Benachrichtigungen', close, pending: 'Wird noch bearbeitet' },
  tour: { previous: back, next, done: 'Fertig', close, progress: (step, count) => `${step} von ${count}` },
  trace: { pending: 'Nicht gestartet', running: 'Wird ausgeführt', done: 'Fertig', error: 'Fehlgeschlagen' },
  treeSelect: { ...treeView, placeholder: 'Auswählen', options: 'Optionen', clear, search: 'Suchen', results, empty },
  treeView,
};
