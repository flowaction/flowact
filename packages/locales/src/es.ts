import { formatMinute, formatWorkDuration, type BarInfo, type LinkInfo } from '@flowact/gantt';
import { fileDetail } from '@flowact/ui';
import type { CalculatedMessages, FormulaError } from '@flowact/grid';
import type { LanguagePack } from './en.ts';
import { relativeText } from './internal.ts';

type Minute = BarInfo['start'];

/** A count, or its text in the locale, and its noun. */
const decimal = new Intl.NumberFormat('es', { maximumFractionDigits: 2 });
const n = (count: number | string, one: string, many = `${one}s`): string => `${count} ${Number(count) === 1 ? one : many}`;
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const range = (from: string, to: string): string => `${from} a ${to}`;
const dates = (from: string, to: string): string => `del ${from} al ${to}`;
const refused = (cells: readonly { readonly message: string }[]): string => (cells.length ? `, ${n(cells.length, 'rechazada')}: ${cells[0]?.message}` : '');
const history = (kind: 'undo' | 'redo'): string => (kind === 'undo' ? 'Acción deshecha' : 'Acción rehecha');
const percent = (p: number): string => `${Math.round(p * 100)}\u00a0%`;
const time = (hours: number, minutes: number): string => `${hours}\u00a0h${minutes ? ` ${minutes}\u00a0min` : ''}`;
const placed = (place: string): string => (place === 'before' ? 'antes de' : place === 'after' ? 'después de' : 'dentro de');

const UNITS = { day: 'Día', week: 'Semana', month: 'Mes', quarter: 'Trimestre', year: 'Año' } as const;
const SHARES = { 'percent-of-total': '% del total', 'percent-of-row': '% de la fila', 'percent-of-column': '% de la columna', 'running-total-down': 'acumulado vertical', 'running-total-across': 'acumulado horizontal' } as const;
const AGGREGATES = { sum: 'Suma', avg: 'Promedio', min: 'Mínimo', max: 'Máximo', count: 'Recuento', countUnique: 'Recuento distinto' } as const;

const SPANS = { day: ['día', 'días'], week: ['semana', 'semanas'], month: ['mes', 'meses'], quarter: ['trimestre', 'trimestres'], year: ['año', 'años'] } as const;
const relativeDates = relativeText({
  near: {
    day: ['Ayer', 'Hoy', 'Mañana'],
    week: ['La semana pasada', 'Esta semana', 'La próxima semana'],
    month: ['El mes pasado', 'Este mes', 'El próximo mes'],
    quarter: ['El trimestre pasado', 'Este trimestre', 'El próximo trimestre'],
    year: ['El año pasado', 'Este año', 'El próximo año'],
  },
  last: (count, unit) => `${unit === 'week' ? 'Últimas' : 'Últimos'} ${count} ${SPANS[unit][1]}`,
  next: (count, unit) => `${unit === 'week' ? 'Próximas' : 'Próximos'} ${count} ${SPANS[unit][1]}`,
  ago: (count, unit) => `hace ${count} ${SPANS[unit][count === 1 ? 0 : 1]}`,
  ahead: (count, unit) => `dentro de ${count} ${SPANS[unit][count === 1 ? 0 : 1]}`,
  span: (from, to) => `Desde ${from} hasta ${to}`,
});

const FORMULA_ERRORS: Readonly<Record<FormulaError['kind'], (text: string) => string>> = {
  empty: () => 'Escriba una fórmula, por ejemplo [Precio] * 2',
  syntax: (text) => text ? `«${text}» no va aquí` : 'La fórmula no está terminada',
  column: (text) => `No hay ninguna columna ${text}`,
  function: (text) => `No hay ninguna función «${text}»`,
  arguments: (text) => `${text} tiene muy pocos o demasiados valores`,
  cycle: (text) => `${text} se calcula a partir de esta columna`,
  total: (text) => `«${text}» solo funciona en una tabla dinámica`,
  single: (text) => `${text} necesita un resumen, como en sum(${text})`,
  size: () => 'La fórmula es demasiado larga',
};
const calculated: CalculatedMessages = {
  addCalculated: 'Añadir columna calculada',
  editCalculated: 'Editar fórmula',
  removeCalculated: 'Quitar columna calculada',
  addCalculatedValue: 'Añadir valor calculado',
  calculatedValues: 'Valores calculados',
  calculatedColumn: (formula) => `Calculada: ${formula}`,
  formulaName: 'Nombre',
  formula: 'Fórmula',
  formulaTotal: 'Total',
  noTotal: 'Ninguno',
  fromTotals: 'Fórmula de los totales',
  suggestions: 'Columnas y funciones',
  saveFormula: 'Guardar',
  cancelFormula: 'Cancelar',
  deleteFormula: 'Quitar',
  firstRow: (value) => `Primera fila: ${value}`,
  formulaComplete: 'La fórmula está completa',
  formulaError: ({ kind, from, text }) => `${FORMULA_ERRORS[kind](text)} (carácter ${from + 1})`,
  formulaFault: (fault, column) => (fault === 'column' ? `No hay ninguna columna «${column}»` : fault === 'cycle' ? 'Calculada a partir de sí misma' : 'Tipo de valor incorrecto'),
  calculatedSaved: (name) => `${name}: guardado.`,
  calculatedRemoved: (name) => `${name}: eliminado.`,
};

const grid: LanguagePack['grid'] = {
  ...calculated,
  bandMenu: (name) => `Menú del grupo de columnas ${name}`,
  bandToggled: (name, collapsed, columns) => `${name} ${collapsed ? 'contraído' : 'expandido'}, ${columns} ${columns === 1 ? 'columna visible' : 'columnas visibles'}`,
  bandMoved: (name, place, target) => `${name} movido ${place === 'before' ? 'antes' : 'después'} de ${target}`,
  bandNotMoved: (name, why, parent) => (why === 'parent' ? `${name} no puede salir de ${parent}` : why === 'pinned' ? `${name} no puede salir de su lado fijado` : `${name} no tiene más columnas en ese lado`),
  selectColumn: 'Seleccionar',
  selectAll: 'Seleccionar todas las filas',
  selectRow: 'Seleccionar fila',
  toggleRow: (collapsed) => (collapsed ? 'Expandir' : 'Contraer'),
  total: 'Total',
  sheet: 'Hoja1',
  aggregate: (fn) => AGGREGATES[fn].toLowerCase(),
  groupRow: (label) => label,
  groupTotal: (group) => `Total ${group}`,
  staleAggregates: 'aún sin los cambios no guardados',
  loading: 'Cargando…',
  loadError: (message) => `No se pudieron cargar las filas: ${message}`,
  retry: 'Reintentar',
  checking: 'Comprobando…',
  notNumber: (text) => `«${text}» no es un número`,
  notDate: (text) => `«${text}» no es una fecha con el formato AAAA-MM-DD`,
  notDateTime: (text) => `«${text}» no es una fecha ni una fecha con hora`,
  notDuration: (text) => `«${text}» no es una duración`,
  notOption: (text) => `«${text}» no es una de las opciones`,
  writeFailed: reason,
  incomplete: 'Escriba un valor completo',
  editDiscarded: (header) => `Edición descartada (${header}): la celda ya no se muestra`,
  editRefused: (header) => `Edición descartada (${header}): la celda ya no se puede cambiar`,
  cellChanged: (header, value) => `${header}, nuevo valor: ${value || 'vacío'}`,
  changedElsewhere: (header, value) => `${header} cambió en otro lugar, nuevo valor: ${value || 'vacío'}. Su edición lo reemplazará al confirmarla`,
  changedWhileChecking: (header, value) => `${header} cambió en otro lugar durante la comprobación, nuevo valor: ${value || 'vacío'}. Se conserva ese valor`,
  rowEditing: (name, cells) => `Editando la fila ${name}, ${n(cells, 'celda')}. Tab para recorrerlas, Enter para guardar, Esc para cancelar.`,
  rowInvalid: (cells) => `No se guardó la fila. ${cells.map((c) => `${c.header}: ${c.message}`).join('. ')}`,
  rowSaved: (cells) => (cells ? n(cells, 'celda guardada', 'celdas guardadas') : 'Sin cambios'),
  rowCancelled: 'Edición de la fila cancelada',
  saveRow: 'Guardar fila',
  cancelRow: 'Cancelar edición de la fila',
  noneSelected: 'Ninguna celda seleccionada',
  rangeSelected: (rows, cols) => `Selección: ${n(rows, 'fila')} por ${n(cols, 'columna')}`,
  rangesSelected: (ranges, cells) => `Selección: ${n(ranges, 'rango')}, ${n(cells, 'celda')}`,
  rowsSelected: (rows) => n(rows, 'fila seleccionada', 'filas seleccionadas'),
  selectionSummary: ({ cells, numbers, sum, average, min, max }, show) =>
    numbers ? `Recuento: ${numbers}${numbers < cells ? ` de ${n(cells, 'celda')}` : ''} · Suma: ${show(sum)} · Promedio: ${show(average!)} · Mín.: ${show(min!)} · Máx.: ${show(max!)}` : `${n(cells, 'celda')}, sin números`,
  allSelected: (except) => (except ? `Todas las filas seleccionadas excepto ${n(except, 'fila')}` : 'Todas las filas seleccionadas'),
  filled: (cells, rejected = []) => `${n(cells, 'celda rellenada', 'celdas rellenadas')}${refused(rejected)}`,
  cleared: (cells, rejected = []) => `${n(cells, 'celda borrada', 'celdas borradas')}${refused(rejected)}`,
  fillMode: (rows, cols, rtl) =>
    `Modo de relleno desde ${n(rows, 'fila')} por ${n(cols, 'columna')}. Mayús con Flecha abajo o Flecha ${rtl ? 'izquierda' : 'derecha'} para ampliar, Mayús con Flecha arriba o Flecha ${rtl ? 'derecha' : 'izquierda'} para reducir, Enter para rellenar, Esc para cancelar.`,
  fillTarget: (count, down, rtl) => (count ? `Rellenar ${n(count, down ? 'fila' : 'columna')} hacia ${down ? 'abajo' : rtl ? 'la izquierda' : 'la derecha'}` : 'Nada que rellenar'),
  fillCancelled: 'Relleno cancelado',
  pasteNeedsRange: 'Para pegar, seleccione un solo rango rectangular',
  pasted: (written, rejected, cutRows, cutCols) => {
    const cut = [...(cutRows ? [n(cutRows, 'fila')] : []), ...(cutCols ? [n(cutCols, 'columna')] : [])];
    return `${n(written, 'celda pegada', 'celdas pegadas')}${refused(rejected)}${cut.length ? `. Sin pegar por falta de espacio: ${cut.join(' y ')}` : ''}`;
  },
  copyNeedsShape: 'No se pueden copiar estos rangos juntos: deben tener las mismas filas o las mismas columnas',
  copied: (rows, cols) => `Copiado: ${n(rows, 'fila')} por ${n(cols, 'columna')}`,
  cut: (cells, rejected = []) => `${n(cells, 'celda cortada', 'celdas cortadas')}${refused(rejected)}`,
  history,
  cannotSort: (header) => `El servidor no permite ordenar por ${header}`,
  maxSort: (max) => `El servidor ordena por ${n(max, 'columna')} como máximo`,
  noServerFilter: 'Sin filtro en el servidor',
  cannotFilter: (header) => `El servidor no permite filtrar por ${header}`,
  whereRefused: 'Filtro descartado: no se aplica a las filas',
  rowsFound: (rows) => n(rows, 'fila encontrada', 'filas encontradas'),
  found: (found, header, text) => (found ? `Coincidencia ${found.at} de ${found.count}, ${header}, ${text || 'vacío'}` : 'Sin coincidencias'),
  cannotSearch: 'La búsqueda no está disponible en esta cuadrícula',
  numberColumn: 'Fila',
  moveColumn: 'Mover',
  moveRow: (name) => `Mover ${name}`,
  moveUp: 'Subir',
  moveDown: 'Bajar',
  moveOut: 'Subir un nivel',
  moveIn: 'Mover dentro de la fila anterior',
  rowsMoved: (rows, place, target) => `${n(rows, 'fila movida', 'filas movidas')} ${placed(place)} ${target}`,
  moveSorted: 'No se pueden mover filas mientras la cuadrícula está ordenada. Quite primero el orden.',
  moveGrouped: 'No se pueden mover filas mientras la cuadrícula está agrupada. Desagrupe primero las filas.',
  moveRefused: 'No se puede mover la fila a ese lugar',
  detailColumn: 'Detalles',
  editValue: (header) => `Editar ${header}`,
  toggleDetail: (open, name) => `${open ? 'Mostrar' : 'Ocultar'} detalles de ${name}`,
  detailOf: (name) => `Detalles de ${name}`,
  openNote: 'Abrir nota',
  noteOn: (header) => `Nota de ${header}`,
  editNote: 'Editar',
  deleteNote: 'Eliminar',
  saveNote: 'Guardar',
  cancelNote: 'Cancelar',
  sortPriority: (header, priority) => `${header}, prioridad de orden ${priority}`,
  columnMenu: (header) => `Menú de la columna ${header}`,
  groupByColumn: 'Agrupar por esta columna',
  groupByUnit: (unit) => `Agrupar por ${UNITS[unit].toLowerCase()}`,
  ungroup: 'Desagrupar',
  rowsGrouped: (headers) => (headers.length ? `Filas agrupadas por ${headers.join(', ')}` : 'Sin agrupar'),
  sortAscending: 'Orden ascendente',
  sortDescending: 'Orden descendente',
  unsort: 'Quitar orden',
  pinLeft: 'Fijar a la izquierda',
  pinRight: 'Fijar a la derecha',
  unpin: 'Dejar de fijar',
  moveLeft: 'Mover a la izquierda',
  moveRight: 'Mover a la derecha',
  autosize: 'Ajustar ancho',
  resizeWithKeyboard: 'Cambiar tamaño con el teclado',
  hideColumn: 'Ocultar columna',
  manageColumns: 'Administrar columnas',
  columns: 'Columnas',
  filterValues: (header) => `Valores del filtro ${header}`,
  findValues: (header) => `Buscar valores de ${header}`,
  findPlaceholder: 'Buscar',
  selectValues: (found) => (found ? 'Seleccionar los encontrados' : 'Seleccionar todo'),
  valuesFound: (count) => (count ? `${count} ${count === 1 ? 'valor encontrado' : 'valores encontrados'}` : 'Ningún valor encontrado'),
  empty: '(vacío)',
  filterOperator: (header) => `Operador del filtro ${header}`,
  operator: (op) => ({ contains: 'contiene', notContains: 'no contiene', equals: 'igual a', notEquals: 'distinto de', startsWith: 'empieza por', endsWith: 'termina en' })[op],
  compareNumber: (op) => ({ equals: 'Igual a', notEquals: 'Distinto de', greaterThan: 'Mayor que', lessThan: 'Menor que' })[op],
  numberRange: 'Entre',
  isBlank: 'Está vacío',
  isNotBlank: 'No está vacío',
  relativeDates,
  filterCondition: 'Filtrar por condición',
  filter: (header) => `Filtro ${header}`,
  filterPlaceholder: 'Filtrar',
  minimum: (header) => `${header}, mínimo`,
  maximum: (header) => `${header}, máximo`,
  from: (header) => `${header}, desde`,
  to: (header) => `${header}, hasta`,
  dateRange: 'Entre',
  noDate: 'Sin fecha',
  hasDate: 'Con fecha',
  clearFilter: (header) => `Borrar filtro ${header}`,
  setFilter: (count) => (count === null ? 'Todo' : n(count, 'seleccionado')),
  setFilterName: (header, summary) => `Filtro ${header}: ${summary}`,
  pivotWeek: (day) => `Semana del ${day}`,
  pivotQuarter: (quarter, year) => `T${quarter} ${year}`,
  pivotRange: dates,
  pivotOutside: '(fuera del rango)',
  pivotUnreadable: '(ilegible)',
  pivotRowHeader: (headers) => headers.join(' / '),
  pivotCountUnique: 'recuento distinto',
  pivotShare: (show) => SHARES[show],
  pivotTooLarge: (maxCells) => `La tabla dinámica tiene más de ${maxCells} celdas. Limite el filtro o elija una unidad de fecha mayor.`,
  pivotPartialData: 'La tabla dinámica necesita todos los registros y solo se ha cargado una parte. El servidor no calcula esta tabla.',
  pivotFailed: (error) => `No se pudo cargar la tabla dinámica: ${reason(error)}`,
  pivotStale: 'La tabla dinámica no incluye los cambios posteriores al cálculo del servidor.',
  pivotOthers: 'Otros',
  pivotKept: (header, count, pick, by) => `${header} (${count} ${pick === 'largest' ? 'mayores' : 'menores'} por ${by})`,
  pivotTotal: (counted) => `Total (${counted === 'all' ? 'con los demás' : counted === 'none' ? 'sin los demás' : 'sin parte de los demás'})`,
  formatRange: (from, to) => (from === null ? `hasta ${to}` : to === null ? `desde ${from}` : `de ${from} a ${to}`),
  formatRank: (count, pick) => (count === 1 ? (pick === 'largest' ? 'el mayor' : 'el menor') : `uno de los ${count} ${pick === 'largest' ? 'mayores' : 'menores'}`),
  formatAverage: (side) => (side === 'over' ? 'por encima de la media' : 'por debajo de la media'),
  formatScale: 'Tono según el valor',
  formatBar: 'Longitud según el valor',
  formatTone: (tone) => ({ danger: 'Crítico', warning: 'Advertencia', success: 'Bien', info: 'Destacado', neutral: 'Neutro' })[tone],
  formatCell: (tone, rule) => (tone === null ? rule : `${tone}: ${rule}`),
  formatPlace: (percent) => `al ${percent} % entre el menor y el mayor`,
  formatShare: (percent) => `${percent} % del mayor`,
  formatRules: 'Reglas de formato',
  formatRulesOf: (header) => `Reglas de formato de ${header}`,
  formatNoRules: 'No hay reglas',
  formatNewRule: 'Regla nueva',
  formatKind: 'Celdas',
  formatKindName: (kind) => ({ match: 'Condición', largest: 'Números mayores', smallest: 'Números menores', over: 'Por encima de la media', under: 'Por debajo de la media', scale: 'Tono según el valor', bar: 'Longitud según el valor' })[kind],
  formatCount: 'Cuántas',
  formatMeaning: 'Significado',
  formatMeaningAt: (place) => ({ smallest: 'Significado del menor', middle: 'Significado del medio', largest: 'Significado del mayor' })[place],
  formatNoTone: 'Ninguno',
  formatNoMiddle: 'Sin medio',
  formatName: 'Nombre (opcional)',
  formatAdd: 'Añadir regla',
  formatDone: 'Listo',
  formatAct: (act, rule) => `${{ earlier: 'Aplicar antes', later: 'Aplicar después', delete: 'Eliminar regla' }[act]}: ${rule}`,
  formatSaid: (act, rule, position, count) => (act === 'deleted' ? `Regla eliminada: ${rule}. ${count} ${count === 1 ? 'regla' : 'reglas'}.` : `Regla ${act === 'added' ? 'añadida' : 'movida'}: ${rule}. Regla ${position} de ${count}.`),
  formatRefused: (why, max) => (why === 'value' ? 'Escriba el valor que se busca.' : why === 'count' ? `Escriba un número del 1 al ${max}.` : `Una tabla admite como máximo ${max} reglas.`),
  viewFilter: (column, filter) => (filter === null ? `${column}: sin filtro` : `${column}: ${filter}`),
  viewConditions: (conditions) => (conditions === null ? 'Sin condiciones' : `Condiciones: ${conditions}`),
  viewCondition: (column, filter, not) => (not ? `no (${column}: ${filter})` : `${column}: ${filter}`),
  viewJoined: (kind, conditions) => (conditions.length === 1 ? conditions[0]! : `(${conditions.join(kind === 'and' ? ' y ' : ' o ')})`),
  viewSorted: (columns) => (columns.length ? `Ordenado por ${columns.map(({ column, dir }) => `${column} ${dir === 'asc' ? 'ascendente' : 'descendente'}`).join(', después ')}` : 'Sin ordenar'),
  viewGrouped: (columns) => (columns.length ? `Agrupado por ${columns.map(({ column, unit }) => (unit ? `${column} (${{ day: 'día', week: 'semana', month: 'mes', quarter: 'trimestre', year: 'año' }[unit]})` : column)).join(', después ')}` : 'Sin agrupar'),
  viewColumns: (act, columns) => `${act === 'hidden' ? 'Columnas ocultas' : 'Columnas visibles'}: ${columns.join(', ')}`,
  viewRule: (act, column, rule) => `${act === 'added' ? 'Regla de formato' : 'Regla de formato eliminada'}: ${column}, ${rule}`,
  viewOther: (what) => ({ rules: 'Reglas de formato en otro orden', layout: 'Columnas movidas, fijadas o con otro ancho', calculated: 'Columnas calculadas modificadas' })[what],
  viewRefused: (part, why, column) => {
    const name = { answer: 'la respuesta', sort: 'ordenación', filters: 'filtro', where: 'condiciones', group: 'agrupación', columns: 'columnas', formatRules: 'regla de formato' }[part];
    if (why === 'column') return `No hay ninguna columna «${column ?? ''}»`;
    if (why === 'value') return `${column ?? ''} no tiene ese valor`;
    if (why === 'many') return `Demasiados a la vez: ${name}`;
    if (why === 'shape' || column === null) return `No se ha entendido: ${name}`;
    return `${why === 'server' ? 'El servidor no lo admite' : 'No es posible en esta columna'}: ${column}, ${name}`;
  },
};

const REST = { group: 'En un solo elemento, Otros', hide: 'Ocultos, incluidos en los totales', drop: 'Excluidos también de los totales' } as const;

const pivotPanel: LanguagePack['pivotPanel'] = {
  ...calculated,
  panel: 'Configuración de la tabla dinámica',
  zone: (zone) => ({ fields: 'Campos', rows: 'Filas', columns: 'Columnas', values: 'Valores' })[zone],
  toolbar: (zone) => `Acciones: ${zone}`,
  moveUp: 'Subir',
  moveDown: 'Bajar',
  settings: 'Configuración',
  remove: 'Quitar',
  settingsOf: (item) => `Configuración de ${item}`,
  addTo: (zone) => `Agregar a ${zone}`,
  moveTo: (zone) => `Mover a ${zone}`,
  groupBy: 'Agrupar por',
  unit: (unit) => UNITS[unit],
  summarizeBy: 'Resumir por',
  aggregate: (fn) => AGGREGATES[fn],
  ownAggregate: 'Fórmula de la columna',
  showAs: 'Mostrar como',
  share: (show) => (show === 'value' ? 'Valor' : capital(SHARES[show])),
  shownAs: (item, share) => `${item}, mostrar como: ${share}.`,
  dateLevel: (item, unit) => `${item} (${unit})`,
  rangesLevel: (item) => `${item} (rango)`,
  value: (item, fn) => `${fn} de ${item}`,
  from: (item) => `${item}, desde`,
  to: (item) => `${item}, hasta`,
  relativeDates,
  filterOperator: grid.filterOperator,
  dateRange: grid.dateRange,
  added: (item, zone, position, count) => `${item}: agregado a ${zone}, ${position} de ${count}.`,
  moved: (item, zone, position, count) => `${item}: movido a ${zone}, ${position} de ${count}.`,
  reordered: (item, up, position, count) => `${item}: movido hacia ${up ? 'arriba' : 'abajo'}, ${position} de ${count}.`,
  removed: (item, zone) => `${item}: quitado de ${zone}.`,
  grouped: (item, unit) => `${item}, agrupar por: ${unit}.`,
  summarized: (item, fn) => `${item}, resumir por: ${fn}.`,
  topMembers: 'Mostrar elementos',
  topCount: 'Cuántos',
  topBy: 'Ordenados por',
  topOthers: 'Los demás elementos',
  topPick: (pick) => ({ all: 'Todos', largest: 'Mayores', smallest: 'Menores' })[pick],
  topRest: (others) => REST[others],
  topLevel: (level, count, pick) => `${level}, ${count} ${pick === 'largest' ? 'mayores' : 'menores'}`,
  topSet: (field, count, pick, by, others) => (count === null ? `${field}: se muestran todos los elementos.` : `${field}: los ${count} ${pick === 'largest' ? 'mayores' : 'menores'} por ${by}. Los demás elementos: ${REST[others].toLowerCase()}.`),
};

const JOINS = { and: 'todas las condiciones', or: 'alguna condición' } as const;

const filterPanel: LanguagePack['filterPanel'] = {
  ...grid,
  panel: 'Filtro',
  group: (join, depth) => `Cumplir ${JOINS[join]}${depth === 1 ? '' : `, grupo de nivel ${depth}`}`,
  match: 'Cumplir',
  join: (join) => JOINS[join],
  condition: (position, count) => `Condición ${position} de ${count}`,
  column: 'Columna',
  compare: 'Comparación',
  is: 'es',
  isNot: 'no es',
  values: (header) => `Valores de ${header}`,
  addCondition: 'Agregar condición',
  addGroup: 'Agregar grupo',
  removeCondition: 'Quitar condición',
  removeGroup: 'Quitar grupo',
  added: (item, position, count) => `Agregado: ${item}, ${position} de ${count}.`,
  removed: (item) => `Quitado: ${item}.`,
  joined: (join) => `Cumplir ${join}.`,
  apply: 'Aplicar',
  applied: 'Filtro aplicado.',
  noColumns: 'Ninguna columna se puede filtrar de esta manera',
  notEditable: 'no se puede editar aquí',
};

const columnPanel: LanguagePack['columnPanel'] = {
  ...grid,
  findColumn: 'Buscar una columna',
  columnsFound: (count) => (count === 0 ? 'No se encontró ninguna columna' : count === 1 ? '1 columna encontrada' : `${count} columnas encontradas`),
  placeOf: (column) => `Posición de ${column}`,
  pinnedSide: (side) => (side === 'left' ? 'Fija a la izquierda' : 'Fija a la derecha'),
  showAllColumns: 'Mostrar todo',
  resetColumns: 'Restablecer',
  columnShown: (column) => `${column}: visible.`,
  columnHidden: (column) => `${column}: oculta.`,
  columnMoved: (column, up, position, count) => `${column}: movida hacia ${up ? 'arriba' : 'abajo'}, ${position} de ${count}.`,
  columnPinned: (column, side) => (side ? `${column}: fijada a la ${side === 'left' ? 'izquierda' : 'derecha'}.` : `${column}: ya no está fija.`),
  allColumnsShown: 'Se muestran todas las columnas.',
  columnsReset: 'Columnas restablecidas.',
  lastColumn: (column) => `${column} sigue visible: debe quedar una columna.`,
};

const refusals = {
  large: 'Este archivo es demasiado grande para importarlo.',
  locked: 'Este archivo tiene contraseña. Guarde una copia sin ella y elija esa copia.',
  kind: 'No es un archivo de Excel (.xlsx) ni CSV.',
  damaged: 'Este archivo está dañado y no se puede leer.',
  empty: 'Este archivo no tiene filas.',
};

const fileImport: LanguagePack['fileImport'] = {
  required: 'Falta un valor',
  number: (text) => `«${text}» no es un número`,
  date: (text) => `«${text}» no es una fecha`,
  option: (text, options, more) => `«${text}» no es ninguno de estos valores: ${options.join(', ')}${more ? ` y ${more} más` : ''}`,
  boolean: (text) => `«${text}» no es ni sí ni no`,
  reading: (text) => `«${text}» se puede leer de dos maneras`,
  cell: (text) => `El archivo tiene aquí el error ${text}`,
  refused: (why) => refusals[why],
};

const ambiguousTime = (zone: string): string => `Esta hora se repite en ${zone} y este campo solo puede guardar la primera`;
const shared: LanguagePack['timeEditor'] = {
  zone: (name, offset) => `${name} (UTC${offset})`,
  recordZone: (name, offset) => `Se guarda en ${name} (UTC${offset})`,
  incomplete: 'Escriba un valor completo',
  emptySegment: 'Vacío',
  floating: 'Misma hora en todas las zonas horarias',
  gap: (at) => `Hora inexistente por el cambio de hora, se usa ${at}`,
  start: (label) => `${label}, inicio`,
  end: (label) => `${label}, fin`,
  endBeforeStart: 'El fin es anterior al inicio',
  ambiguousTime,
  ambiguousDelete: (zone) => `Esta hora se repite en ${zone} y la serie solo puede omitir la primera`,
  rangeDays: (days) => n(days, 'día'),
  rangeTime: time,
  nonWorking: 'Día no laborable',
  workTotal: (hours, minutes, hoursPerDay) => `= ${time(hours, minutes)} de trabajo, a ${decimal.format(hoursPerDay)}\u00a0h por día`,
  elapsed: 'Tiempo transcurrido en horas y minutos',
  elapsedTotal: (hours, minutes) => `= ${time(hours, minutes)} de tiempo transcurrido`,
  units: { w: 'sem', d: 'd', h: 'h', m: 'min' },
  invalidWork: 'Escriba una duración como 1d 4h',
  invalidElapsed: 'Escriba horas y minutos, como 12h 30min',
  tooLarge: 'Valor demasiado grande para guardarlo',
  tooEarly: 'Fecha demasiado antigua para guardarla',
  pickTime: (label) => `Elegir hora: ${label}`,
  hours: 'Horas',
  minutes: 'Minutos',
  dayPeriod: 'a.\u00a0m. o p.\u00a0m.',
  setTime: 'Establecer hora',
  shortcuts: (label) => `Accesos rápidos: ${label}`,
  pickDate: (label) => `Elegir fecha: ${label}`,
  pickRange: (label) => `Elegir fechas: ${label}`,
  pickEnd: 'Inicio marcado. Elija la fecha de fin',
  picked: (date) => `Fecha elegida: ${date}`,
  pickedRange: (first, last) => `Fechas elegidas: ${dates(first, last)}`,
  previousMonth: 'Mes anterior',
  nextMonth: 'Mes siguiente',
  weekNumber: 'Sem.',
  week: (week) => `Semana ${week}`,
  loading: 'Cargando',
  pickMonth: (month) => `Todo el mes: ${month}`,
  pickYear: (year) => `Todo el año ${year}`,
  showMonth: 'Mes',
  showYear: 'Año',
  clear: (label) => `Borrar ${label}`,
  repeat: 'Repetición',
  frequency: (freq) => (freq ? { YEARLY: 'Cada año', MONTHLY: 'Cada mes', WEEKLY: 'Cada semana', DAILY: 'Cada día', HOURLY: 'Cada hora', MINUTELY: 'Cada minuto' }[freq] : 'No se repite'),
  interval: (freq) => `Intervalo en ${{ YEARLY: 'años', MONTHLY: 'meses', WEEKLY: 'semanas', DAILY: 'días', HOURLY: 'horas', MINUTELY: 'minutos' }[freq]}`,
  weekdays: 'Días',
  weekday: (day) => ({ MO: 'Lunes', TU: 'Martes', WE: 'Miércoles', TH: 'Jueves', FR: 'Viernes', SA: 'Sábado', SU: 'Domingo' })[day],
  month: 'Mes',
  monthName: (month) => ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][month - 1]!,
  repeatsOn: 'Repetir según',
  repeatsOnKind: (kind) => (kind === 'day' ? 'El día del mes' : 'El día de la semana'),
  monthDay: 'Día',
  occurrence: 'Posición en el mes',
  ordinal: (nth) => ({ 1: 'Primer', 2: 'Segundo', 3: 'Tercer', 4: 'Cuarto', [-1]: 'Último' })[nth]!,
  weekdayOfMonth: 'Día de la semana',
  noSuchDay: 'Este mes no tiene ese día',
  ends: 'Finaliza',
  ending: (kind) => ({ never: 'Nunca', count: 'Después de varias veces', until: 'En una fecha' })[kind],
  count: 'Número de veces',
  until: 'Última fecha',
  wholeNumber: 'Escriba un número entero igual o mayor que 1',
  noWeekday: 'Elija al menos un día',
  untilBeforeStart: 'La última fecha es anterior al inicio',
  keptParts: (parts) => `Otras reglas de repetición, sin cambios: ${parts}`,
  exceptions: 'Fechas omitidas',
  exceptionDate: 'Fecha que se omite',
  addException: 'Omitir fecha',
  removeException: (date) => `Quitar ${date}`,
  pickUntil: 'Elegir la última fecha',
  pickException: 'Elegir la fecha que se omite',
};

const LINKS = { FS: 'fin a inicio', SS: 'inicio a inicio', FF: 'fin a fin', SF: 'inicio a fin' } as const;
/** Up to three names, and how many more. */
const someOf = (names: readonly string[]): string => `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` y ${names.length - 3} más` : ''}`;
const CONSTRAINTS = {
  ASAP: 'lo antes posible',
  ALAP: 'lo más tarde posible',
  SNET: 'no iniciar antes del',
  SNLT: 'no iniciar después del',
  FNET: 'no finalizar antes del',
  FNLT: 'no finalizar después del',
  MSO: 'debe iniciar el',
  MFO: 'debe finalizar el',
} as const;
const LENGTHS = { work: (m: number) => formatWorkDuration(m, 480, shared.units), clock: (m: number) => formatWorkDuration(m, 1440, shared.units) };
type Lengths = typeof LENGTHS;
const dayOf = (t: Minute): string => formatMinute(t).slice(0, 10);
const startText = (b: BarInfo): string => (b.dateOnly ? dayOf(b.start) : formatMinute(b.start));
const endText = (b: BarInfo): string => (b.dateOnly ? dayOf((b.end - 1) as Minute) : formatMinute(b.end));
const dateText = (b: BarInfo, t: Minute, end = false): string => (b.dateOnly && t % 1440 === 0 ? dayOf((end ? t - 1 : t) as Minute) : formatMinute(t));
const datesText = (b: BarInfo): string => (b.single ? (b.single === 'end' ? `fin ${endText(b)}` : `inicio ${startText(b)}`) : b.kind === 'milestone' ? startText(b) : `inicio ${startText(b)}, fin ${endText(b)}`);
const lengthText = (b: Pick<BarInfo, 'duration' | 'elapsed'>, write: Lengths): string => (b.elapsed ? `${write.clock(b.duration)} de tiempo transcurrido` : write.work(b.duration));
const planText = (word: string, b: BarInfo, start: Minute | undefined, end: Minute | undefined): string =>
  start === undefined || end === undefined ? '' : `, ${word} ${b.kind === 'milestone' ? dateText(b, start) : dates(dateText(b, start), dateText(b, end, true))}`;
const workText = (b: BarInfo, write: Lengths): string =>
  b.actualStart === undefined ? '' : `, inicio real ${dateText(b, b.actualStart)}${b.actualEnd !== undefined ? `, fin real ${dateText(b, b.actualEnd, true)}` : b.remaining === undefined ? '' : `, trabajo restante ${write.work(b.remaining)}`}`;
/** All a bar says after its dates: its work, plans, deadline, constraints and state. */
const restText = (b: BarInfo, write: Lengths): string =>
  [
    workText(b, write),
    planText('línea base', b, b.baselineStart, b.baselineEnd),
    ...(b.baselines ?? []).slice(b.baselineStart === undefined ? 0 : 1).map((x) => planText(x.name === undefined ? 'línea base' : `línea base ${x.name}`, b, x.start, x.end)),
    planText('programación alternativa', b, b.alternativeStart, b.alternativeEnd),
    b.deadline === undefined ? '' : `, fecha límite ${dateText(b, b.deadline, true)}${b.late ? ', fecha límite superada' : ''}`,
    ...[b.constraint, b.secondConstraint].map((c) => (c && c.type !== 'ASAP' ? `, ${CONSTRAINTS[c.type]}${'date' in c ? ` ${dateText(b, c.date, c.type[0] === 'F' || c.type === 'MFO')}` : ''}` : '')),
    b.conflict ? ', conflicto de programación' : '',
    b.inactive ? ', tarea inactiva' : '',
    b.manual ? ', programación manual' : '',
    b.critical ? ', en la ruta crítica' : '',
    b.unloaded?.length ? `, a la espera de predecesoras no cargadas: ${b.unloaded.map((u) => `${u.name ?? String(u.id)}${u.start === undefined || u.end === undefined ? '' : ` ${dates(formatMinute(u.start), formatMinute(u.end))}`}`).join(', ')}` : '',
    b.selected ? ', tarea seleccionada' : '',
  ].join('');
const linkText = (l: LinkInfo, write: Lengths): string =>
  `${l.name} (${LINKS[l.type]}${l.lag ? `, desfase ${l.lagUnit === 'percent' ? `${l.lag}\u00a0%` : l.lagUnit === 'elapsed' ? `${write.clock(l.lag)} de tiempo transcurrido` : write.work(l.lag)}` : ''}${l.unscheduled ? ', sin programar' : ''})`;
const moving = (count: number): string => (count ? `, ${n(count, 'otra tarea se mueve', 'otras tareas se mueven')}` : '');
const movedToo = (count: number): string => (count ? `, ${n(count, 'otra tarea movida', 'otras tareas movidas')}` : '');

const gantt: LanguagePack['gantt'] = {
  timeline: 'Línea de tiempo',
  splitter: 'Cambiar tamaño de la cuadrícula y la línea de tiempo',
  bar: (b, write = LENGTHS) =>
    b.single
      ? `${b.name}, ${b.kind === 'milestone' ? 'hito, ' : ''}${datesText(b)}, sin ${b.single === 'end' ? 'inicio' : 'fin'}${restText(b, write)}`
      : b.kind === 'milestone'
        ? `${b.name}, hito, ${startText(b)}${restText(b, write)}`
        : `${b.name}, ${b.kind === 'summary' ? 'tarea de resumen, ' : ''}${datesText(b)}, duración ${lengthText(b, write)}${b.hidden ? `, ${write.clock(b.hidden)} sin mostrar` : ''}${b.segments ? `, ${n(b.segments, 'segmento')}` : ''}${restText(b, write)}${b.rollup?.length ? `, incluye ${b.rollup.map((r) => `${r.name} ${r.start === r.end ? dateText(b, r.start) : dates(dateText(b, r.start), dateText(b, r.end, true))}`).join(', ')}` : ''}`,
  segment: (s, write = LENGTHS) => `Segmento ${s.index} de ${s.count}, inicio ${formatMinute(s.start)}, fin ${formatMinute(s.end)}, duración ${lengthText(s, write)}`,
  links: (p, s, write = LENGTHS) => [p.length ? `Predecesoras: ${p.map((l) => linkText(l, write)).join(', ')}.` : '', s.length ? `Sucesoras: ${s.map((l) => linkText(l, write)).join(', ')}.` : ''].filter(Boolean).join(' '),
  affected: (count) => n(count, 'tarea se mueve', 'tareas se mueven'),
  moveMode: (b) =>
    b.single
      ? `Moviendo ${b.name}, sin ${b.single === 'end' ? 'inicio' : 'fin'}. Teclas de flecha para mover el ${b.single === 'end' ? 'fin' : 'inicio'} un paso, Enter para guardar, Esc para cancelar.`
      : `Moviendo ${b.name}. Teclas de flecha para mover un paso, Mayús con las flechas para cambiar el fin, Alt con las flechas para cambiar el inicio, Enter para guardar, Esc para cancelar.`,
  editAt: (b, count, mode, write = LENGTHS) =>
    `${mode === 'resize-end' ? `fin ${endText(b)}, duración ${lengthText(b, write)}` : mode === 'resize-start' ? `inicio ${startText(b)}, duración ${lengthText(b, write)}` : datesText(b)}${moving(count)}`,
  saved: (b, count) => `Guardado: ${b.name}, ${datesText(b)}${movedToo(count)}`,
  finishMoved: (before, after) => `fin del proyecto: pasa del ${before} al ${after}`,
  linked: (a, b, t) => `Vínculo creado: ${a} hacia ${b}, ${LINKS[t]}`,
  linkSelected: (a, b, t) => `Vínculo ${a} hacia ${b}, ${LINKS[t]}. Supr para eliminarlo, Esc para quitar la selección.`,
  loadSelected: (tasks) => `${n(tasks.length, 'tarea')}${tasks.length ? ': ' : ''}${tasks.slice(0, 5).join(', ')}${tasks.length > 5 ? ` y ${tasks.length - 5} más` : ''}`,
  unlinked: (count, a, b, t) => (count > 1 ? `${count} vínculos eliminados` : `Vínculo eliminado: ${a} hacia ${b}, ${LINKS[t]}`),
  unlink: 'Eliminar vínculo',
  legend: (part) =>
    ({
      task: 'Tarea',
      critical: 'Tarea crítica',
      summary: 'Tarea de resumen',
      milestone: 'Hito',
      progress: 'Progreso',
      actual: 'Trabajo realizado',
      baseline: 'Línea base',
      alternative: 'Programación alternativa',
      slack: 'Holgura',
      deadline: 'Fecha límite',
      link: 'Vínculo',
      today: 'Hoy',
      statusDate: 'Fecha de estado',
      progressLine: 'Línea de progreso',
    })[part],
  cancelled: (name) => `Cancelado, sin cambios: ${name}`,
  linkMode: (source) => `Creando un vínculo desde ${source}. Flecha arriba y Flecha abajo para elegir la tarea sucesora, Flecha izquierda y Flecha derecha para cambiar el tipo, Enter para guardar, Esc para cancelar.`,
  linkAt: (a, b, t) => `${a} hacia ${b}, ${LINKS[t]}`,
  statusDate: (at, project) => `Fecha de estado${project === undefined ? '' : ` de ${project}`}: ${formatMinute(at)}`,
  progressMode: (b, p) => `Cambiando el progreso de ${b.name}, ${percent(p)}. Teclas de flecha para cambiarlo un 10\u00a0%, Mayús con las flechas un 1\u00a0%, Enter para guardar, Esc para cancelar.`,
  progressAt: percent,
  progressSaved: (name, p) => `Guardado: ${name}, progreso ${percent(p)}`,
  moved: (name, place, target) => `Movido: ${name}, ${placed(place)} ${target}`,
  copied: (count) => n(count, 'tarea copiada', 'tareas copiadas'),
  cut: (count) => `${n(count, 'tarea cortada', 'tareas cortadas')}. Al pegar se ${count === 1 ? 'mueve' : 'mueven'}`,
  pasted: (count, links) => `${n(count, 'tarea pegada', 'tareas pegadas')}${links ? `, ${n(links, 'vínculo')}` : ''}`,
  pasteNothing: 'Nada que pegar',
  history,
  zoom: (level) => `Nivel de zoom ${level}`,
  cannotSplit: (name) => `No se dividió: ${name} no tiene trabajo a un lado de esa hora`,
  alternativeShown: (count) => `Programación alternativa visible, ${n(count, 'tarea')}`,
  alternativeCleared: 'Programación alternativa borrada',
  recalculated: (count) => `Programación recalculada, ${count ? n(count, 'tarea cambiada', 'tareas cambiadas') : 'ninguna tarea cambiada'}`,
  loadPanel: 'Carga de recursos',
  load: (l, write = LENGTHS) => `${l.resource}, ${formatMinute(l.start)}, ${write.work(l.load)} de ${write.work(l.available)}${l.over ? ', con sobreasignación' : ''}`,
  quarter: (quarter, year) => `T${quarter} ${year}`,
  groupDates: (start, end, dateOnly) => dates(dateOnly ? dayOf(start) : formatMinute(start), dateOnly ? dayOf((end - 1) as Minute) : formatMinute(end)),
  resourceColumn: 'Recurso',
  wbsColumn: 'EDT',
  predecessorColumn: 'Predecesoras',
  durationColumn: 'Duración',
  notDuration: (text) => `«${text}» no es una duración como 1d 4h`,
  notElapsed: (text) => `«${text}» es tiempo transcurrido, que esta tarea no admite`,
  baselineColumn: (side, name) => `Variación de ${{ start: 'inicio', end: 'fin', duration: 'duración' }[side]}${name === undefined ? '' : ` (${name})`}`,
  newTask: 'Nueva tarea',
  branchLoading: 'Cargando subtareas',
  branchFailed: 'No se pudieron cargar las subtareas',
  notPredecessor: (item, text, problem) => `Elemento ${item}, ${text}: ${problem === 'task' ? 'ninguna tarea tiene ese nombre' : problem === 'type' ? 'el tipo no es FS, SS, FF o SF' : 'el desfase no es una duración como +1d o -4h'}`,
  unknownResource: (name) => `Ningún recurso se llama ${name}`,
  notUnits: (text) => `«${text}» no es un porcentaje de asignación como 50\u00a0%`,
  units: shared.units,
  elapsed: 't',
  refused(r, name) {
    const why = (): string => {
      switch (r.kind) {
        case 'duplicate':
          return 'el vínculo ya existe';
        case 'self':
          return 'una tarea no se puede vincular consigo misma';
        case 'subtree':
          return 'una tarea no se puede mover dentro de sus propias subtareas';
        case 'cycle':
          return `dependencia circular ${[...(r.cycles[0]?.tasks ?? []), r.cycles[0]?.tasks[0]].filter((t) => t !== undefined).map(name).join(' > ')}`;
        case 'conflict':
          return `conflicto con ${r.conflicts.map((c) => name(c.task)).join(', ')}`;
        case 'end-before-start':
          return `el fin sería anterior al inicio en ${r.tasks.map(name).join(', ')}`;
        case 'no-working-time':
          return `no quedaría tiempo de trabajo en ${r.tasks.map(name).join(', ')}`;
        case 'actual':
          return `${r.tasks.length === 1 ? 'tarea ya iniciada o finalizada' : 'tareas ya iniciadas o finalizadas'}, ${r.tasks.map(name).join(', ')}`;
      }
    };
    return `No se guardó: ${why()}`;
  },
  readOnly: (name) => `${name} es de solo lectura`,
  cannotDrop: (name) => `No se puede soltar ${name} aquí`,
  overlap: (task, resource, start, end) => `No se guardó: ${task} se superpondría en ${resource}, ${dates(formatMinute(start), formatMinute(end))}`,
  conflictTitle: 'Conflicto de programación',
  conflictText: (task, c, to) => `En este lugar, la tarea ${task} incumple su restricción (${CONSTRAINTS[c.type]} ${formatMinute(c.date)}) y pasa al ${formatMinute(to)}.`,
  conflictCancel: 'Cancelar',
  conflictRemove: (count) => (count === 1 ? 'Quitar la restricción' : `Quitar ${count} restricciones`),
  conflictMove: (count) => (count === 1 ? 'Mover la restricción a la nueva fecha' : `Mover ${count} restricciones a las nuevas fechas`),
  editTask: (name) => `Editar ${name}`,
  save: 'Guardar',
  nameField: 'Nombre',
  datesField: 'Fechas',
  progressField: 'Progreso (%)',
  constraintField: 'Restricción',
  noConstraint: 'Ninguna',
  constraintDate: 'Fecha de restricción',
  secondConstraintField: 'Segunda restricción',
  secondConstraintDate: 'Fecha de la segunda restricción',
  constraintName: (type) => capital(CONSTRAINTS[type]),
  editSaved: (name, count) => `Guardado: ${name}${movedToo(count)}`,
  generalSection: 'General',
  assignmentSection: 'Asignaciones',
  linkSection: 'Dependencias',
  calendarSection: 'Calendario y restricciones',
  unitsField: 'Unidades (%)',
  workField: 'Trabajo',
  totalWork: 'Trabajo total',
  taskField: 'Tarea',
  linkTypeField: 'Tipo',
  lagField: 'Desfase',
  linkTypeName: (type) => LINKS[type],
  successorField: 'Sucesoras',
  addAssignment: 'Añadir recurso',
  addPredecessor: 'Añadir predecesora',
  addSuccessor: 'Añadir sucesora',
  removeRow: (name) => `Quitar ${name}`,
  calendarField: 'Calendario',
  ownCalendarNone: 'Calendario predeterminado',
  calendarName: (key) => key,
  saveEffect: ({ dates, finish, moves, writes }) =>
    [dates && `Al guardar: comienzo ${dates.start}, fin ${dates.end}.`, moves.length > 0 && `Mueve ${someOf(moves)}.`, finish && `El fin del proyecto pasa del ${finish.before} al ${finish.after}.`, writes.length > 0 && `Cambia los vínculos de ${someOf(writes)}.`].filter(Boolean).join(' '),
  notHours: (text) => `«${text}» no es un número de horas como 4 o 4h 30m`,
  planChange: (kind) => ({ added: 'Añadida', removed: 'Eliminada', moved: 'Movida', changed: 'Cambiada' })[kind],
  planColumn: (column) => ({ change: 'Cambio', before: 'Antes', after: 'Después' })[column],
  planField: (field) =>
    ({ name: 'Nombre', kind: 'Tipo', parent: 'Tarea de resumen', dates: 'Fechas', duration: 'Duración', segments: 'Segmentos', progress: 'Progreso', constraint: 'Restricción', secondConstraint: 'Segunda restricción', calendar: 'Calendario', deadline: 'Fecha límite', manual: 'Programada a mano', active: 'Activa', actualStart: 'Comienzo real', actualEnd: 'Fin real', remaining: 'Trabajo restante', work: 'Trabajo', fixed: 'Valor fijo', projectKey: 'Proyecto', predecessors: 'Predecesora', assignments: 'Recurso' })[field],
  planFlag: (on) => (on ? 'Sí' : 'No'),
  planRestored: (count, moved, left) => `${count ? n(count, 'tarea restaurada', 'tareas restauradas') : 'No se restauró nada'}${movedToo(moved)}${left ? `, ${n(left, 'elemento no se pudo restaurar', 'elementos no se pudieron restaurar')}` : ''}`,
  planLeft: ({ kind, task, other, fields }) =>
    ({
      link: `${task}: sin vínculo desde ${other}, que ya no existe`,
      assignment: `${task}: sin asignar a ${other}, que ya no existe`,
      parent: `${task}: sin tarea de resumen, porque ${other} ya no existe`,
      loop: `${task}: no se movió a ${other}, que es una de sus subtareas`,
      children: `${task}: no se eliminó, porque quedan subtareas en ella`,
      locked: `${task} es de solo lectura`,
      schedule: `${task}: la programación automática dio otros valores: ${fields?.join(', ')}`,
    })[kind],
  levelReason: (reason, task) =>
    `${task} ${{
      started: 'ya ha empezado',
      pinned: 'tiene una fecha fija',
      split: 'está dividida',
      early: 'empieza antes del periodo nivelado',
      capacity: 'necesita más de lo que hay en cualquier fecha del periodo nivelado',
      slack: 'no tiene holgura suficiente para un hueco libre',
      schedule: 'incumpliría una restricción en un hueco libre',
      range: 'no encuentra un hueco libre en el periodo nivelado',
      pushed: 'termina ahora después del periodo nivelado',
    }[reason]}`,
  totals: 'Totales',
  total: (t) => `${t.label}, ${t.from}${t.to ? ` a ${t.to}` : ''}${t.value && `: ${t.value}`}${t.need ? ` de ${t.need}` : ''}${t.short ? `, faltan ${t.short}` : ''}`,
  totalFrom: 'Desde',
  totalTo: 'Hasta',
  totalNeed: (label) => `${label}, necesario`,
  shownRange: 'Rango visible',
  shown: (from, to) => `${from} a ${to}`,
  zoomIn: 'Acercar',
  zoomOut: 'Alejar',
  jumpTo: (name, from) => `Ir a ${name}, ${from}`,
  jumped: (name, from, to) => `${name}, ${from} a ${to}, a la vista`,
};

type View = Parameters<LanguagePack['scheduler']['view']>[0];
const VIEWS: Readonly<Record<View, string>> = {
  day: 'Día',
  week: 'Semana',
  'week-agenda': 'Agenda semanal',
  'month-list': 'Lista del mes',
  'day-timeline': 'Línea de tiempo por día',
  month: 'Mes',
  year: 'Año',
  agenda: 'Agenda',
  grid: 'Cuadrícula',
  'resource-day': 'Día por recurso',
  'resource-week': 'Semana por recurso',
  'resource-two-weeks': '2 semanas por recurso',
  'resource-month': 'Mes por recurso',
  'resource-period': 'Período por recurso',
  units: 'Recursos en columnas',
  'units-period': 'Recursos por día',
  period: 'Período',
};
/** A step of a view with `anterior` or `siguiente`. */
const step = (view: View, days: number, word: string): string =>
  view === 'agenda' ? `${n(days, 'día')} ${word}${days === 1 ? '' : word === 'anterior' ? 'es' : 's'}` : view === 'resource-two-weeks' ? `2 semanas ${word}${word === 'anterior' ? 'es' : 's'}` : `${view === 'units' || view.endsWith('day') ? 'Día' : view === 'grid' || view === 'month-list' || view.endsWith('month') ? 'Mes' : view === 'year' ? 'Año' : view.endsWith('period') ? 'Período' : 'Semana'} ${word}`;
const nth = (at: number, day: string): string =>
  at < -2 ? `${-at}.º ${day} desde el final` : `${at === -1 ? 'último' : at === -2 ? 'penúltimo' : (['primer', 'segundo', 'tercer', 'cuarto', 'quinto'][at - 1] ?? `${at}.º`)} ${day}`;
const SHIFT = ', con Mayús para cambiar el fin';
const SIDEWAYS = 'Flecha izquierda y Flecha derecha';
const UPRIGHT = 'Flecha arriba y Flecha abajo';
const EVENT_KEYS = 'F2 para editarlo, Supr para eliminarlo.';
const place = (resource: string | undefined): string => (resource === undefined ? '' : `${resource}, `);
const event = (count: number): string => n(count, 'evento');

const scheduler: LanguagePack['scheduler'] = {
  scheduler: 'Planificador',
  viewGroup: 'Vista',
  groups: 'Grupos',
  readOnlyGroup: 'solo lectura',
  readOnly: (title) => `${title} es de solo lectura`,
  cannotDrop: (title) => `No se puede soltar ${title} aquí`,
  repeating: (title) => `${title} se repite. Cambie su horario en una vista de calendario`,
  today: 'Hoy',
  view: (view) => VIEWS[view],
  previous: (view, days) => step(view, days, 'anterior'),
  next: (view, days) => step(view, days, 'siguiente'),
  weeks: (count, part) => (part === 'previous' ? (count === 1 ? 'Semana anterior' : `${count} semanas anteriores`) : part === 'next' ? (count === 1 ? 'Semana siguiente' : `${count} semanas siguientes`) : count === 1 ? '1 semana' : `${count} semanas`),
  weeksEdge: (side, count, title, when) => `${side === 'start' ? 'Inicio' : 'Fin'} de la vista ${count === 1 ? '1 semana' : `${count} semanas`}. ${title}, ${when}`,
  viewShown: (view, title) => `Vista ${VIEWS[view]}, ${title}`,
  help(layout, snap, create) {
    const slot = (arrows: string): string => `Esc en un evento para ir a su franja horaria: ${arrows}${create ? ', Enter para crear un evento' : ''}, E o Mayús+E para ir al evento siguiente o anterior.`;
    const pick = (moves: string): string => `Espacio en un evento para seleccionarlo, Enter para moverlo: ${moves}. ${EVENT_KEYS}`;
    switch (layout) {
      case 'time':
        return `Teclas de flecha para pasar de un evento a otro, de un día a otro y a la fila de todo el día. Espacio en un evento para seleccionarlo, Enter para moverlo, ${EVENT_KEYS} ${slot(`teclas de flecha para avanzar ${snap} minutos o un día`)}`;
      case 'month':
        return `Teclas de flecha para pasar de un día a otro, o de un evento a otro dentro de un día y entre días. Inicio y Fin para ir al primer y al último evento del día. Espacio en un evento para seleccionarlo, Enter para moverlo, ${EVENT_KEYS} Al moverlo, Mayús con una flecha para cambiar el fin. Esc en un evento para ir a su día: E o Mayús+E para ir al evento siguiente o anterior${create ? ', Enter para crear un evento' : ''}.`;
      case 'year':
        return 'Teclas de flecha para pasar de un día a otro, Re Pág y Av Pág para pasar de un mes a otro. Enter o Espacio en un día para mostrar sus eventos.';
      case 'timeline':
        return `${SIDEWAYS} para pasar de un evento a otro de un recurso, ${UPRIGHT} para ir al evento más cercano de otro recurso. ${pick(`${SIDEWAYS} para moverlo en el tiempo${SHIFT}, ${UPRIGHT} para pasarlo a otro recurso`)} ${slot('teclas de flecha para avanzar un paso o un recurso')}`;
      case 'units':
        return `${UPRIGHT} para pasar de un evento a otro de un recurso y a la fila de todo el día, ${SIDEWAYS} para ir al evento más cercano de otro recurso. ${pick(`${UPRIGHT} para moverlo ${snap} minutos${SHIFT}, ${SIDEWAYS} para pasarlo a otro recurso`)} ${slot(`${UPRIGHT} para avanzar ${snap} minutos, ${SIDEWAYS} para cambiar de recurso`)}`;
      case 'units-period':
        return `Cada columna es un recurso en un día. ${UPRIGHT} para pasar de un evento a otro de una columna y a la fila de todo el día, ${SIDEWAYS} para ir al evento más cercano de otra columna, con Ctrl o Cmd a la misma columna del día o recurso siguiente. ${pick(`${UPRIGHT} para moverlo ${snap} minutos${SHIFT}, ${SIDEWAYS} para pasarlo a otra columna`)} ${slot(`${UPRIGHT} para avanzar ${snap} minutos, ${SIDEWAYS} para cambiar de columna`)}`;
      case 'day-timeline':
        return `${SIDEWAYS} para pasar de un evento a otro de un día, ${UPRIGHT} para ir al evento más cercano de otro día. ${pick(`${SIDEWAYS} para moverlo ${snap} minutos${SHIFT}, ${UPRIGHT} para moverlo un día`)} ${slot(`${SIDEWAYS} para avanzar ${snap} minutos, ${UPRIGHT} para avanzar un día`)}`;
      case 'agenda':
        return `${UPRIGHT} para pasar de un evento a otro. Espacio para seleccionar un evento, Enter o ${EVENT_KEYS}`;
    }
  },
  time: 'Hora',
  times: 'Horario',
  allDay: 'Todo el día',
  period: range,
  allDayPeriod: (days) => `${days}, todo el día`,
  selected: 'seleccionado',
  slot: (when, resource) => `Franja horaria, ${place(resource)}${when}`,
  total: (when, total) => `${when}, total ${total}`,
  folded: (resource, collapsed, count) => `${resource}, grupo ${collapsed ? 'contraído' : 'expandido'}, ${n(count, 'recurso')}`,
  foldKeys: 'Menos para contraer el grupo de la fila, Más para expandirlo.',
  more: (count) => `+${count} más`,
  moreEvents: (count, when) => `+${event(count)} más, ${when}`,
  moreOnDay: (count, day) => `${event(count)} más el ${day}`,
  yearDay: (day, count) => `${day}, ${event(count)}`,
  monthListKeys: 'Las flechas eligen un día, Inicio y Fin el primer y el último día de su semana, Re Pág y Av Pág el mismo día de otro mes. Intro va a los eventos del día y Esc vuelve.',
  monthScrollKeys: 'Re Pág y Av Pág van al mismo día de otro mes. Las semanas continúan sin fin.',
  noEvents: 'No hay eventos',
  until: (at) => `Hasta ${at}`,
  continues: (day, before, after) => `parte del ${day}, ${before && after ? 'viene del día anterior y continúa al día siguiente' : before ? 'viene del día anterior' : 'continúa al día siguiente'}`,
  ends: (day) => `Fin: ${day}`,
  unassigned: 'Sin asignar',
  resource: 'Recurso',
  repeats(r) {
    if (!r) return 'se repite';
    const [one, many] = ({ YEARLY: ['año', 'años'], MONTHLY: ['mes', 'meses'], WEEKLY: ['semana', 'semanas'], DAILY: ['día', 'días'], HOURLY: ['hora', 'horas'], MINUTELY: ['minuto', 'minutos'] } as const)[r.freq];
    let out = `se repite cada ${r.interval === 1 ? one : `${r.interval} ${many}`}`;
    if (r.days.length) out += `, en ${r.days.map((d) => (d.nth === undefined ? d.name : `el ${nth(d.nth, d.name)}`)).join(', ')}`;
    if (r.monthDays.length) out += `, el día ${r.monthDays.join(', ')}`;
    if (r.count !== undefined) out += `, ${n(r.count, 'vez', 'veces')}`;
    else if (r.until !== undefined) out += `, hasta el ${r.until}`;
    return out;
  },
  newEvent: 'Nuevo evento',
  keys(k) {
    const shift = k.resize ? SHIFT : '';
    if (k.units) {
      const across = k.rows ? `${SIDEWAYS} para pasar a ${k.columns ? 'la columna siguiente, con Ctrl o Cmd a la misma columna del día o recurso siguiente' : 'otro recurso'}` : '';
      if (k.layout !== 'time') return across || 'Las teclas de flecha no lo mueven';
      return `${UPRIGHT} para mover ${k.snap} minutos${shift}${across ? `, ${across}` : ''}`;
    }
    if (k.days) return k.layout === 'time' ? `${SIDEWAYS} para mover ${k.snap} minutos${shift}, ${UPRIGHT} para mover un día` : `Teclas de flecha para mover un día${shift}`;
    if (k.lane) return `${SIDEWAYS} para mover ${k.layout === 'time' ? `${k.snap} minutos` : 'un día'}${shift}${k.rows ? `, ${UPRIGHT} para pasar a otro recurso` : ''}`;
    if (k.layout === 'time') return `${UPRIGHT} para mover ${k.snap} minutos${shift}, ${SIDEWAYS} para mover un día`;
    return k.layout === 'month' ? `Teclas de flecha para mover un día o una semana${shift}` : `${SIDEWAYS} para mover un día${shift}`;
  },
  moving: (title, keys) => `Moviendo ${title}. ${keys}. Enter para soltar, Esc para cancelar.`,
  creating: (when, keys, resource) => `Nuevo evento, ${place(resource)}${when}. ${keys}. Enter para crear, Esc para cancelar.`,
  edge: (side, view, title, when) => `${side === 'start' ? 'Inicio' : 'Fin'} de la vista ${VIEWS[view]}. ${title}, ${when}`,
  createCancelled: 'Creación cancelada',
  moveCancelled: 'Movimiento cancelado',
  keepsResources: (title) => `${title} se repite, por lo que conserva sus recursos`,
  created: (when, resource, denied) => `Evento creado, ${place(resource)}${when}${denied === undefined ? '' : `, sin asignar a ${denied}`}`,
  moved: (title, when, resource) => `Movido: ${title}, ${place(resource)}${when}`,
  copied: (count) => n(count, 'evento copiado', 'eventos copiados'),
  pasted: (count) => n(count, 'evento pegado', 'eventos pegados'),
  pasteNothing: 'Nada que pegar',
  group: (title, count) => `${title} y ${count} más`,
  notMoved: (title, resource) => `No se movió: ${title} no puede pasar a ${resource}`,
  overlap: (title, resource, when) => `No se movió: ${title} se superpondría en ${resource}, ${when}`,
  blocked: (when) => `No disponible: ${when}, franja bloqueada`,
  refused: (title) => `No se guardó: se rechazó el cambio de ${title}`,
  recurring: (action) => (action === 'edit' ? 'Editar evento periódico' : 'Eliminar evento periódico'),
  scopePrompt: (action, title) => (action === 'edit' ? `Aplicar el cambio de ${title} a:` : `Eliminar ${title}:`),
  scope: (scope) => ({ this: 'Solo este evento', following: 'Este evento y los siguientes', all: 'Todos los eventos' })[scope],
  scopeRefused: (label) => `No se puede aplicar «${label}»: la regla de repetición no puede expresar este movimiento, por ejemplo, el segundo martes movido un día. Elija otra opción o cancele.`,
  rdateRefused: (label) => `No se puede aplicar «${label}»: la serie también se repite en fechas agregadas, que esta opción no puede cambiar. Elija otra opción o cancele.`,
  exceptionsLost: (label, n) => `«${label}» elimina ${n === 1 ? 'un evento modificado por separado que la nueva regla ya no incluye' : `${n} eventos modificados por separado que la nueva regla ya no incluye`}. Elija la opción otra vez para continuar.`,
  editEvent: (title) => `Editar ${title}`,
  saved: (title) => `Guardado: ${title}`,
  deleted: (title) => `Eliminado: ${title}`,
  delete: 'Eliminar',
  cancel: 'Cancelar',
  save: 'Guardar',
  loading: 'Cargando eventos…',
  loadError: (message) => `No se pudieron cargar los eventos: ${message}`,
  retry: 'Reintentar',
  titleField: 'Título',
  startField: 'Inicio',
  endField: 'Fin',
  dateField: 'Fecha',
  timeField: 'Hora',
  allDayField: 'Todo el día',
  resourceField: 'Recurso',
  memberField: 'Calendario',
  recurrenceField: 'Regla de repetición',
  buffers: (before, after) => [before && `${n(before, 'minuto')} antes`, after && `${n(after, 'minuto')} después`].filter(Boolean).join(', '),
  bufferBeforeField: 'Minutos antes',
  bufferAfterField: 'Minutos después',
  zoneField: 'Zona horaria',
  links: (before, after) => [before.length ? `predecesores: ${before.join(', ')}` : '', after.length ? `sucesores: ${after.join(', ')}` : ''].filter(Boolean).join(', '),
  linkKeys: 'L en un evento para vincularlo con otro, K para elegir su siguiente vínculo.',
  linkMode: (source) => `Creando un vínculo desde ${source}. ${UPRIGHT} para elegir el evento sucesor, Re Pág y Av Pág para elegir uno de otra fila, ${SIDEWAYS} para cambiar el tipo, Enter para guardar, Esc para cancelar.`,
  linkAt: (a, b, t) => `${a} hacia ${b}, ${LINKS[t]}`,
  linkRefused: (why, a, b, circle) =>
    `Vínculo no creado: ${why === 'self' ? 'un evento no se puede vincular consigo mismo' : why === 'duplicate' ? `ya existe este vínculo de ${a} hacia ${b}` : why === 'cycle' ? `los vínculos formarían un bucle, ${circle.join(', ')}` : `${a} no se puede vincular con ${b}`}`,
  linkCancelled: 'Vínculo cancelado',
  linked: gantt.linked,
  linkSelected: gantt.linkSelected,
  unlinked: gantt.unlinked,
  unlink: 'Eliminar vínculo',
};

const card = (count: number): string => n(count, 'tarjeta');

const kanban: LanguagePack['kanban'] = {
  board: 'Tablero Kanban',
  help: (editable, related) =>
    `Espacio para tomar la tarjeta o las tarjetas seleccionadas, teclas de flecha para moverlas, Espacio para soltarlas, Esc para cancelar. Ctrl+Espacio para seleccionar.${editable ? ' Enter para editar la tarjeta.' : ''}${related ? ' R para ir a la siguiente tarjeta relacionada, Mayús+R a la anterior.' : ''}`,
  selected: 'seleccionada',
  dropPosition: 'Posición de destino',
  card: 'tarjeta',
  wip: (state, inLane) => `${{ at: 'límite alcanzado', over: 'límite superado', blocked: 'bloqueada' }[state]}${inLane ? ' en un carril' : ''}`,
  column: (label, count, limit, state) => `${label}, ${card(count)}${limit === null ? '' : `, límite ${limit}`}${state && `, ${state}`}`,
  lane: (label, count) => `${label}, ${card(count)}`,
  toggleColumn: (collapsed, label) => `${collapsed ? 'Expandir' : 'Contraer'} la columna ${label}`,
  toggleLane: (collapsed, label) => `${collapsed ? 'Expandir' : 'Contraer'} el carril ${label}`,
  cell: (name, shown, count, limit, state) => `${name}, ${shown < count ? `se muestran ${shown} de ${card(count)}` : card(count)}${limit === null ? '' : `, límite ${limit}`}${state && `, ${state}`}`,
  position: (name, index, of) => `${name}, posición ${index} de ${of}.`,
  refused(r, at) {
    switch (r.kind) {
      case 'wip':
        return `${at} admite ${card(r.limit)} como máximo. Con el movimiento habría ${r.count}.`;
      case 'unknown-column':
        return `${String(r.column)} no es una columna a la que se puedan mover tarjetas.`;
      case 'unknown-lane':
        return `${String(r.lane)} no es un carril al que se puedan mover tarjetas.`;
      case 'unknown-card':
        return 'Una de las tarjetas movidas ya no existe.';
      case 'stale':
        return 'El tablero cambió durante el movimiento. Inténtelo de nuevo.';
      case 'not-allowed':
        return 'Esta tarjeta no se puede colocar aquí.';
    }
  },
  dropBlocked: (why) => `No se puede soltar aquí. ${why}`,
  readOnly: (name) => `${name} es de solo lectura`,
  cards: card,
  pickedUp: (name, position) => `Moviendo ${name}. ${position} Teclas de flecha para mover, Espacio para soltar, Esc para cancelar.`,
  dropped: (name, position) => `Se soltó ${name} en ${position}`,
  notMoved: (name, position) => `No se movió ${name}, sigue en ${position}`,
  cannotMove: (name, why) => `No se puede mover ${name}. ${why}`,
  writeFailed: reason,
  moveCancelled: 'Movimiento cancelado.',
  sorted: 'El tablero está ordenado: las tarjetas mantienen ese orden dentro de una celda.',
  history,
  selection: (selected, count) => `${selected ? 'Seleccionada' : 'Sin seleccionar'}, ${count} en la selección.`,
  editCard: (name) => `Editar ${name}`,
  related: (count) => n(count, 'tarjeta relacionada', 'tarjetas relacionadas'),
  relatedCard: (index, of) => `Tarjeta relacionada ${index} de ${of}.`,
  noRelated: 'No se muestran tarjetas relacionadas.',
  addRelation: 'Agregar tarjeta relacionada',
  relation: (name, kind) => (kind === undefined ? name : `${name} (${kind})`),
  missingCard: (id) => `Tarjeta no encontrada ${String(id)}`,
  removeRelation: (relation) => `Quitar ${relation}`,
  relationChanged: (added, relation) => `${added ? 'Agregado' : 'Quitado'}: ${relation}.`,
  editDiscarded: 'Edición descartada: la tarjeta se eliminó.',
  overdue: 'Vencida',
  cancel: 'Cancelar',
  save: 'Guardar',
  columnKeys: 'Ctrl+Mayús+Flecha izquierda y Ctrl+Mayús+Flecha derecha para mover la columna, F2 para cambiarle el nombre.',
  columnName: (label) => `Nombre de la columna ${label}`,
  columnMoved: (label, position, count) => `Columna ${label} movida, ${position} de ${count}`,
  columnNotMoved: (label, position, count) => `Columna ${label} sin mover, ${position} de ${count}`,
  columnRenamed: (from, to) => `La columna ${from} ahora se llama ${to}`,
  columnRefused: (label, why) => why || `La columna ${label} no se puede cambiar de esa manera`,
};

const STEPS = { day: 'del día', week: 'de la semana', month: 'del mes', quarter: 'del trimestre' } as const;
const hours = (minutes: number): string => `${decimal.format(minutes / 60)}\u00a0h`;

/** "PDF, 1,2 MB": the only point between digits `fileDetail` writes is the decimal one. */
const detail: typeof fileDetail = (file) => fileDetail(file).replace(/(\d)\.(\d)/, '$1,$2');
const timelineView: LanguagePack['timelineView'] = {
  timeline: 'Línea de tiempo',
  lane: 'Carril',
  none: 'Ninguno',
  today: 'Hoy',
  previous: (preset) => `${UNITS[preset]} anterior`,
  next: (preset) => `${UNITS[preset]} siguiente`,
  preset: (preset) => UNITS[preset],
  presets: 'Unidad de tiempo',
  item: (title, when, lane) => `${title}, ${when}, ${lane}`,
  selected: 'seleccionado',
  predecessors: (titles) => `Predecesores: ${titles.join(', ')}`,
  untitled: 'Sin título',
  more: (count, lane, when) => `${n(count, 'elemento')} más, ${lane}, ${when}`,
  periods: 'Períodos',
  period: (name, when) => `${name}, ${when}`,
  keys: 'Teclas de flecha para pasar de un elemento a otro, Inicio y Fin para ir al primero y al último de un carril o una lista, Re Pág y Av Pág para avanzar una página. Espacio para seleccionar un elemento, Enter para moverlo, F2 para editar sus fechas y su carril.',
  moving: (title, periods) =>
    `Moviendo ${title}. ${SIDEWAYS} para moverlo, con Mayús para cambiar el fin, con Alt para cambiar el inicio. ${UPRIGHT} para cambiar de carril${periods ? ', Flecha arriba desde el primer carril para ir a los períodos' : ''}. Enter para soltar, Esc para cancelar.`,
  edge: (side, preset, title, when) => `${side === 'start' ? 'Inicio' : 'Fin'} ${STEPS[preset]}. ${title}, ${when}`,
  endUnchanged: (title, when) => `Fin sin cambios: ${title}, ${when}`,
  startUnchanged: (title, when) => `Inicio sin cambios: ${title}, ${when}`,
  undated: 'Sin fechas',
  moveCancelled: 'Movimiento cancelado',
  moved: (title, when, to) => `Movido: ${title}, ${when}, ${to}`,
  notMoved: (title, to) => `No se movió: ${title} no puede pasar a ${to}`,
  readOnly: (title) => `${title} es de solo lectura`,
  cannotDrop: (title) => `No se puede soltar ${title} aquí`,
  unschedule: 'Quitar fechas',
  unscheduled: (title) => `Movido: ${title}, sin fechas`,
  cannotClear: (title) => `No se movió: ${title} conserva sus fechas`,
  refused: (title, to) => `No se movió: se rechazó pasar ${title} a ${to}`,
  ambiguousTime,
  overlap: (title, lane, when) => `No se movió: ${title} se superpondría en ${lane}, ${when}`,
  load: (lane, when, load, available, over) => `${lane}, ${when}, ${hours(load)} de ${hours(available)}${over ? ', con sobreasignación' : ''}`,
  sum: (lane, when, sum) => `${lane}, ${when}, total ${sum}`,
  overCount: (lane, count) => `${lane}, ${n(count, 'celda')} con sobreasignación`,
  assigned: (when) => `asignación ${when}`,
  editItem: (title) => `Editar ${title}`,
  dateField: 'Fechas',
  timeField: 'Fechas y horas',
  save: 'Guardar',
  cancel: 'Cancelar',
  loading: 'Cargando elementos…',
  loadError: (message) => `No se pudieron cargar los elementos: ${message}`,
  retry: 'Reintentar',
};

const workCalendar: LanguagePack['workCalendar'] = {
  week: 'Horario semanal',
  exceptions: 'Días festivos y excepciones',
  ranges: 'Horario de un período',
  dayOff: 'No laborable',
  add: 'Agregar horas',
  remove: 'Quitar',
  edit: 'Editar',
  set: 'Aplicar',
  cancel: 'Cancelar',
  start: 'Inicio',
  end: 'Fin',
  from: 'Primer día',
  to: 'Último día',
  name: 'Nombre',
  also: 'Mismo horario en',
  addException: 'Agregar excepción',
  addRange: 'Agregar período',
  working: 'Laborable',
  year: 'Año',
  total: (count) => `${count}\u00a0h`,
  action: (verb, what) => `${verb} ${what}`,
  incomplete: 'Escriba las dos horas.',
  incompleteDate: 'Escriba los dos días.',
  emptyHours: 'El inicio y el fin son iguales.',
  overnight: (start, midnight, end) => `El horario pasa de la medianoche. Escriba ${range(start, midnight)} aquí y ${range(midnight, end)} en el día siguiente.`,
  overlapHours: 'Se superpone con otras horas de este día.',
  overlap: (what) => `Se superpone con ${what}.`,
  backwards: 'El último día es anterior al primero.',
  tooLong: 'Dura más de un año. Use el horario de un período.',
  tooLongRange: 'Dura más de cien años.',
  pending: 'Aplique o cancele primero esta entrada.',
  noWork: 'Este calendario no tiene tiempo de trabajo, por lo que no se puede programar ninguna tarea.',
  yearly: 'Cada año',
  untilYear: 'Hasta el año',
  writes: (years, days) => `Días que se agregan: ${days} en total, una vez al año. Número de años: ${years}.`,
  removeYearly: 'Quitar de todos los años',
  badYear: 'Escriba un año entre el del primer día y 9999.',
};

/** The one mark a view of the kit sets itself. Any other, and every kind, is the app's own text. */
const mark = (name: string): string => (name === 'critical' ? 'crítico' : name);
const node = (count: number | string): string => n(count, 'nodo');

/** What the graph waits for a press on. */
const PRESS = {
  connect: 'Pulse el nodo con el que vincular',
  parent: 'Pulse el nuevo elemento superior, o un lugar vacío para ninguno',
  end: 'Pulse el nodo al que va este extremo',
  move: 'Pulse el lugar al que va el nodo',
  resize: 'Pulse el lugar al que va este lado',
} as const;
/** The sides nodes line up at. */
const SIDE = { left: 'Borde izquierdo', center: 'Centro horizontal', right: 'Borde derecho', top: 'Borde superior', middle: 'Centro vertical', bottom: 'Borde inferior' } as const;
const ALIGN = { left: 'a la izquierda', center: 'al centro en horizontal', right: 'a la derecha', top: 'arriba', middle: 'al centro en vertical', bottom: 'abajo' } as const;

/** The edges that went along with the nodes of an edit. */
const links = (edges: number): string => (edges ? `, ${n(edges, 'vínculo')}` : '');
const graph: LanguagePack['graph'] = {
  graph: 'grafo',
  help: 'Teclas de flecha para ir al nodo más cercano en esa dirección, Inicio y Fin para ir al primer y al último nodo. ] y [ para ir a los vínculos salientes y entrantes. En un vínculo, Enter para ir al otro extremo, Esc para volver. Más y Menos para el zoom. L en un nodo para crear un vínculo: teclas de flecha para elegir el destino, K para elegir el tipo, Enter para vincular, Esc para cancelar. En un vínculo, K para cambiar el tipo, Supr para eliminarlo, F2 para abrir su editor si lo tiene. Enter en un nodo que se puede mover para moverlo: teclas de flecha para moverlo, Enter para guardar, Esc para cancelar. R en un nodo de tamaño ajustable para cambiar su tamaño del mismo modo. F2 en un nodo para abrir su editor si lo tiene, N para agregar un nodo donde se permita. Espacio para agregar un nodo a la selección o quitarlo, Mayús+Espacio para seleccionar los siguientes desde el último. En un nodo de grupo, Espacio para contraerlo o expandirlo, Ctrl+Espacio para seleccionarlo. Donde se pueden seleccionar nodos con un recuadro, Ctrl+A para seleccionarlos todos, Esc para borrar la selección. Al mover un nodo seleccionado se mueven todos los seleccionados. Ctrl+Enter en un nodo para pedir a la aplicación que lo abra. P en un nodo para elegir su nodo principal: teclas de flecha para elegir, Enter para guardar, Supr para quitar el nodo principal, Esc para cancelar.',
  zoom: (at) => `Zoom ${at}`,
  edge: (source, target, kind, marks = []) => `${source} hacia ${target}${[...(kind === undefined ? [] : [kind]), ...marks.map(mark)].map((m) => `, ${m}`).join('')}`,
  portHelp: 'Mientras se crea un vínculo, O para elegir el puerto del nodo alcanzado o del nodo de origen.',
  port: (name, port) => `${name}, ${port}`,
  connectFrom: (source) => `Creando un vínculo desde ${source}`,
  connectCancelled: 'Vínculo cancelado',
  saved: (edge) => `Guardado: ${edge}`,
  deleted: (edge) => `Eliminado: ${edge}`,
  deletedMerged: (edge, more, drawn) => `Eliminado: ${edge}, ${n(more, 'vínculo más sigue representado', 'vínculos más siguen representados')} por ${drawn}`,
  refused: (refusal, edge) =>
    `No se guardó, ${refusal ? { self: 'un nodo no se puede vincular consigo mismo', duplicate: 'ese vínculo ya existe', cycle: 'se formaría un bucle', 'read-only': 'los vínculos son de solo lectura' }[refusal.kind] : 'se rechazó el cambio'}: ${edge}`,
  save: 'Guardar',
  remove: 'Eliminar',
  cancel: 'Cancelar',
  moving: (name, x, y) => `Moviendo ${name}, ${x}, ${y}`,
  moved: (name, x, y) => `Movido: ${name}, ${x}, ${y}`,
  nodes: node,
  moveCancelled: 'Movimiento cancelado',
  collapsed: (group, hidden) => `Grupo contraído: ${group}, ${node(hidden)} dentro`,
  expanded: (group) => `Grupo expandido: ${group}`,
  grouping: (name) => `Eligiendo el nodo principal de ${name}`,
  inGroup: (name, group) => (group === undefined ? `${name} sin nodo principal` : `${name} dentro de ${group}`),
  groupCancelled: 'Cambio de nodo principal cancelado',
  parentReadOnly: (group) => `No se guardó, el grupo es de solo lectura aquí: ${group}`,
  resizing: (name, width, height) => `Cambiando el tamaño de ${name}, ${width} por ${height}`,
  resized: (name, width, height) => `Nuevo tamaño de ${name}: ${width} por ${height}`,
  resizeCancelled: 'Cambio de tamaño cancelado',
  edited: (name) => `Guardado: ${name}`,
  add: 'Agregar nodo',
  added: (label) => `Agregado: ${label}`,
  table: 'Tabla de datos',
  node: 'Nodo',
  values: 'Valores',
  incoming: 'Vínculos entrantes',
  outgoing: 'Vínculos salientes',
  end: (e) => {
    const more = [e.port, e.kind, ...e.marks.map(mark), e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name} (${more.join(', ')})` : e.name;
  },
  links: (incoming, outgoing) => [incoming.length ? `Vínculos desde ${incoming.join(', ')}.` : '', outgoing.length ? `Vínculos hacia ${outgoing.join(', ')}.` : ''].filter(Boolean).join(' '),
  readOnly: (name) => `${name} es de solo lectura`,
  selected: 'seleccionado',
  selection: (selected, count) => `${selected ? 'Seleccionado' : 'Sin seleccionar'}, ${count} en la selección.`,
  historyHelp: 'Ctrl+Z para deshacer, también con Mayús para rehacer.',
  removalHelp: 'Supr en un nodo para eliminarlo con sus vínculos. Si está seleccionado, se eliminan todos los nodos seleccionados.',
  clipboardHelp: 'Ctrl+C para copiar un nodo o los nodos seleccionados, Ctrl+V para pegarlos, Ctrl+D para duplicarlos. Ctrl+X para cortarlos donde se pueden eliminar nodos.',
  history,
  removed: (name, edges) => `Eliminado: ${name}${links(edges)}`,
  copied: (name) => `Copiado: ${name}`,
  pasted: (name, edges) => `Pegado: ${name}${links(edges)}`,
  pasteNothing: 'Nada que pegar',
  reconnectHelp: 'En un vínculo, S para mover su inicio y T para mover su final: teclas de flecha para elegir el nodo, Enter para guardar, Esc para cancelar.',
  reconnecting: (edge, end) => `Moviendo el ${end === 'source' ? 'inicio' : 'final'}: ${edge}`,
  cannotConnect: (edge) => `No se puede vincular: ${edge}`,
  snapHelp: 'Mientras se mueve un nodo, Alt con una tecla de flecha lo mueve un píxel. A alinea o distribuye los nodos seleccionados.',
  lined: (side, name) => `${SIDE[side]} en línea con ${name}`,
  align: 'Alinear nodos',
  alignTo: (side) => `Alinear ${ALIGN[side]}`,
  distribute: (axis) => `Distribuir en ${axis === 'x' ? 'horizontal' : 'vertical'}`,
  aligned: (nodes, side) => `Alineado ${ALIGN[side]}: ${nodes}`,
  distributed: (nodes, axis) => `Distribuido en ${axis === 'x' ? 'horizontal' : 'vertical'}: ${nodes}`,
  alignFew: 'Seleccione dos o más nodos que se puedan mover',
  nodeToolbarHelp: 'Tab en un nodo seleccionado lleva a sus acciones. Después de Vincular o Mover, una pulsación en el destino termina, igual que Enter, y Esc cancela.',
  nodeToolbar: (node) => `Acciones de ${node}`,
  connectNode: 'Vincular',
  moveNode: 'Mover',
  parentNode: 'Cambiar elemento superior',
  duplicateNode: 'Duplicar',
  selectMore: 'Seleccionar más',
  pressTarget: (kind) => PRESS[kind],
  insertHelp: 'N en un vínculo inserta un nodo en él.',
  insertNode: (edge) => `Insertar un nodo en ${edge}`,
  insertKind: 'Tipo del vínculo al nodo siguiente',
  inserted: (node, source, target) => `${node} insertado entre ${source} y ${target}`,
  arranging: 'Organizando el grafo…',
  arranged: 'El grafo está organizado',
  arrangeFailed: (error) => `No se pudo organizar el grafo: ${reason(error)}`,
  retry: 'Reintentar',
};

const pert: LanguagePack['pert'] = {
  duration: (work, day = 480, units = shared.units) => formatWorkDuration(work, day, units),
  values: (t) => {
    const kind = t.kind === 'summary' ? 'tarea de resumen, ' : t.kind === 'milestone' ? 'hito, ' : '';
    if (t.start === undefined && t.end === undefined) return `${kind}sin programar`;
    if (t.end === undefined) return `${kind}inicio ${t.start}, sin fin`;
    if (t.start === undefined) return `${kind}fin ${t.end}, sin inicio`;
    const when = t.kind === 'milestone' ? t.start : `inicio ${t.start}, fin ${t.end}, duración ${t.duration}`;
    return `${kind}${when}, ${t.scheduled ? `holgura total ${t.totalSlack}, holgura libre ${t.freeSlack}${t.critical ? ', en la ruta crítica' : ''}` : 'sin programar'}`;
  },
  type: 'Tipo',
  lag: 'Desfase',
  notLag: 'Escriba una duración de trabajo como 1d 4h, o -2h para un adelanto',
  units: shared.units,
  elapsed: gantt.elapsed,
};

const value = (count: number): string => n(count, 'valor', 'valores');
const values = (count: number, first: string, last: string, low: string, high: string): string => `${value(count)}, primero ${first}, último ${last}, mínimo ${low}, máximo ${high}`;
const all = (counts: readonly { readonly series: string; readonly count: number }[]): string => counts.map(({ series, count }) => `${series} ${count}`).join(', ');
const brushed = (point: string, from: string, to: string): string => `${point}. Selección: ${range(from, to)}`;

const chart: LanguagePack['chart'] = {
  chart: 'Gráfico',
  summary: (name, count, from, to) => `${name}, ${value(count)}, ${dates(from, to)}`,
  empty: (name) => `${name}, sin valores`,
  changes: (name, from, to, counts) => `${name}, ${dates(from, to)}, al final: ${all(counts)}`,
  totals: (name, from, to, counts) => `${name}, ${dates(from, to)}, en total: ${all(counts)}`,
  durations: (name, count, bin, to) => `${name}, ${value(count)} en intervalos de ${bin} hasta ${to}`,
  series: (key) => key,
  today: (at) => `Hoy: ${at}`,
  area: (label, from, to) => `${label}: ${dates(from, to)}`,
  marked: (summary, parts) => [summary, ...parts].join('. '),
  ranges: 'Rango del eje',
  cell: (date, cell) => `${date}: ${cell ?? 'sin valor'}`,
  noValue: 'Sin valor',
  level: range,
  zoom: 'Rango visible',
  shown: dates,
  table: 'Tabla de datos',
  time: 'Fecha',
  duration: 'Duración',
  value: 'Valor',
  span: range,
  point: (at, points) => [at, points.map((p) => `${p.series} ${p.value}`).join(', ')].filter(Boolean).join(': '),
  brushed,
  trend: values,
};

const plot: LanguagePack['plot'] = {
  plot: 'Gráfico',
  summary: (name, parts) => [name, ...parts].join('. '),
  empty: (name) => `${name}, sin valores`,
  emptyText: 'Sin datos',
  loading: (name) => `${name}, cargando`,
  loadingText: 'Cargando…',
  table: 'Tabla de datos',
  category: 'Categoría',
  series: (at) => `Serie ${at}`,
  part: (series, head) => `${series}: ${head}`,
  point: (series, label, points) => `${label}, ${series}: ${points.join(', ')}`,
  noValue: 'Sin valor',
  zoom: (axis) => (axis === undefined ? 'Rango visible' : `Rango visible de ${axis}`),
  shown: range,
  brushed,
};

/** A series' part of the image's name: what it has, or that it has nothing. */
const described = (series: string, count: number, text: string, none = 'sin valores'): string => `${series}: ${count === 0 ? none : text}`;
const describeLine = (series: string, count: number, first: string, last: string, low: string, high: string): string => described(series, count, values(count, first, last, low, high));
/** The texts of a color map's legend. */
const steps = { step: range, below: (high: string) => `Menos de ${high}`, above: (low: string) => `${low} o más` };

const plotParts: LanguagePack['plotParts'] = {
  bar: { ...steps, describe: describeLine, start: 'Inicio', end: 'Fin', range },
  boxPlot: {
    describe: (series, count, lowest, highest) => described(series, count, count === 1 ? `1 caja, mediana ${lowest}` : `${count} cajas, medianas de ${range(lowest, highest)}`),
    low: 'Inferior',
    q1: 'Primer cuartil',
    median: 'Mediana',
    q3: 'Tercer cuartil',
    high: 'Superior',
    outliers: 'Valores atípicos',
    outliersOf: (series) => `${series}: valores atípicos`,
    say: ({ low, q1, median, q3, high, outliers }) =>
      `mediana ${median}, caja de ${range(q1, q3)}, bigotes de ${range(low, high)}${outliers.length === 0 ? '' : outliers.length > 5 ? `, ${outliers.length} valores atípicos` : `, ${outliers.length === 1 ? 'valor atípico' : 'valores atípicos'} ${outliers.join(', ')}`}`,
  },
  bullet: {
    describe: (series, count, reached) => described(series, count, `${value(count)}, ${reached} en el objetivo o por encima`),
    value: 'Valor',
    target: 'Objetivo',
    say: (text, target) => (target === null ? text : `${text}, objetivo ${target}`),
  },
  candlestick: {
    start: 'Inicio',
    max: 'Máx.',
    min: 'Mín.',
    end: 'Fin',
    value: (head, text) => `${head} ${text}`,
    rise: (series) => `${series}, al alza`,
    fall: (series) => `${series}, a la baja`,
    describe: (series, count, first, last, low, high) => described(series, count, `${n(count, 'vela')}, primer inicio ${first}, último fin ${last}, mínimo ${low}, máximo ${high}`),
  },
  drill: {
    path: 'Niveles',
    name: (plot, labels) => [plot, ...labels].join(', '),
    opened: (label, level) => `${label}, nivel ${level}`,
    opens: (point) => `${point}. Enter abre el nivel siguiente`,
    failed: (label, error) => `No se pudo cargar ${label}: ${reason(error)}`,
    retry: 'Reintentar',
  },
  errorBars: {
    value: 'Valor',
    low: 'Inferior',
    high: 'Superior',
    say: (point, low, high) => `${point}${low !== null && high !== null ? `, de ${range(low, high)}` : low !== null ? `, inferior ${low}` : high !== null ? `, superior ${high}` : ''}`,
  },
  funnel: { describe: (series, count, first, last) => described(series, count, `${n(count, 'etapa')}, primera ${first}, última ${last}`), share: 'Porcentaje de la primera' },
  gauge: {
    measure: 'Medida',
    value: 'Valor',
    min: 'Mínimo',
    max: 'Máximo',
    valueText: (text, side, min, max) => (side < 0 ? `${text}, por debajo del mínimo ${min}` : side > 0 ? `${text}, por encima del máximo ${max}` : text),
    describe: (series, text, min, max) => `${series}: ${text}, escala de ${range(min, max)}`,
  },
  heatmap: {
    ...steps,
    describe: (series, cells, count, low, high) => `${series}: ${n(cells, 'celda')}, ${count === 0 ? 'sin valores' : `${count} con valor, mínimo ${low}, máximo ${high}`}`,
    cell: (x, y) => `${y}, ${x}`,
  },
  histogram: {
    describe: (series, all, bins, from, to, most) => described(series, all, `${n(all, 'valor', 'valores')} en ${n(bins, 'intervalo')} de ${range(from, to)}, la mayoría de ${range(most.from, most.to)}: ${most.count}`),
    range: (from, to) => `de ${from} a menos de ${to}`,
    bin: 'Intervalo',
  },
  line: { describe: describeLine },
  pie: { describe: (series, count, total, largest, share) => described(series, count, `${n(count, 'sector', 'sectores')}, total ${total}, el mayor ${largest} con ${share}`), share: 'Porcentaje' },
  radar: { describe: (series, count, metric, text, max) => described(series, count, `${n(count, 'métrica')}, la más alta ${metric} con ${text} de ${max}`) },
  radial: { describe: describeLine },
  rangeArea: { describe: (series, count, low, high) => described(series, count, `${n(count, 'rango')}, mínimo ${low}, máximo ${high}`), low: 'Inferior', high: 'Superior', range },
  sankey: {
    describe: (series, nodes, links, total) => `${series}: ${node(nodes)}, ${n(links, 'vínculo')}, flujo total ${total}`,
    link: (source, target) => `${source} hacia ${target}`,
    flows: (incoming, outgoing) => `entrada ${incoming}, salida ${outgoing}`,
    label: (name, text) => `${name} ${text}`,
    nodeTable: (series) => `${series}: nodos`,
    linkTable: (series) => `${series}: vínculos`,
    node: 'Nodo',
    incoming: 'Entrada',
    outgoing: 'Salida',
    source: 'Origen',
    target: 'Destino',
  },
  scatter: {
    ...steps,
    describe: (series, count, xLow, xHigh, yLow, yHigh) => described(series, count, `${n(count, 'punto')}, x de ${range(xLow, xHigh)}, y de ${range(yLow, yHigh)}`, 'sin puntos'),
    x: 'X',
    y: 'Y',
    z: 'Tamaño',
    color: 'Valor de color',
    point: (series, parts) => `${series}: ${parts.map(([head, text]) => `${head} ${text}`).join(', ')}`,
  },
  overview: { zoomIn: 'Acercar', zoomOut: 'Alejar' },
  toolbar: { toolbar: (name) => `Herramientas de ${name}` },
  treemap: { ...steps, describe: (series, leaves, total, largest) => `${series}: ${n(leaves, 'elemento')} de último nivel, total ${total}, el mayor ${largest}`, trail: (names) => names.join(' / '), path: 'Ruta' },
  waterfall: {
    describe: (series, count, start, end) => described(series, count, `${n(count, 'paso')}, de ${range(start, end)}`),
    change: 'Variación',
    sum: 'Acumulado',
    say: (change, sum) => (change === null ? `total ${sum}` : `${change}, acumulado ${sum}`),
    rise: 'Aumento',
    fall: 'Disminución',
    total: 'Total',
  },
};

// The basic UI.
const close = 'Cerrar';
const clear = 'Borrar';
const loading = 'Cargando';
const previous = 'Anterior';
const next = 'Siguiente';
const resize = 'Cambiar tamaño';
const remove = (name: string): string => `Quitar ${name}`;
const removed = (name: string): string => `Quitado: ${name}`;
const results = (count: number): string => n(count, 'resultado');
const empty = 'Sin resultados';
/** A bare form field has no zone to name. */
const unzoned = { floating: '' };

const attachment: LanguagePack['attachment'] = { uploading: (at) => (at === undefined ? 'Subiendo' : `Subiendo, ${at}\u00a0%`), processing: 'Procesando', error: 'Error', remove };
const avatar: LanguagePack['avatar'] = { online: 'En línea', away: 'Ausente', busy: 'Ocupado', offline: 'Sin conexión' };
const copyButton: LanguagePack['copyButton'] = { copy: 'Copiar', copied: 'Copiado', failed: 'No se pudo copiar' };
const treeView: LanguagePack['treeView'] = { expanded: 'Expandido', collapsed: 'Contraído', loading: (label) => `Cargando ${label}`, loadFailed: (label) => `No se pudo cargar ${label}. Inténtelo de nuevo.`, failed: 'No se pudo cargar' };
const datePicker: LanguagePack['datePicker'] = { ...shared, date: 'Fecha', weekOf: (week, year) => `Semana ${week}, ${year}`, unavailable: 'Esta fecha no está disponible' };
const monthPicker: LanguagePack['monthPicker'] = {
  month: 'Mes',
  placeholder: 'Elegir un mes',
  clear: shared.clear,
  pickMonth: (label) => `Elegir ${label}`,
  previousYear: 'Año anterior',
  nextYear: 'Año siguiente',
  year: 'Año',
  quarter: grid.pivotQuarter,
  unavailable: 'Este mes no está disponible',
};

/** Every text of the kit in Spanish, neutral for Spain and Latin America. */
export const es: LanguagePack = {
  locale: 'es',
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

  labels: { loading, breadcrumb: 'Ruta de navegación', typing: 'Escribiendo', contents: 'En esta página' },
  alertDialog: { cancel: 'Cancelar', confirm: 'Continuar' },
  attachment,
  avatar,
  avatarGroup: { ...avatar, more: (count) => `${count} más` },
  carousel: {
    carousel: 'carrusel',
    slide: 'diapositiva',
    position: (slide, count) => `${slide} de ${count}`,
    previous: 'Diapositiva anterior',
    next: 'Diapositiva siguiente',
    play: 'Iniciar la presentación',
    pause: 'Detener la presentación',
    pages: 'Elegir una página',
    page: (page) => `Página ${page}`,
  },
  checkboxGroup: { selectAll: 'Seleccionar todo' },
  close: { close },
  codeBlock: { ...copyButton, code: 'Código' },
  colorMode: { label: 'Modo de color', system: 'Sistema', light: 'Claro', dark: 'Oscuro' },
  colorPicker: { color: 'Color', placeholder: 'Elegir un color', area: 'Saturación y brillo', hue: 'Tono', alpha: 'Opacidad', text: 'Valor del color', swatches: 'Muestras de color', eyeDropper: 'Tomar un color de la pantalla', clear },
  combobox: {
    clear,
    open: 'Mostrar opciones',
    remove,
    removed,
    loading,
    empty,
    error: 'No se pudieron cargar las opciones',
    results,
    create: (text) => `Crear «${text}»`,
    createError: (text) => `No se pudo crear «${text}». Inténtelo de nuevo`,
    creating: 'Creando',
  },
  command: { placeholder: 'Escriba un comando o busque', empty, loading, error: 'No se pudieron cargar los resultados', back: 'Atrás' },
  copyButton,
  datePicker,
  dateTimePicker: { ...shared, ...datePicker, ...unzoned, dateTime: 'Fecha y hora', unavailable: 'Esta fecha y hora no están disponibles' },
  drawer: { close, resize },
  field: {
    valueMissing: 'Este campo es obligatorio.',
    typeMismatch: (el) => (el.type === 'email' ? 'Escriba una dirección de correo electrónico válida.' : el.type === 'url' ? 'Escriba una dirección web completa, como https://example.com.' : 'Escriba un valor válido.'),
    patternMismatch: 'Use el formato solicitado.',
    tooLong: (el) => `Use como máximo ${n((el as HTMLInputElement).maxLength, 'carácter', 'caracteres')}.`,
    tooShort: (el) => `Use al menos ${n((el as HTMLInputElement).minLength, 'carácter', 'caracteres')}.`,
    rangeUnderflow: (el) => `Valor mínimo: ${(el as HTMLInputElement).min}.`,
    rangeOverflow: (el) => `Valor máximo: ${(el as HTMLInputElement).max}.`,
    stepMismatch: 'Este valor no es uno de los permitidos.',
    badInput: 'Escriba un valor válido.',
    count: (length, max) => (max === undefined ? String(length) : `${length} / ${max}`),
  },
  fileUpload: {
    drop: 'Suelte archivos aquí o',
    browse: 'Elegir archivos',
    files: 'Archivos',
    remove,
    progress: (name) => `Subiendo ${name}`,
    processing: 'Procesando',
    done: 'Subido',
    error: 'Error',
    size: (bytes) => detail({ name: '', size: bytes }),
    wrongType: (accept) => `Este tipo de archivo no se admite. Tipos admitidos: ${accept}.`,
    tooLarge: (max) => `Supera ${max}.`,
    tooSmall: (min) => `No llega a ${min}.`,
    tooMany: (max) => `${n(max, 'archivo')} como máximo.`,
    duplicate: 'Este archivo ya está en la lista.',
    added: (count) => `${n(count, 'archivo agregado', 'archivos agregados')}.`,
    removed: (name) => `${removed(name)}.`,
  },
  floatingPanel: {
    close,
    move: 'Mover',
    resize,
    hint: 'Use las teclas de flecha, con Mayús para avanzar más.',
    placed: ({ x, y, width, height }) => `${width} por ${height} píxeles, a ${x} del lateral y ${y} de la parte superior`,
  },
  inputClear: { clear },
  mention: { list: 'Sugerencias', none: 'Sin coincidencias', loading, count: (count) => n(count, 'sugerencia') },
  messageScroller: { label: 'Mensajes', toEnd: 'Ir al último mensaje', unread: (count) => n(count, 'nuevo') },
  monthPicker,
  quarterPicker: { ...monthPicker, month: 'Trimestre', placeholder: 'Elegir un trimestre', unavailable: 'Este trimestre no está disponible' },
  navigationMenu: { more: (label) => `Más en ${label}` },
  numberInput: { increase: 'Aumentar', decrease: 'Disminuir' },
  pagination: {
    label: 'Paginación',
    page: (page) => `Página ${page}`,
    first: 'Primera página',
    previous: 'Página anterior',
    previousText: previous,
    next: 'Página siguiente',
    nextText: next,
    last: 'Última página',
    status: (page, count) => `Página ${page} de ${count}`,
  },
  passwordInput: { show: 'Mostrar contraseña' },
  promptInput: {
    ...attachment,
    send: 'Enviar',
    stop: 'Detener',
    attach: 'Adjuntar archivos',
    files: 'Archivos adjuntos',
    detail,
    changed: ({ added, removed: gone, rejected }) => {
      const names = (files: readonly File[]): string => files.map((file) => file.name).join(', ');
      return [added.length && `Agregado: ${names(added)}.`, gone.length && `Quitado: ${names(gone)}.`, rejected.length && `No admitido: ${names(rejected.map((one) => one.file))}.`].filter(Boolean).join(' ');
    },
  },
  questionnaire: { back: previous, next, skip: 'Omitir', submit: 'Enviar', progress: (current, total) => `Pregunta ${current} de ${total}`, required: 'Responda a esta pregunta.', other: 'Otro' },
  rating: { score: (score, max, readOnly) => (readOnly ? `${score} de ${n(max, 'estrella')}` : n(score, 'estrella')) },
  search: { search: 'Buscar', clear: 'Borrar búsqueda', loading: 'Buscando' },
  select: { placeholder: 'Seleccionar', clear, more: (count) => `${count} más` },
  sidebar: { toggle: 'Mostrar u ocultar la barra lateral', resize: 'Cambiar tamaño de la barra lateral', expand: (label) => `Páginas de ${label}`, loading, close },
  skipLink: { skip: 'Ir al contenido' },
  slider: { start: 'Mínimo', end: 'Máximo' },
  sortableList: {
    move: (label) => `Mover ${label}`,
    hint: 'Presione Espacio para tomar el elemento, las teclas de flecha para moverlo, Espacio para soltarlo y Esc para cancelar.',
    lifted: (label, position, count) => `Moviendo ${label}, posición ${position} de ${count}`,
    moved: (label, position, count) => `${label}, posición ${position} de ${count}`,
    dropped: (label, position, count) => `Se soltó ${label} en la posición ${position} de ${count}`,
    canceled: (label) => `${label} vuelve a su posición original`,
  },
  splitButton: { more: 'Más acciones' },
  stepper: { completed: 'Completado', invalid: 'Error', optional: 'Opcional', loading, previous, next },
  tag: { remove },
  tagsInput: { tags: 'Etiquetas', remove, clear: 'Borrar todo', added: (tag) => `Agregado: ${tag}`, removed, duplicate: (tag) => `${tag} ya está en la lista`, full: (max) => `${max} como máximo`, refused: (tag) => `${tag} no se admite` },
  tileLayout: {
    move: (label) => `Mover ${label}`,
    hint: 'Presione Intro para tomar la tarjeta, las teclas de flecha para moverla, Mayús y las teclas de flecha para cambiar el tamaño, Intro para soltarla y Esc para cancelar.',
    arrange: (label) => `Organizar ${label}`,
    moveLeft: 'Mover a la izquierda',
    moveRight: 'Mover a la derecha',
    moveUp: 'Mover hacia arriba',
    moveDown: 'Mover hacia abajo',
    wider: 'Más ancho',
    narrower: 'Más estrecho',
    taller: 'Más alto',
    shorter: 'Más bajo',
    lifted: (label, { row, column, columns }) => `Moviendo ${label}, fila ${row}, columna ${column} de ${columns}`,
    moved: (label, { row, column, columns }) => `${label}, fila ${row}, columna ${column} de ${columns}`,
    resized: (label, { width, height }) => `${label}, columnas: ${width}, filas: ${height}`,
    dropped: (label, { row, column, columns }) => `Se soltó ${label} en la fila ${row}, columna ${column} de ${columns}`,
    canceled: (label) => `${label} vuelve a su posición original`,
    blocked: (label) => `${label} no puede ir más allá`,
  },
  timePicker: { ...shared, ...unzoned, pickTime: (label) => `Elegir ${label}`, time: 'Hora', unavailable: 'Esta hora no está disponible' },
  toast: { region: 'Notificaciones', close, pending: 'Todavía en curso' },
  tour: { previous, next, done: 'Listo', close, progress: (at, count) => `${at} de ${count}` },
  trace: { pending: 'Sin iniciar', running: 'En ejecución', done: 'Completado', error: 'Error' },
  treeSelect: { ...treeView, placeholder: 'Seleccionar', options: 'Opciones', clear, search: 'Buscar', results, empty },
  treeView,
};
