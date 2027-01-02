import { formatMinute, formatWorkDuration, type BarInfo, type LinkInfo } from '@flowact/gantt';
import { fileDetail } from '@flowact/ui';
import type { CalculatedMessages, FormulaError } from '@flowact/grid';
import type { LanguagePack } from './en.ts';
import { relativeText } from './internal.ts';

type Minute = BarInfo['start'];

/** A count, or its text in the locale, and its noun. Zero is singular in French. */
const decimal = new Intl.NumberFormat('fr', { maximumFractionDigits: 2 });
const n = (count: number | string, one: string, many = `${one}s`): string => `${count} ${Number(count) < 2 ? one : many}`;
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const range = (from: string, to: string): string => `${from} à ${to}`;
const dates = (from: string, to: string): string => `du ${from} au ${to}`;
const refused = (cells: readonly { readonly message: string }[]): string => (cells.length ? `, ${n(cells.length, 'refusée')}\u00a0: ${cells[0]?.message}` : '');
const history = (kind: 'undo' | 'redo'): string => (kind === 'undo' ? 'Action annulée' : 'Action rétablie');
const percent = (p: number): string => `${Math.round(p * 100)}\u00a0%`;
const time = (hours: number, minutes: number): string => `${hours}\u00a0h${minutes ? ` ${minutes}\u00a0min` : ''}`;
const placed = (place: string): string => (place === 'before' ? 'avant' : place === 'after' ? 'après' : 'dans');

const UNITS = { day: 'Jour', week: 'Semaine', month: 'Mois', quarter: 'Trimestre', year: 'Année' } as const;
const SHARES = { 'percent-of-total': '% du total', 'percent-of-row': '% de la ligne', 'percent-of-column': '% de la colonne', 'running-total-down': 'cumul vertical', 'running-total-across': 'cumul horizontal' } as const;
const AGGREGATES = { sum: 'Somme', avg: 'Moyenne', min: 'Minimum', max: 'Maximum', count: 'Nombre', countUnique: 'Nombre distinct' } as const;

const SPANS = { day: ['jour', 'jours'], week: ['semaine', 'semaines'], month: ['mois', 'mois'], quarter: ['trimestre', 'trimestres'], year: ['an', 'ans'] } as const;
const relativeDates = relativeText({
  near: {
    day: ['Hier', 'Aujourd’hui', 'Demain'],
    week: ['La semaine dernière', 'Cette semaine', 'La semaine prochaine'],
    month: ['Le mois dernier', 'Ce mois-ci', 'Le mois prochain'],
    quarter: ['Le trimestre dernier', 'Ce trimestre', 'Le trimestre prochain'],
    year: ['L’année dernière', 'Cette année', 'L’année prochaine'],
  },
  last: (count, unit) => `${count} ${unit === 'week' ? 'dernières' : 'derniers'} ${SPANS[unit][1]}`,
  next: (count, unit) => `${count} ${unit === 'week' ? 'prochaines' : 'prochains'} ${SPANS[unit][1]}`,
  ago: (count, unit) => `il y a ${count} ${SPANS[unit][count === 1 ? 0 : 1]}`,
  ahead: (count, unit) => `dans ${count} ${SPANS[unit][count === 1 ? 0 : 1]}`,
  span: (from, to) => `Entre ${from} et ${to}`,
});

const FORMULA_ERRORS: Readonly<Record<FormulaError['kind'], (text: string) => string>> = {
  empty: () => 'Écrivez une formule, par exemple [Prix] * 2',
  syntax: (text) => text ? `«\u00a0${text}\u00a0» n’a pas sa place ici` : 'La formule n’est pas terminée',
  column: (text) => `Il n’y a pas de colonne ${text}`,
  function: (text) => `Il n’y a pas de fonction «\u00a0${text}\u00a0»`,
  arguments: (text) => `${text} a trop peu ou trop de valeurs`,
  cycle: (text) => `${text} est calculée à partir de cette colonne`,
  total: (text) => `«\u00a0${text}\u00a0» ne fonctionne que dans un tableau croisé`,
  single: (text) => `${text} demande une synthèse, comme dans sum(${text})`,
  size: () => 'La formule est trop longue',
};
const calculated: CalculatedMessages = {
  addCalculated: 'Ajouter une colonne calculée',
  editCalculated: 'Modifier la formule',
  removeCalculated: 'Supprimer la colonne calculée',
  addCalculatedValue: 'Ajouter une valeur calculée',
  calculatedValues: 'Valeurs calculées',
  calculatedColumn: (formula) => `Calculée\u00a0: ${formula}`,
  formulaName: 'Nom',
  formula: 'Formule',
  formulaTotal: 'Total',
  noTotal: 'Aucun',
  fromTotals: 'Formule des totaux',
  suggestions: 'Colonnes et fonctions',
  saveFormula: 'Enregistrer',
  cancelFormula: 'Annuler',
  deleteFormula: 'Supprimer',
  firstRow: (value) => `Première ligne\u00a0: ${value}`,
  formulaComplete: 'La formule est complète',
  formulaError: ({ kind, from, text }) => `${FORMULA_ERRORS[kind](text)} (caractère ${from + 1})`,
  formulaFault: (fault, column) => (fault === 'column' ? `Pas de colonne «\u00a0${column}\u00a0»` : fault === 'cycle' ? 'Calculée à partir d’elle-même' : 'Type de valeur incorrect'),
  calculatedSaved: (name) => `${name}\u00a0: enregistrement effectué.`,
  calculatedRemoved: (name) => `${name}\u00a0: suppression effectuée.`,
};

const grid: LanguagePack['grid'] = {
  ...calculated,
  bandMenu: (name) => `Menu du groupe de colonnes ${name}`,
  bandToggled: (name, collapsed, columns) => `${name} ${collapsed ? 'réduit' : 'développé'}, ${columns} ${columns > 1 ? 'colonnes affichées' : 'colonne affichée'}`,
  bandMoved: (name, place, target) => `${name} déplacé ${place === 'before' ? 'avant' : 'après'} ${target}`,
  bandNotMoved: (name, why, parent) => (why === 'parent' ? `${name} ne peut pas sortir de ${parent}` : why === 'pinned' ? `${name} ne peut pas quitter son côté épinglé` : `${name} n’a plus de colonne de ce côté`),
  selectColumn: 'Sélectionner',
  selectAll: 'Sélectionner toutes les lignes',
  selectRow: 'Sélectionner la ligne',
  toggleRow: (collapsed) => (collapsed ? 'Développer' : 'Réduire'),
  total: 'Total',
  sheet: 'Feuil1',
  aggregate: (fn) => AGGREGATES[fn].toLowerCase(),
  groupRow: (label) => label,
  groupTotal: (group) => `Total ${group}`,
  staleAggregates: 'modifications non enregistrées pas encore prises en compte',
  loading: 'Chargement…',
  loadError: (message) => `Échec du chargement des lignes\u00a0: ${message}`,
  retry: 'Réessayer',
  checking: 'Vérification…',
  notNumber: (text) => `«\u00a0${text}\u00a0» n’est pas un nombre`,
  notDate: (text) => `«\u00a0${text}\u00a0» n’est pas une date au format AAAA-MM-JJ`,
  notDateTime: (text) => `«\u00a0${text}\u00a0» n’est ni une date ni une date avec heure`,
  notDuration: (text) => `«\u00a0${text}\u00a0» n’est pas une durée`,
  notOption: (text) => `«\u00a0${text}\u00a0» ne fait pas partie des choix`,
  writeFailed: reason,
  incomplete: 'Saisissez une valeur complète',
  editDiscarded: (header) => `Modification abandonnée (${header})\u00a0: la cellule n’est plus affichée`,
  editRefused: (header) => `Modification abandonnée (${header})\u00a0: la cellule n’est plus modifiable`,
  cellChanged: (header, value) => `${header}, nouvelle valeur\u00a0: ${value || 'vide'}`,
  changedElsewhere: (header, value) => `${header} a changé entre-temps, nouvelle valeur\u00a0: ${value || 'vide'}. Votre saisie la remplacera à la validation`,
  changedWhileChecking: (header, value) => `${header} a changé pendant la vérification, nouvelle valeur\u00a0: ${value || 'vide'}. Cette valeur est conservée`,
  rowEditing: (name, cells) => `Modification de la ligne ${name}, ${n(cells, 'cellule')}. Tab pour passer de l’une à l’autre, Entrée pour enregistrer, Échap pour annuler.`,
  rowInvalid: (cells) => `Ligne non enregistrée. ${cells.map((c) => `${c.header}\u00a0: ${c.message}`).join('. ')}`,
  rowSaved: (cells) => (cells ? n(cells, 'cellule enregistrée', 'cellules enregistrées') : 'Aucune modification'),
  rowCancelled: 'Modification de la ligne annulée',
  saveRow: 'Enregistrer la ligne',
  cancelRow: 'Annuler la modification de la ligne',
  noneSelected: 'Aucune cellule sélectionnée',
  rangeSelected: (rows, cols) => `Sélection\u00a0: ${n(rows, 'ligne')} sur ${n(cols, 'colonne')}`,
  rangesSelected: (ranges, cells) => `Sélection\u00a0: ${n(ranges, 'plage')}, ${n(cells, 'cellule')}`,
  rowsSelected: (rows) => n(rows, 'ligne sélectionnée', 'lignes sélectionnées'),
  selectionSummary: ({ cells, numbers, sum, average, min, max }, show) =>
    numbers ? `Nombre\u00a0: ${numbers}${numbers < cells ? ` sur ${n(cells, 'cellule')}` : ''} · Somme\u00a0: ${show(sum)} · Moyenne\u00a0: ${show(average!)} · Min\u00a0: ${show(min!)} · Max\u00a0: ${show(max!)}` : `${n(cells, 'cellule')}, aucun nombre`,
  allSelected: (except) => (except ? `Toutes les lignes sélectionnées sauf ${n(except, 'ligne')}` : 'Toutes les lignes sélectionnées'),
  filled: (cells, rejected = []) => `${n(cells, 'cellule recopiée', 'cellules recopiées')}${refused(rejected)}`,
  cleared: (cells, rejected = []) => `${n(cells, 'cellule effacée', 'cellules effacées')}${refused(rejected)}`,
  fillMode: (rows, cols, rtl) =>
    `Mode recopie à partir de ${n(rows, 'ligne')} sur ${n(cols, 'colonne')}. Maj avec Flèche bas ou Flèche ${rtl ? 'gauche' : 'droite'} pour étendre, Maj avec Flèche haut ou Flèche ${rtl ? 'droite' : 'gauche'} pour réduire, Entrée pour recopier, Échap pour annuler.`,
  fillTarget: (count, down, rtl) => (count ? `Recopier ${down ? 'vers le bas' : rtl ? 'vers la gauche' : 'vers la droite'} sur ${n(count, down ? 'ligne' : 'colonne')}` : 'Rien à recopier'),
  fillCancelled: 'Recopie annulée',
  pasteNeedsRange: 'Pour coller, sélectionnez une seule plage rectangulaire',
  pasted: (written, rejected, cutRows, cutCols) => {
    const cut = [...(cutRows ? [n(cutRows, 'ligne')] : []), ...(cutCols ? [n(cutCols, 'colonne')] : [])];
    return `${n(written, 'cellule collée', 'cellules collées')}${refused(rejected)}${cut.length ? `. Hors de la grille, non collé\u00a0: ${cut.join(' et ')}` : ''}`;
  },
  copyNeedsShape: 'Impossible de copier ces plages ensemble\u00a0: elles doivent avoir les mêmes lignes ou les mêmes colonnes',
  copied: (rows, cols) => `Copié\u00a0: ${n(rows, 'ligne')} sur ${n(cols, 'colonne')}`,
  cut: (cells, rejected = []) => `${n(cells, 'cellule coupée', 'cellules coupées')}${refused(rejected)}`,
  history,
  cannotSort: (header) => `Le serveur ne permet pas de trier par ${header}`,
  maxSort: (max) => `Le serveur trie sur ${n(max, 'colonne')} au maximum`,
  noServerFilter: 'Aucun filtre côté serveur',
  cannotFilter: (header) => `Le serveur ne permet pas de filtrer par ${header}`,
  whereRefused: 'Filtre ignoré\u00a0: il n’est pas appliqué aux lignes',
  rowsFound: (rows) => n(rows, 'ligne trouvée', 'lignes trouvées'),
  found: (found, header, text) => (found ? `Résultat ${found.at} sur ${found.count}, ${header}, ${text || 'vide'}` : 'Aucun résultat'),
  cannotSearch: 'La recherche n’est pas disponible dans cette grille',
  numberColumn: 'Ligne',
  moveColumn: 'Déplacer',
  moveRow: (name) => `Déplacer ${name}`,
  moveUp: 'Monter',
  moveDown: 'Descendre',
  moveOut: 'Remonter d’un niveau',
  moveIn: 'Placer sous la ligne précédente',
  rowsMoved: (rows, place, target) => `${n(rows, 'ligne déplacée', 'lignes déplacées')} ${placed(place)} ${target}`,
  moveSorted: 'Impossible de déplacer des lignes dans une grille triée. Annulez d’abord le tri.',
  moveGrouped: 'Impossible de déplacer des lignes dans une grille regroupée. Dissociez d’abord les lignes.',
  moveRefused: 'Impossible de déplacer la ligne à cet endroit',
  detailColumn: 'Détails',
  editValue: (header) => `Modifier ${header}`,
  toggleDetail: (open, name) => `${open ? 'Afficher' : 'Masquer'} les détails\u00a0: ${name}`,
  detailOf: (name) => `Détails\u00a0: ${name}`,
  openNote: 'Ouvrir la note',
  noteOn: (header) => `Note sur ${header}`,
  editNote: 'Modifier',
  deleteNote: 'Supprimer',
  saveNote: 'Enregistrer',
  cancelNote: 'Annuler',
  sortPriority: (header, priority) => `${header}, niveau de tri ${priority}`,
  columnMenu: (header) => `Menu de la colonne ${header}`,
  groupByColumn: 'Regrouper par cette colonne',
  groupByUnit: (unit) => `Regrouper par ${UNITS[unit].toLowerCase()}`,
  ungroup: 'Dissocier',
  rowsGrouped: (headers) => (headers.length ? `Lignes regroupées par ${headers.join(', ')}` : 'Aucun regroupement'),
  sortAscending: 'Tri croissant',
  sortDescending: 'Tri décroissant',
  unsort: 'Annuler le tri',
  pinLeft: 'Figer à gauche',
  pinRight: 'Figer à droite',
  unpin: 'Libérer',
  moveLeft: 'Déplacer à gauche',
  moveRight: 'Déplacer à droite',
  autosize: 'Ajuster la largeur',
  resizeWithKeyboard: 'Redimensionner au clavier',
  hideColumn: 'Masquer la colonne',
  manageColumns: 'Gérer les colonnes',
  columns: 'Colonnes',
  filterValues: (header) => `Valeurs du filtre ${header}`,
  findValues: (header) => `Rechercher dans les valeurs de ${header}`,
  findPlaceholder: 'Rechercher',
  selectValues: (found) => (found ? 'Sélectionner les résultats' : 'Tout sélectionner'),
  valuesFound: (count) => (count ? `${count} ${count === 1 ? 'valeur trouvée' : 'valeurs trouvées'}` : 'Aucune valeur trouvée'),
  empty: '(vide)',
  filterOperator: (header) => `Opérateur du filtre ${header}`,
  operator: (op) => ({ contains: 'contient', notContains: 'ne contient pas', equals: 'égal à', notEquals: 'différent de', startsWith: 'commence par', endsWith: 'se termine par' })[op],
  compareNumber: (op) => ({ equals: 'Égal à', notEquals: 'Différent de', greaterThan: 'Supérieur à', lessThan: 'Inférieur à' })[op],
  numberRange: 'Entre',
  isBlank: 'Est vide',
  isNotBlank: 'N’est pas vide',
  relativeDates,
  filterCondition: 'Filtrer par condition',
  filter: (header) => `Filtre ${header}`,
  filterPlaceholder: 'Filtrer',
  minimum: (header) => `${header}, minimum`,
  maximum: (header) => `${header}, maximum`,
  from: (header) => `${header}, à partir du`,
  to: (header) => `${header}, jusqu’au`,
  dateRange: 'Entre',
  noDate: 'Sans date',
  hasDate: 'Avec date',
  clearFilter: (header) => `Effacer le filtre ${header}`,
  setFilter: (count) => (count === null ? 'Tout' : n(count, 'sélectionné')),
  setFilterName: (header, summary) => `Filtre ${header}\u00a0: ${summary}`,
  pivotWeek: (day) => `Semaine du ${day}`,
  pivotQuarter: (quarter, year) => `T${quarter} ${year}`,
  pivotRange: dates,
  pivotOutside: '(hors plage)',
  pivotUnreadable: '(illisible)',
  pivotRowHeader: (headers) => headers.join(' / '),
  pivotCountUnique: 'nombre distinct',
  pivotShare: (show) => SHARES[show],
  pivotTooLarge: (maxCells) => `Le tableau croisé dynamique dépasse ${maxCells} cellules. Affinez le filtre ou choisissez une unité de date plus grande.`,
  pivotPartialData: 'Le tableau croisé dynamique nécessite tous les enregistrements et seule une partie est chargée. Le serveur ne calcule pas ce tableau.',
  pivotFailed: (error) => `Échec du chargement du tableau croisé dynamique\u00a0: ${reason(error)}`,
  pivotStale: 'Le tableau croisé dynamique ne tient pas compte des modifications faites depuis son calcul par le serveur.',
  pivotOthers: 'Autres',
  pivotKept: (header, count, pick, by) => `${header} (${count} plus ${pick === 'largest' ? 'grands' : 'petits'} par ${by})`,
  pivotTotal: (counted) => `Total (${counted === 'all' ? 'autres compris' : counted === 'none' ? 'sans les autres' : 'sans une partie des autres'})`,
  formatRange: (from, to) => (from === null ? `jusqu’à ${to}` : to === null ? `à partir de ${from}` : `de ${from} à ${to}`),
  formatRank: (count, pick) => (count === 1 ? (pick === 'largest' ? 'le plus grand' : 'le plus petit') : `parmi les ${count} plus ${pick === 'largest' ? 'grands' : 'petits'}`),
  formatAverage: (side) => (side === 'over' ? 'au-dessus de la moyenne' : 'en dessous de la moyenne'),
  formatScale: 'Teinte selon la valeur',
  formatBar: 'Longueur selon la valeur',
  formatTone: (tone) => ({ danger: 'Critique', warning: 'Avertissement', success: 'Bon', info: 'À noter', neutral: 'Neutre' })[tone],
  formatCell: (tone, rule) => (tone === null ? rule : `${tone} : ${rule}`),
  formatPlace: (percent) => `à ${percent} % entre le plus petit et le plus grand`,
  formatShare: (percent) => `${percent} % du plus grand`,
  formatRules: 'Règles de mise en forme',
  formatRulesOf: (header) => `Règles de mise en forme de ${header}`,
  formatNoRules: 'Aucune règle',
  formatNewRule: 'Nouvelle règle',
  formatKind: 'Cellules',
  formatKindName: (kind) => ({ match: 'Condition', largest: 'Plus grands nombres', smallest: 'Plus petits nombres', over: 'Au-dessus de la moyenne', under: 'En dessous de la moyenne', scale: 'Teinte selon la valeur', bar: 'Longueur selon la valeur' })[kind],
  formatCount: 'Combien',
  formatMeaning: 'Signification',
  formatMeaningAt: (place) => ({ smallest: 'Signification du plus petit', middle: 'Signification du milieu', largest: 'Signification du plus grand' })[place],
  formatNoTone: 'Aucune',
  formatNoMiddle: 'Sans milieu',
  formatName: 'Nom (facultatif)',
  formatAdd: 'Ajouter la règle',
  formatDone: 'Terminé',
  formatAct: (act, rule) => `${{ earlier: 'Appliquer avant', later: 'Appliquer après', delete: 'Supprimer la règle' }[act]} : ${rule}`,
  formatSaid: (act, rule, position, count) => (act === 'deleted' ? `Règle supprimée : ${rule}. ${count} ${count < 2 ? 'règle' : 'règles'}.` : `Règle ${act === 'added' ? 'ajoutée' : 'déplacée'} : ${rule}. Règle ${position} sur ${count}.`),
  formatRefused: (why, max) => (why === 'value' ? 'Saisissez la valeur recherchée.' : why === 'count' ? `Saisissez un nombre de 1 à ${max}.` : `Un tableau accepte au plus ${max} règles.`),
  viewFilter: (column, filter) => (filter === null ? `${column} : aucun filtre` : `${column} : ${filter}`),
  viewConditions: (conditions) => (conditions === null ? 'Aucune condition' : `Conditions : ${conditions}`),
  viewCondition: (column, filter, not) => (not ? `pas (${column} : ${filter})` : `${column} : ${filter}`),
  viewJoined: (kind, conditions) => (conditions.length === 1 ? conditions[0]! : `(${conditions.join(kind === 'and' ? ' et ' : ' ou ')})`),
  viewSorted: (columns) => (columns.length ? `Tri par ${columns.map(({ column, dir }) => `${column} ${dir === 'asc' ? 'croissant' : 'décroissant'}`).join(', puis ')}` : 'Aucun tri'),
  viewGrouped: (columns) => (columns.length ? `Regroupement par ${columns.map(({ column, unit }) => (unit ? `${column} (${{ day: 'jour', week: 'semaine', month: 'mois', quarter: 'trimestre', year: 'année' }[unit]})` : column)).join(', puis ')}` : 'Aucun regroupement'),
  viewColumns: (act, columns) => `${act === 'hidden' ? 'Colonnes masquées' : 'Colonnes affichées'} : ${columns.join(', ')}`,
  viewRule: (act, column, rule) => `${act === 'added' ? 'Règle de mise en forme' : 'Règle de mise en forme supprimée'} : ${column}, ${rule}`,
  viewOther: (what) => ({ rules: 'Règles de mise en forme dans un autre ordre', layout: 'Colonnes déplacées, figées ou redimensionnées', calculated: 'Colonnes calculées modifiées' })[what],
  viewRefused: (part, why, column) => {
    const name = { answer: 'la réponse', sort: 'tri', filters: 'filtre', where: 'conditions', group: 'regroupement', columns: 'colonnes', formatRules: 'règle de mise en forme' }[part];
    if (why === 'column') return `Aucune colonne « ${column ?? ''} »`;
    if (why === 'value') return `${column ?? ''} n’a pas cette valeur`;
    if (why === 'many') return `Trop à la fois : ${name}`;
    if (why === 'shape' || column === null) return `Non compris : ${name}`;
    return `${why === 'server' ? 'Non pris en charge par le serveur' : 'Impossible pour cette colonne'} : ${column}, ${name}`;
  },
};

const REST = { group: 'En un seul élément, Autres', hide: 'Masqués, compris dans les totaux', drop: 'Exclus aussi des totaux' } as const;

const pivotPanel: LanguagePack['pivotPanel'] = {
  ...calculated,
  panel: 'Paramètres du tableau croisé dynamique',
  zone: (zone) => ({ fields: 'Champs', rows: 'Lignes', columns: 'Colonnes', values: 'Valeurs' })[zone],
  toolbar: (zone) => `Actions\u00a0: ${zone}`,
  moveUp: 'Monter',
  moveDown: 'Descendre',
  settings: 'Paramètres',
  remove: 'Retirer',
  settingsOf: (item) => `Paramètres\u00a0: ${item}`,
  addTo: (zone) => `Ajouter à ${zone}`,
  moveTo: (zone) => `Déplacer vers ${zone}`,
  groupBy: 'Regrouper par',
  unit: (unit) => UNITS[unit],
  summarizeBy: 'Synthétiser par',
  aggregate: (fn) => AGGREGATES[fn],
  ownAggregate: 'Formule de la colonne',
  showAs: 'Afficher les valeurs',
  share: (show) => (show === 'value' ? 'Valeur' : capital(SHARES[show])),
  shownAs: (item, share) => `${item}, affichage des valeurs\u00a0: ${share}.`,
  dateLevel: (item, unit) => `${item} (${unit})`,
  rangesLevel: (item) => `${item} (plage)`,
  value: (item, fn) => `${fn} de ${item}`,
  from: (item) => `${item}, à partir du`,
  to: (item) => `${item}, jusqu’au`,
  relativeDates,
  filterOperator: grid.filterOperator,
  dateRange: grid.dateRange,
  added: (item, zone, position, count) => `${item}, ajout dans ${zone}, position ${position} sur ${count}.`,
  moved: (item, zone, position, count) => `${item}, déplacement vers ${zone}, position ${position} sur ${count}.`,
  reordered: (item, up, position, count) => `${item}, déplacement vers le ${up ? 'haut' : 'bas'}, position ${position} sur ${count}.`,
  removed: (item, zone) => `${item}, retrait de ${zone}.`,
  grouped: (item, unit) => `${item}, regroupement par\u00a0: ${unit}.`,
  summarized: (item, fn) => `${item}, synthèse par\u00a0: ${fn}.`,
  topMembers: 'Éléments affichés',
  topCount: 'Combien',
  topBy: 'Classés par',
  topOthers: 'Autres éléments',
  topPick: (pick) => ({ all: 'Tous', largest: 'Les plus grands', smallest: 'Les plus petits' })[pick],
  topRest: (others) => REST[others],
  topLevel: (level, count, pick) => `${level}, ${count} plus ${pick === 'largest' ? 'grands' : 'petits'}`,
  topSet: (field, count, pick, by, others) => (count === null ? `${field}\u00a0: tous les éléments sont affichés.` : `${field}\u00a0: les ${count} plus ${pick === 'largest' ? 'grands' : 'petits'} par ${by}. Autres éléments\u00a0: ${REST[others].toLowerCase()}.`),
};

const JOINS = { and: 'toutes les conditions', or: 'au moins une condition' } as const;

const filterPanel: LanguagePack['filterPanel'] = {
  ...grid,
  panel: 'Filtre',
  group: (join, depth) => `Respecter ${JOINS[join]}${depth === 1 ? '' : `, groupe de niveau ${depth}`}`,
  match: 'Respecter',
  join: (join) => JOINS[join],
  condition: (position, count) => `Condition ${position} sur ${count}`,
  column: 'Colonne',
  compare: 'Comparaison',
  is: 'est',
  isNot: 'n’est pas',
  values: (header) => `Valeurs\u00a0: ${header}`,
  addCondition: 'Ajouter une condition',
  addGroup: 'Ajouter un groupe',
  removeCondition: 'Retirer la condition',
  removeGroup: 'Retirer le groupe',
  added: (item, position, count) => `Ajout\u00a0: ${item}, ${position} sur ${count}.`,
  removed: (item) => `Retrait\u00a0: ${item}.`,
  joined: (join) => `Respecter ${join}.`,
  apply: 'Appliquer',
  applied: 'Filtre appliqué.',
  noColumns: 'Aucune colonne ne peut être filtrée ainsi',
  notEditable: 'non modifiable ici',
};

const columnPanel: LanguagePack['columnPanel'] = {
  ...grid,
  findColumn: 'Rechercher une colonne',
  columnsFound: (count) => (count === 0 ? 'Aucune colonne trouvée' : count === 1 ? '1 colonne trouvée' : `${count} colonnes trouvées`),
  placeOf: (column) => `Position de ${column}`,
  pinnedSide: (side) => (side === 'left' ? 'Figée à gauche' : 'Figée à droite'),
  showAllColumns: 'Tout afficher',
  resetColumns: 'Réinitialiser',
  columnShown: (column) => `${column} : affichée.`,
  columnHidden: (column) => `${column} : masquée.`,
  columnMoved: (column, up, position, count) => `${column}, déplacement vers le ${up ? 'haut' : 'bas'}, position ${position} sur ${count}.`,
  columnPinned: (column, side) => (side ? `${column} : figée à ${side === 'left' ? 'gauche' : 'droite'}.` : `${column} : libérée.`),
  allColumnsShown: 'Toutes les colonnes sont affichées.',
  columnsReset: 'Colonnes réinitialisées.',
  lastColumn: (column) => `${column} reste affichée : il faut au moins une colonne.`,
};

const refusals = {
  large: 'Ce fichier est trop volumineux pour être importé.',
  locked: 'Ce fichier a un mot de passe. Enregistrez une copie sans mot de passe et choisissez-la.',
  kind: 'Ce n’est ni un fichier Excel (.xlsx) ni un fichier CSV.',
  damaged: 'Ce fichier est endommagé et ne peut pas être lu.',
  empty: 'Ce fichier n’a aucune ligne.',
};

const fileImport: LanguagePack['fileImport'] = {
  required: 'Une valeur est nécessaire',
  number: (text) => `« ${text} » n’est pas un nombre`,
  date: (text) => `« ${text} » n’est pas une date`,
  option: (text, options, more) => `« ${text} » ne fait pas partie de ces valeurs : ${options.join(', ')}${more ? ` et ${more} de plus` : ''}`,
  boolean: (text) => `« ${text} » n’est ni oui ni non`,
  reading: (text) => `« ${text} » peut se lire de deux façons`,
  cell: (text) => `Le fichier contient ici l’erreur ${text}`,
  refused: (why) => refusals[why],
};

const ambiguousTime = (zone: string): string => `Cette heure existe deux fois (${zone}) et ce champ ne peut enregistrer que la première`;
const shared: LanguagePack['timeEditor'] = {
  zone: (name, offset) => `${name} (UTC${offset})`,
  recordZone: (name, offset) => `Enregistré dans le fuseau ${name} (UTC${offset})`,
  incomplete: 'Saisissez une valeur complète',
  emptySegment: 'Vide',
  floating: 'Même heure dans tous les fuseaux horaires',
  gap: (at) => `Heure inexistante à cause du changement d’heure, remplacée par ${at}`,
  start: (label) => `${label}, début`,
  end: (label) => `${label}, fin`,
  endBeforeStart: 'La fin précède le début',
  ambiguousTime,
  ambiguousDelete: (zone) => `Cette heure existe deux fois (${zone}) et la série ne peut ignorer que la première`,
  rangeDays: (days) => n(days, 'jour'),
  rangeTime: time,
  nonWorking: 'Jour chômé',
  workTotal: (hours, minutes, hoursPerDay) => `= ${time(hours, minutes)} de travail, à ${decimal.format(hoursPerDay)}\u00a0h par jour`,
  elapsed: 'Temps écoulé en heures et minutes',
  elapsedTotal: (hours, minutes) => `= ${time(hours, minutes)} de temps écoulé`,
  units: { w: 'sem', d: 'j', h: 'h', m: 'min' },
  invalidWork: 'Saisissez une durée comme 1j 4h',
  invalidElapsed: 'Saisissez des heures et des minutes, comme 12h 30min',
  tooLarge: 'Valeur trop grande pour être enregistrée',
  tooEarly: 'Date trop ancienne pour être enregistrée',
  pickTime: (label) => `Choisir l’heure\u00a0: ${label}`,
  hours: 'Heures',
  minutes: 'Minutes',
  dayPeriod: 'Matin ou après-midi',
  setTime: 'Définir l’heure',
  shortcuts: (label) => `Raccourcis\u00a0: ${label}`,
  pickDate: (label) => `Choisir la date\u00a0: ${label}`,
  pickRange: (label) => `Choisir les dates\u00a0: ${label}`,
  pickEnd: 'Début défini. Choisissez la date de fin',
  picked: (date) => `Date choisie\u00a0: ${date}`,
  pickedRange: (first, last) => `Dates choisies\u00a0: ${dates(first, last)}`,
  previousMonth: 'Mois précédent',
  nextMonth: 'Mois suivant',
  weekNumber: 'Sem.',
  week: (week) => `Semaine ${week}`,
  loading: 'Chargement',
  pickMonth: (month) => `Tout le mois\u00a0: ${month}`,
  pickYear: (year) => `Toute l’année ${year}`,
  showMonth: 'Mois',
  showYear: 'Année',
  clear: (label) => `Effacer ${label}`,
  repeat: 'Répétition',
  frequency: (freq) => (freq ? { YEARLY: 'Tous les ans', MONTHLY: 'Tous les mois', WEEKLY: 'Toutes les semaines', DAILY: 'Tous les jours', HOURLY: 'Toutes les heures', MINUTELY: 'Toutes les minutes' }[freq] : 'Ne se répète pas'),
  interval: (freq) => `Intervalle en ${{ YEARLY: 'années', MONTHLY: 'mois', WEEKLY: 'semaines', DAILY: 'jours', HOURLY: 'heures', MINUTELY: 'minutes' }[freq]}`,
  weekdays: 'Jours',
  weekday: (day) => ({ MO: 'Lundi', TU: 'Mardi', WE: 'Mercredi', TH: 'Jeudi', FR: 'Vendredi', SA: 'Samedi', SU: 'Dimanche' })[day],
  month: 'Mois',
  monthName: (month) => ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'][month - 1]!,
  repeatsOn: 'Répéter selon',
  repeatsOnKind: (kind) => (kind === 'day' ? 'Le jour du mois' : 'Le jour de la semaine'),
  monthDay: 'Jour',
  occurrence: 'Position dans le mois',
  ordinal: (nth) => ({ 1: 'Premier', 2: 'Deuxième', 3: 'Troisième', 4: 'Quatrième', [-1]: 'Dernier' })[nth]!,
  weekdayOfMonth: 'Jour de la semaine',
  noSuchDay: 'Ce jour n’existe pas dans ce mois',
  ends: 'Fin',
  ending: (kind) => ({ never: 'Jamais', count: 'Après un nombre de fois', until: 'À une date' })[kind],
  count: 'Nombre de fois',
  until: 'Dernière date',
  wholeNumber: 'Saisissez un nombre entier supérieur ou égal à 1',
  noWeekday: 'Choisissez au moins un jour',
  untilBeforeStart: 'La dernière date précède le début',
  keptParts: (parts) => `Autres règles de répétition conservées telles quelles\u00a0: ${parts}`,
  exceptions: 'Dates ignorées',
  exceptionDate: 'Date à ignorer',
  addException: 'Ignorer la date',
  removeException: (date) => `Retirer ${date}`,
  pickUntil: 'Choisir la dernière date',
  pickException: 'Choisir la date à ignorer',
};

const LINKS = { FS: 'fin à début', SS: 'début à début', FF: 'fin à fin', SF: 'début à fin' } as const;
/** Up to three names, and how many more. */
const someOf = (names: readonly string[]): string => `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` et ${names.length - 3} de plus` : ''}`;
const CONSTRAINTS = {
  ASAP: 'dès que possible',
  ALAP: 'le plus tard possible',
  SNET: 'début au plus tôt le',
  SNLT: 'début au plus tard le',
  FNET: 'fin au plus tôt le',
  FNLT: 'fin au plus tard le',
  MSO: 'doit commencer le',
  MFO: 'doit finir le',
} as const;
const LENGTHS = { work: (m: number) => formatWorkDuration(m, 480, shared.units), clock: (m: number) => formatWorkDuration(m, 1440, shared.units) };
type Lengths = typeof LENGTHS;
const dayOf = (t: Minute): string => formatMinute(t).slice(0, 10);
const startText = (b: BarInfo): string => (b.dateOnly ? dayOf(b.start) : formatMinute(b.start));
const endText = (b: BarInfo): string => (b.dateOnly ? dayOf((b.end - 1) as Minute) : formatMinute(b.end));
const dateText = (b: BarInfo, t: Minute, end = false): string => (b.dateOnly && t % 1440 === 0 ? dayOf((end ? t - 1 : t) as Minute) : formatMinute(t));
const datesText = (b: BarInfo): string => (b.single ? (b.single === 'end' ? `fin ${endText(b)}` : `début ${startText(b)}`) : b.kind === 'milestone' ? startText(b) : `début ${startText(b)}, fin ${endText(b)}`);
const lengthText = (b: Pick<BarInfo, 'duration' | 'elapsed'>, write: Lengths): string => (b.elapsed ? `${write.clock(b.duration)} en temps écoulé` : write.work(b.duration));
const planText = (word: string, b: BarInfo, start: Minute | undefined, end: Minute | undefined): string =>
  start === undefined || end === undefined ? '' : `, ${word} ${b.kind === 'milestone' ? dateText(b, start) : dates(dateText(b, start), dateText(b, end, true))}`;
const workText = (b: BarInfo, write: Lengths): string =>
  b.actualStart === undefined ? '' : `, début réel ${dateText(b, b.actualStart)}${b.actualEnd !== undefined ? `, fin réelle ${dateText(b, b.actualEnd, true)}` : b.remaining === undefined ? '' : `, travail restant ${write.work(b.remaining)}`}`;
/** All a bar says after its dates: its work, plans, deadline, constraints and state. */
const restText = (b: BarInfo, write: Lengths): string =>
  [
    workText(b, write),
    planText('planning de référence', b, b.baselineStart, b.baselineEnd),
    ...(b.baselines ?? []).slice(b.baselineStart === undefined ? 0 : 1).map((x) => planText(x.name === undefined ? 'planning de référence' : `planning de référence ${x.name}`, b, x.start, x.end)),
    planText('planning alternatif', b, b.alternativeStart, b.alternativeEnd),
    b.deadline === undefined ? '' : `, échéance ${dateText(b, b.deadline, true)}${b.late ? ', échéance dépassée' : ''}`,
    ...[b.constraint, b.secondConstraint].map((c) => (c && c.type !== 'ASAP' ? `, ${CONSTRAINTS[c.type]}${'date' in c ? ` ${dateText(b, c.date, c.type[0] === 'F' || c.type === 'MFO')}` : ''}` : '')),
    b.conflict ? ', conflit de planning' : '',
    b.inactive ? ', tâche inactive' : '',
    b.manual ? ', planification manuelle' : '',
    b.critical ? ', critique' : '',
    b.unloaded?.length ? `, en attente de prédécesseurs non chargés\u00a0: ${b.unloaded.map((u) => `${u.name ?? String(u.id)}${u.start === undefined || u.end === undefined ? '' : ` ${dates(formatMinute(u.start), formatMinute(u.end))}`}`).join(', ')}` : '',
    b.selected ? ', tâche sélectionnée' : '',
  ].join('');
const linkText = (l: LinkInfo, write: Lengths): string =>
  `${l.name} (${LINKS[l.type]}${l.lag ? `, décalage ${l.lagUnit === 'percent' ? `${l.lag}\u00a0%` : l.lagUnit === 'elapsed' ? `${write.clock(l.lag)} en temps écoulé` : write.work(l.lag)}` : ''}${l.unscheduled ? ', non planifiée' : ''})`;
const others = (count: number): string => (count ? `, ${n(count, 'autre tâche décalée', 'autres tâches décalées')}` : '');

const gantt: LanguagePack['gantt'] = {
  timeline: 'Chronologie',
  splitter: 'Redimensionner la grille et la chronologie',
  bar: (b, write = LENGTHS) =>
    b.single
      ? `${b.name}, ${b.kind === 'milestone' ? 'jalon, ' : ''}${datesText(b)}, sans ${b.single === 'end' ? 'début' : 'fin'}${restText(b, write)}`
      : b.kind === 'milestone'
        ? `${b.name}, jalon, ${startText(b)}${restText(b, write)}`
        : `${b.name}, ${b.kind === 'summary' ? 'tâche récapitulative, ' : ''}${datesText(b)}, durée ${lengthText(b, write)}${b.hidden ? `, dont ${write.clock(b.hidden)} non affichés` : ''}${b.segments ? `, ${n(b.segments, 'segment')}` : ''}${restText(b, write)}${b.rollup?.length ? `, comprend ${b.rollup.map((r) => `${r.name} ${r.start === r.end ? dateText(b, r.start) : dates(dateText(b, r.start), dateText(b, r.end, true))}`).join(', ')}` : ''}`,
  segment: (s, write = LENGTHS) => `Segment ${s.index} sur ${s.count}, début ${formatMinute(s.start)}, fin ${formatMinute(s.end)}, durée ${lengthText(s, write)}`,
  links: (p, s, write = LENGTHS) => [p.length ? `Prédécesseurs\u00a0: ${p.map((l) => linkText(l, write)).join(', ')}.` : '', s.length ? `Successeurs\u00a0: ${s.map((l) => linkText(l, write)).join(', ')}.` : ''].filter(Boolean).join(' '),
  affected: (count) => n(count, 'tâche décalée', 'tâches décalées'),
  moveMode: (b) =>
    b.single
      ? `Déplacement de la tâche ${b.name}, sans ${b.single === 'end' ? 'début' : 'fin'}. Touches fléchées pour décaler ${b.single === 'end' ? 'la fin' : 'le début'} d’un cran, Entrée pour enregistrer, Échap pour annuler.`
      : `Déplacement de la tâche ${b.name}. Touches fléchées pour déplacer d’un cran, Maj avec les touches fléchées pour changer la fin, Alt avec les touches fléchées pour changer le début, Entrée pour enregistrer, Échap pour annuler.`,
  editAt: (b, count, mode, write = LENGTHS) =>
    `${mode === 'resize-end' ? `fin ${endText(b)}, durée ${lengthText(b, write)}` : mode === 'resize-start' ? `début ${startText(b)}, durée ${lengthText(b, write)}` : datesText(b)}${others(count)}`,
  saved: (b, count) => `Enregistré\u00a0: ${b.name}, ${datesText(b)}${others(count)}`,
  finishMoved: (before, after) => `fin du projet\u00a0: ${after} au lieu de ${before}`,
  linked: (a, b, t) => `Lien créé\u00a0: ${a} vers ${b}, ${LINKS[t]}`,
  linkSelected: (a, b, t) => `Lien ${a} vers ${b}, ${LINKS[t]}. Suppr pour le supprimer, Échap pour le désélectionner.`,
  loadSelected: (tasks) => `${n(tasks.length, 'tâche')}${tasks.length ? '\u00a0: ' : ''}${tasks.slice(0, 5).join(', ')}${tasks.length > 5 ? ` et ${n(tasks.length - 5, 'autre')}` : ''}`,
  unlinked: (count, a, b, t) => (count > 1 ? `${count} liens supprimés` : `Lien supprimé\u00a0: ${a} vers ${b}, ${LINKS[t]}`),
  unlink: 'Supprimer le lien',
  legend: (part) =>
    ({
      task: 'Tâche',
      critical: 'Tâche critique',
      summary: 'Tâche récapitulative',
      milestone: 'Jalon',
      progress: 'Avancement',
      actual: 'Travail réalisé',
      baseline: 'Planning de référence',
      alternative: 'Planning alternatif',
      slack: 'Marge',
      deadline: 'Échéance',
      link: 'Lien',
      today: 'Aujourd’hui',
      statusDate: 'Date d’état',
      progressLine: 'Courbe d’avancement',
    })[part],
  cancelled: (name) => `Annulé, aucun changement\u00a0: ${name}`,
  linkMode: (source) => `Création d’un lien depuis ${source}. Flèche haut et Flèche bas pour choisir la tâche successeur, Flèche gauche et Flèche droite pour changer le type, Entrée pour enregistrer, Échap pour annuler.`,
  linkAt: (a, b, t) => `${a} vers ${b}, ${LINKS[t]}`,
  statusDate: (at, project) => `Date d’état${project === undefined ? '' : ` du projet ${project}`}\u00a0: ${formatMinute(at)}`,
  progressMode: (b, p) => `Modification de l’avancement de la tâche ${b.name}, ${percent(p)}. Touches fléchées pour changer de 10\u00a0%, Maj avec les touches fléchées de 1\u00a0%, Entrée pour enregistrer, Échap pour annuler.`,
  progressAt: percent,
  progressSaved: (name, p) => `Enregistré\u00a0: ${name}, avancement ${percent(p)}`,
  moved: (name, place, target) => `Déplacement effectué\u00a0: ${name}, ${placed(place)} ${target}`,
  copied: (count) => n(count, 'tâche copiée', 'tâches copiées'),
  cut: (count) => `${n(count, 'tâche coupée', 'tâches coupées')}. Coller ${count === 1 ? 'la' : 'les'} déplace`,
  pasted: (count, links) => `${n(count, 'tâche collée', 'tâches collées')}${links ? `, ${n(links, 'lien')}` : ''}`,
  pasteNothing: 'Rien à coller',
  history,
  zoom: (level) => `Niveau de zoom ${level}`,
  cannotSplit: (name) => `Fractionnement impossible\u00a0: ${name} n’a pas de travail d’un côté de cette heure`,
  alternativeShown: (count) => `Planning alternatif affiché, ${n(count, 'tâche')}`,
  alternativeCleared: 'Planning alternatif effacé',
  recalculated: (count) => `Planning recalculé, ${count ? n(count, 'tâche modifiée', 'tâches modifiées') : 'aucune tâche modifiée'}`,
  loadPanel: 'Charge des ressources',
  load: (l, write = LENGTHS) => `${l.resource}, ${formatMinute(l.start)}, ${write.work(l.load)} sur ${write.work(l.available)}${l.over ? ', en surutilisation' : ''}`,
  quarter: (quarter, year) => `T${quarter} ${year}`,
  groupDates: (start, end, dateOnly) => dates(dateOnly ? dayOf(start) : formatMinute(start), dateOnly ? dayOf((end - 1) as Minute) : formatMinute(end)),
  resourceColumn: 'Ressource',
  wbsColumn: 'WBS',
  predecessorColumn: 'Prédécesseurs',
  durationColumn: 'Durée',
  notDuration: (text) => `«\u00a0${text}\u00a0» n’est pas une durée comme 1j 4h`,
  notElapsed: (text) => `«\u00a0${text}\u00a0» est un temps écoulé, non admis pour cette tâche`,
  baselineColumn: (side, name) => `Écart de ${{ start: 'début', end: 'fin', duration: 'durée' }[side]}${name === undefined ? '' : ` (${name})`}`,
  newTask: 'Nouvelle tâche',
  branchLoading: 'Chargement des sous-tâches',
  branchFailed: 'Échec du chargement des sous-tâches',
  notPredecessor: (item, text, problem) => `Élément ${item}, ${text}\u00a0: ${problem === 'task' ? 'aucune tâche ne porte ce nom' : problem === 'type' ? 'le type n’est pas FS, SS, FF ou SF' : 'le décalage n’est pas une durée comme +1j ou -4h'}`,
  unknownResource: (name) => `Aucune ressource ne porte le nom ${name}`,
  notUnits: (text) => `«\u00a0${text}\u00a0» n’est pas un taux d’affectation comme 50\u00a0%`,
  units: shared.units,
  elapsed: 'é',
  refused(r, name) {
    const why = (): string => {
      switch (r.kind) {
        case 'duplicate':
          return 'ce lien existe déjà';
        case 'self':
          return 'une tâche ne peut pas être liée à elle-même';
        case 'subtree':
          return 'une tâche ne peut pas être placée sous l’une de ses sous-tâches';
        case 'cycle':
          return `dépendance circulaire ${[...(r.cycles[0]?.tasks ?? []), r.cycles[0]?.tasks[0]].filter((t) => t !== undefined).map(name).join(' > ')}`;
        case 'conflict':
          return `conflit avec ${r.conflicts.map((c) => name(c.task)).join(', ')}`;
        case 'end-before-start':
          return `la fin précéderait le début pour ${r.tasks.map(name).join(', ')}`;
        case 'no-working-time':
          return `il ne resterait aucun temps de travail pour ${r.tasks.map(name).join(', ')}`;
        case 'actual':
          return `${r.tasks.length < 2 ? 'tâche déjà commencée ou terminée' : 'tâches déjà commencées ou terminées'}, ${r.tasks.map(name).join(', ')}`;
      }
    };
    return `Non enregistré\u00a0: ${why()}`;
  },
  readOnly: (name) => `${name} est en lecture seule`,
  cannotDrop: (name) => `Impossible de déposer ${name} ici`,
  overlap: (task, resource, start, end) => `Non enregistré\u00a0: ${task} créerait un chevauchement sur ${resource}, ${dates(formatMinute(start), formatMinute(end))}`,
  conflictTitle: 'Conflit de planning',
  conflictText: (task, c, to) => `À cet endroit, la tâche ${task} ne respecte plus sa contrainte (${CONSTRAINTS[c.type]} ${formatMinute(c.date)}) et passe au ${formatMinute(to)}.`,
  conflictCancel: 'Annuler',
  conflictRemove: (count) => (count === 1 ? 'Retirer la contrainte' : `Retirer ${n(count, 'contrainte')}`),
  conflictMove: (count) => (count === 1 ? 'Déplacer la contrainte à la nouvelle date' : `Déplacer ${n(count, 'contrainte')} aux nouvelles dates`),
  editTask: (name) => `Modifier ${name}`,
  save: 'Enregistrer',
  nameField: 'Nom',
  datesField: 'Dates',
  progressField: 'Avancement (%)',
  constraintField: 'Contrainte',
  noConstraint: 'Aucune',
  constraintDate: 'Date de contrainte',
  secondConstraintField: 'Deuxième contrainte',
  secondConstraintDate: 'Date de la deuxième contrainte',
  constraintName: (type) => capital(CONSTRAINTS[type]),
  editSaved: (name, count) => `Enregistré\u00a0: ${name}${others(count)}`,
  generalSection: 'Général',
  assignmentSection: 'Affectations',
  linkSection: 'Dépendances',
  calendarSection: 'Calendrier et contraintes',
  unitsField: 'Unités (%)',
  workField: 'Travail',
  totalWork: 'Travail total',
  taskField: 'Tâche',
  linkTypeField: 'Type',
  lagField: 'Décalage',
  linkTypeName: (type) => LINKS[type],
  successorField: 'Successeurs',
  addAssignment: 'Ajouter une ressource',
  addPredecessor: 'Ajouter un prédécesseur',
  addSuccessor: 'Ajouter un successeur',
  removeRow: (name) => `Retirer ${name}`,
  calendarField: 'Calendrier',
  ownCalendarNone: 'Calendrier par défaut',
  calendarName: (key) => key,
  saveEffect: ({ dates, finish, moves, writes }) =>
    [dates && `Après l’enregistrement\u00a0: début ${dates.start}, fin ${dates.end}.`, moves.length > 0 && `Déplace ${someOf(moves)}.`, finish && `Fin du projet\u00a0: ${finish.after} au lieu de ${finish.before}.`, writes.length > 0 && `Modifie les liens de ${someOf(writes)}.`].filter(Boolean).join(' '),
  notHours: (text) => `«\u00a0${text}\u00a0» n’est pas un nombre d’heures comme 4 ou 4h 30m`,
  planChange: (kind) => ({ added: 'Ajoutée', removed: 'Supprimée', moved: 'Déplacée', changed: 'Modifiée' })[kind],
  planColumn: (column) => ({ change: 'Modification', before: 'Avant', after: 'Après' })[column],
  planField: (field) =>
    ({ name: 'Nom', kind: 'Type', parent: 'Tâche récapitulative', dates: 'Dates', duration: 'Durée', segments: 'Segments', progress: 'Avancement', constraint: 'Contrainte', secondConstraint: 'Deuxième contrainte', calendar: 'Calendrier', deadline: 'Échéance', manual: 'Planifiée à la main', active: 'Active', actualStart: 'Début réel', actualEnd: 'Fin réelle', remaining: 'Travail restant', work: 'Travail', fixed: 'Valeur fixe', projectKey: 'Projet', predecessors: 'Prédécesseur', assignments: 'Ressource' })[field],
  planFlag: (on) => (on ? 'Oui' : 'Non'),
  planRestored: (count, moved, left) => `${count ? n(count, 'tâche rétablie', 'tâches rétablies') : 'Rien n’a été rétabli'}${others(moved)}${left ? `, ${n(left, 'élément n’a pas pu être rétabli', 'éléments n’ont pas pu être rétablis')}` : ''}`,
  planLeft: ({ kind, task, other, fields }) =>
    ({
      link: `${task}\u00a0: aucun lien depuis ${other}, qui n’existe plus`,
      assignment: `${task}\u00a0: pas d’affectation à ${other}, qui n’existe plus`,
      parent: `${task}\u00a0: aucune tâche récapitulative, car ${other} n’existe plus`,
      loop: `${task}\u00a0: pas de déplacement vers ${other}, qui est l’une de ses sous-tâches`,
      children: `${task}\u00a0: pas de suppression, car des sous-tâches restent`,
      locked: `${task} est en lecture seule`,
      schedule: `${task}\u00a0: la planification automatique a donné d’autres valeurs\u00a0: ${fields?.join(', ')}`,
    })[kind],
  levelReason: (reason, task) =>
    `${task} ${{
      started: 'a déjà commencé',
      pinned: 'a une date fixe',
      split: 'est fractionnée',
      early: 'commence avant la période nivelée',
      capacity: 'demande plus que ce qui est disponible à toute date de la période nivelée',
      slack: 'n’a pas assez de marge pour une place libre',
      schedule: 'enfreindrait une contrainte à une place libre',
      range: 'ne trouve pas de place libre dans la période nivelée',
      pushed: 'se termine maintenant après la période nivelée',
    }[reason]}`,
  totals: 'Totaux',
  total: (t) => `${t.label}, ${t.from}${t.to ? ` au ${t.to}` : ''}${t.value && ` : ${t.value}`}${t.need ? ` sur ${t.need}` : ''}${t.short ? `, il manque ${t.short}` : ''}`,
  totalFrom: 'Du',
  totalTo: 'Au',
  totalNeed: (label) => `${label}, besoin`,
  shownRange: 'Plage affichée',
  shown: (from, to) => `${from} au ${to}`,
  zoomIn: 'Zoom avant',
  zoomOut: 'Zoom arrière',
  jumpTo: (name, from) => `Aller à ${name}, ${from}`,
  jumped: (name, from, to) => `${name}, du ${from} au ${to}, affiché`,
};

type View = Parameters<LanguagePack['scheduler']['view']>[0];
const VIEWS: Readonly<Record<View, string>> = {
  day: 'Jour',
  week: 'Semaine',
  'week-agenda': 'Agenda de la semaine',
  'month-list': 'Liste du mois',
  'day-timeline': 'Chronologie par jour',
  month: 'Mois',
  year: 'Année',
  agenda: 'Agenda',
  grid: 'Grille',
  'resource-day': 'Jour par ressource',
  'resource-week': 'Semaine par ressource',
  'resource-two-weeks': '2 semaines par ressource',
  'resource-month': 'Mois par ressource',
  'resource-period': 'Période par ressource',
  units: 'Ressources en colonnes',
  'units-period': 'Ressources par jour',
  period: 'Période',
};
/** A step of a view with `précédent` or `suivant`, which agree with the length it goes by. */
const step = (view: View, days: number, word: string): string =>
  view === 'agenda' ? `${n(days, 'jour')} ${word}${days < 2 ? '' : 's'}` : view === 'units' || view.endsWith('day') ? `Jour ${word}` : view === 'grid' || view === 'month-list' || view.endsWith('month') ? `Mois ${word}` : view === 'resource-two-weeks' ? `2 semaines ${word}es` : `${view === 'year' ? 'Année' : view.endsWith('period') ? 'Période' : 'Semaine'} ${word}e`;
const nth = (at: number, day: string): string =>
  at < -2 ? `le ${-at}e ${day} en partant de la fin` : at === -2 ? `l’avant-dernier ${day}` : `le ${at === -1 ? 'dernier' : (['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième'][at - 1] ?? `${at}e`)} ${day}`;
const SHIFT = ', avec Maj pour changer la fin';
const SIDEWAYS = 'Flèche gauche et Flèche droite';
const UPRIGHT = 'Flèche haut et Flèche bas';
const EVENT_KEYS = 'F2 pour le modifier, Suppr pour le supprimer.';
const place = (resource: string | undefined): string => (resource === undefined ? '' : `${resource}, `);
const event = (count: number): string => n(count, 'événement');

const scheduler: LanguagePack['scheduler'] = {
  scheduler: 'Planificateur',
  viewGroup: 'Affichage',
  groups: 'Groupes',
  readOnlyGroup: 'lecture seule',
  readOnly: (title) => `${title} est en lecture seule`,
  cannotDrop: (title) => `Impossible de déposer ${title} ici`,
  repeating: (title) => `${title} se répète. Modifiez ses horaires dans une vue calendrier`,
  today: 'Aujourd’hui',
  view: (view) => VIEWS[view],
  previous: (view, days) => step(view, days, 'précédent'),
  next: (view, days) => step(view, days, 'suivant'),
  weeks: (count, part) => (part === 'previous' ? (count === 1 ? 'Semaine précédente' : `${count} semaines précédentes`) : part === 'next' ? (count === 1 ? 'Semaine suivante' : `${count} semaines suivantes`) : count === 1 ? '1 semaine' : `${count} semaines`),
  weeksEdge: (side, count, title, when) => `${side === 'start' ? 'Début' : 'Fin'} de la vue ${count === 1 ? '1 semaine' : `${count} semaines`}. ${title}, ${when}`,
  viewShown: (view, title) => `Vue ${VIEWS[view]}, ${title}`,
  help(layout, snap, create) {
    const slot = (arrows: string): string => `Échap sur un événement pour aller à son créneau\u00a0: ${arrows}${create ? ', Entrée pour créer un événement' : ''}, E ou Maj+E pour aller à l’événement suivant ou précédent.`;
    const pick = (moves: string): string => `Espace sur un événement pour le sélectionner, Entrée pour le déplacer\u00a0: ${moves}. ${EVENT_KEYS}`;
    switch (layout) {
      case 'time':
        return `Touches fléchées pour passer d’un événement à l’autre, d’un jour à l’autre et à la ligne des journées entières. Espace sur un événement pour le sélectionner, Entrée pour le déplacer, ${EVENT_KEYS} ${slot(`touches fléchées pour avancer de ${snap} minutes ou d’un jour`)}`;
      case 'month':
        return `Touches fléchées pour passer d’un jour à l’autre, ou d’un événement à l’autre dans un jour et entre les jours. Début et Fin pour aller au premier et au dernier événement du jour. Espace sur un événement pour le sélectionner, Entrée pour le déplacer, ${EVENT_KEYS} Pendant le déplacement, Maj avec une touche fléchée pour changer la fin. Échap sur un événement pour aller à son jour\u00a0: E ou Maj+E pour aller à l’événement suivant ou précédent${create ? ', Entrée pour créer un événement' : ''}.`;
      case 'year':
        return 'Touches fléchées pour passer d’un jour à l’autre, Page précédente et Page suivante pour passer d’un mois à l’autre. Entrée ou Espace sur un jour pour afficher ses événements.';
      case 'timeline':
        return `${SIDEWAYS} pour passer d’un événement à l’autre d’une ressource, ${UPRIGHT} pour aller à l’événement le plus proche d’une autre ressource. ${pick(`${SIDEWAYS} pour le déplacer dans le temps${SHIFT}, ${UPRIGHT} pour le placer sur une autre ressource`)} ${slot('touches fléchées pour avancer d’un cran ou d’une ressource')}`;
      case 'units':
        return `${UPRIGHT} pour passer d’un événement à l’autre d’une ressource et à la ligne des journées entières, ${SIDEWAYS} pour aller à l’événement le plus proche d’une autre ressource. ${pick(`${UPRIGHT} pour le décaler de ${snap} minutes${SHIFT}, ${SIDEWAYS} pour le placer sur une autre ressource`)} ${slot(`${UPRIGHT} pour avancer de ${snap} minutes, ${SIDEWAYS} pour changer de ressource`)}`;
      case 'units-period':
        return `Chaque colonne est une ressource pour un jour. ${UPRIGHT} pour passer d’un événement à l’autre d’une colonne et à la ligne des journées entières, ${SIDEWAYS} pour aller à l’événement le plus proche d’une autre colonne, avec Ctrl ou Cmd à la même colonne du jour ou de la ressource qui suit. ${pick(`${UPRIGHT} pour le décaler de ${snap} minutes${SHIFT}, ${SIDEWAYS} pour le placer dans une autre colonne`)} ${slot(`${UPRIGHT} pour avancer de ${snap} minutes, ${SIDEWAYS} pour changer de colonne`)}`;
      case 'day-timeline':
        return `${SIDEWAYS} pour passer d’un événement à l’autre d’un jour, ${UPRIGHT} pour aller à l’événement le plus proche d’un autre jour. ${pick(`${SIDEWAYS} pour le décaler de ${snap} minutes${SHIFT}, ${UPRIGHT} pour le décaler d’un jour`)} ${slot(`${SIDEWAYS} pour avancer de ${snap} minutes, ${UPRIGHT} d’un jour`)}`;
      case 'agenda':
        return `${UPRIGHT} pour passer d’un événement à l’autre. Espace pour sélectionner un événement, Entrée ou ${EVENT_KEYS}`;
    }
  },
  time: 'Heure',
  times: 'Horaires',
  allDay: 'Journée entière',
  period: range,
  allDayPeriod: (days) => `${days}, journée entière`,
  selected: 'sélectionné',
  slot: (when, resource) => `Créneau, ${place(resource)}${when}`,
  total: (when, total) => `${when}, total ${total}`,
  folded: (resource, collapsed, count) => `${resource}, groupe ${collapsed ? 'réduit' : 'développé'}, ${n(count, 'ressource')}`,
  foldKeys: 'Moins pour réduire le groupe de la ligne, Plus pour le développer.',
  more: (count) => `+${n(count, 'autre')}`,
  moreEvents: (count, when) => `+${n(count, 'autre événement', 'autres événements')}, ${when}`,
  moreOnDay: (count, day) => `${n(count, 'autre événement', 'autres événements')} le ${day}`,
  yearDay: (day, count) => `${day}, ${event(count)}`,
  monthListKeys: 'Les flèches choisissent un jour, Début et Fin le premier et le dernier jour de sa semaine, Page précédente et Page suivante le même jour d’un autre mois. Entrée va aux événements du jour et Échap revient.',
  monthScrollKeys: 'Page précédente et Page suivante vont au même jour d’un autre mois. Les semaines se suivent sans fin.',
  noEvents: 'Aucun événement',
  until: (at) => `Jusqu’à ${at}`,
  continues: (day, before, after) => `partie du ${day}, ${before && after ? 'commence avant ce jour et continue le lendemain' : before ? 'commence avant ce jour' : 'continue le lendemain'}`,
  ends: (day) => `Fin\u00a0: ${day}`,
  unassigned: 'Non affecté',
  resource: 'Ressource',
  repeats(r) {
    if (!r) return 'se répète';
    const [every, unit] = ({ YEARLY: ['tous', 'ans'], MONTHLY: ['tous', 'mois'], WEEKLY: ['toutes', 'semaines'], DAILY: ['tous', 'jours'], HOURLY: ['toutes', 'heures'], MINUTELY: ['toutes', 'minutes'] } as const)[r.freq];
    let out = `se répète ${every} les ${r.interval === 1 ? '' : `${r.interval} `}${unit}`;
    if (r.days.length) out += `, ${r.days.map((d) => (d.nth === undefined ? `le ${d.name}` : nth(d.nth, d.name))).join(', ')}`;
    if (r.monthDays.length) out += `, le ${r.monthDays.join(', ')} du mois`;
    if (r.count !== undefined) out += `, ${r.count} fois`;
    else if (r.until !== undefined) out += `, jusqu’au ${r.until}`;
    return out;
  },
  newEvent: 'Nouvel événement',
  keys(k) {
    const shift = k.resize ? SHIFT : '';
    if (k.units) {
      const across = k.rows ? `${SIDEWAYS} pour ${k.columns ? 'passer à la colonne suivante, avec Ctrl ou Cmd à la même colonne du jour ou de la ressource qui suit' : 'changer de ressource'}` : '';
      if (k.layout !== 'time') return across || 'Les touches fléchées ne le déplacent pas';
      return `${UPRIGHT} pour décaler de ${k.snap} minutes${shift}${across ? `, ${across}` : ''}`;
    }
    if (k.days) return k.layout === 'time' ? `${SIDEWAYS} pour décaler de ${k.snap} minutes${shift}, ${UPRIGHT} pour décaler d’un jour` : `Touches fléchées pour décaler d’un jour${shift}`;
    if (k.lane) return `${SIDEWAYS} pour décaler ${k.layout === 'time' ? `de ${k.snap} minutes` : 'd’un jour'}${shift}${k.rows ? `, ${UPRIGHT} pour changer de ressource` : ''}`;
    if (k.layout === 'time') return `${UPRIGHT} pour décaler de ${k.snap} minutes${shift}, ${SIDEWAYS} pour décaler d’un jour`;
    return k.layout === 'month' ? `Touches fléchées pour décaler d’un jour ou d’une semaine${shift}` : `${SIDEWAYS} pour décaler d’un jour${shift}`;
  },
  moving: (title, keys) => `Déplacement en cours\u00a0: ${title}. ${keys}. Entrée pour déposer, Échap pour annuler.`,
  creating: (when, keys, resource) => `Nouvel événement, ${place(resource)}${when}. ${keys}. Entrée pour créer, Échap pour annuler.`,
  edge: (side, view, title, when) => `${side === 'start' ? 'Début' : 'Fin'} de la vue ${VIEWS[view]}. ${title}, ${when}`,
  createCancelled: 'Création annulée',
  moveCancelled: 'Déplacement annulé',
  keepsResources: (title) => `${title} se répète et conserve donc ses ressources`,
  created: (when, resource, denied) => `Événement créé, ${place(resource)}${when}${denied === undefined ? '' : `, non affecté à ${denied}`}`,
  moved: (title, when, resource) => `Déplacement effectué\u00a0: ${title}, ${place(resource)}${when}`,
  copied: (count) => n(count, 'événement copié', 'événements copiés'),
  pasted: (count) => n(count, 'événement collé', 'événements collés'),
  pasteNothing: 'Rien à coller',
  group: (title, count) => `${title} et ${n(count, 'autre')}`,
  notMoved: (title, resource) => `Non déplacé\u00a0: ${title} ne peut pas aller sur ${resource}`,
  overlap: (title, resource, when) => `Non déplacé\u00a0: ${title} créerait un chevauchement sur ${resource}, ${when}`,
  blocked: (when) => `Indisponible\u00a0: ${when}, créneau bloqué`,
  refused: (title) => `Non enregistré\u00a0: modification refusée pour ${title}`,
  recurring: (action) => (action === 'edit' ? 'Modifier l’événement périodique' : 'Supprimer l’événement périodique'),
  scopePrompt: (action, title) => (action === 'edit' ? `Appliquer la modification de ${title} à\u00a0:` : `Supprimer ${title}\u00a0:`),
  scope: (scope) => ({ this: 'Cet événement seulement', following: 'Cet événement et les suivants', all: 'Tous les événements' })[scope],
  scopeRefused: (label) => `L’option «\u00a0${label}\u00a0» ne peut pas être appliquée\u00a0: la règle de répétition ne peut pas exprimer ce déplacement, par exemple le deuxième mardi décalé d’un jour. Choisissez une autre option ou annulez.`,
  rdateRefused: (label) => `L’option «\u00a0${label}\u00a0» ne peut pas être appliquée\u00a0: la série se répète aussi à des dates ajoutées, que cette option ne peut pas modifier. Choisissez une autre option ou annulez.`,
  exceptionsLost: (label, n) => `L’option «\u00a0${label}\u00a0» supprime ${n === 1 ? 'un événement modifié séparément que la nouvelle règle ne contient plus' : `${n} événements modifiés séparément que la nouvelle règle ne contient plus`}. Choisissez-la à nouveau pour continuer.`,
  editEvent: (title) => `Modifier ${title}`,
  saved: (title) => `Enregistré\u00a0: ${title}`,
  deleted: (title) => `Supprimé\u00a0: ${title}`,
  delete: 'Supprimer',
  cancel: 'Annuler',
  save: 'Enregistrer',
  loading: 'Chargement des événements…',
  loadError: (message) => `Échec du chargement des événements\u00a0: ${message}`,
  retry: 'Réessayer',
  titleField: 'Titre',
  startField: 'Début',
  endField: 'Fin',
  dateField: 'Date',
  timeField: 'Heure',
  allDayField: 'Journée entière',
  resourceField: 'Ressource',
  memberField: 'Calendrier',
  recurrenceField: 'Règle de répétition',
  buffers: (before, after) => [before && `${n(before, 'minute')} avant`, after && `${n(after, 'minute')} après`].filter(Boolean).join(', '),
  bufferBeforeField: 'Minutes avant',
  bufferAfterField: 'Minutes après',
  zoneField: 'Fuseau horaire',
  links: (before, after) => [before.length ? `prédécesseurs\u00a0: ${before.join(', ')}` : '', after.length ? `successeurs\u00a0: ${after.join(', ')}` : ''].filter(Boolean).join(', '),
  linkKeys: 'L sur un événement pour le lier à un autre, K pour choisir son lien suivant.',
  linkMode: (source) => `Création d’un lien depuis ${source}. ${UPRIGHT} pour choisir l’événement successeur, Page précédente et Page suivante pour en choisir un sur une autre ligne, ${SIDEWAYS} pour changer le type, Entrée pour enregistrer, Échap pour annuler.`,
  linkAt: (a, b, t) => `${a} vers ${b}, ${LINKS[t]}`,
  linkRefused: (why, a, b, circle) =>
    `Lien non créé\u00a0: ${why === 'self' ? 'un événement ne peut pas être lié à lui-même' : why === 'duplicate' ? `ce lien existe déjà, ${a} vers ${b}` : why === 'cycle' ? `les liens formeraient une boucle, ${circle.join(', ')}` : `${a} ne peut pas être lié à ${b}`}`,
  linkCancelled: 'Création du lien annulée',
  linked: gantt.linked,
  linkSelected: gantt.linkSelected,
  unlinked: gantt.unlinked,
  unlink: 'Supprimer le lien',
};

const card = (count: number): string => n(count, 'carte');

const kanban: LanguagePack['kanban'] = {
  board: 'Tableau Kanban',
  help: (editable, related) =>
    `Espace pour prendre la carte ou les cartes sélectionnées, touches fléchées pour les déplacer, Espace pour les déposer, Échap pour annuler. Ctrl+Espace pour sélectionner.${editable ? ' Entrée pour modifier la carte.' : ''}${related ? ' R pour aller à la carte associée suivante, Maj+R à la précédente.' : ''}`,
  selected: 'sélectionnée',
  dropPosition: 'Emplacement de dépôt',
  card: 'carte',
  wip: (state, inLane) => `${{ at: 'limite atteinte', over: 'limite dépassée', blocked: 'bloquée' }[state]}${inLane ? ' dans un couloir' : ''}`,
  column: (label, count, limit, state) => `${label}, ${card(count)}${limit === null ? '' : `, limite ${limit}`}${state && `, ${state}`}`,
  lane: (label, count) => `${label}, ${card(count)}`,
  toggleColumn: (collapsed, label) => `${collapsed ? 'Développer' : 'Réduire'} la colonne ${label}`,
  toggleLane: (collapsed, label) => `${collapsed ? 'Développer' : 'Réduire'} le couloir ${label}`,
  cell: (name, shown, count, limit, state) => `${name}, ${shown < count ? `${shown} sur ${n(count, 'carte affichée', 'cartes affichées')}` : card(count)}${limit === null ? '' : `, limite ${limit}`}${state && `, ${state}`}`,
  position: (name, index, of) => `${name}, position ${index} sur ${of}.`,
  refused(r, at) {
    switch (r.kind) {
      case 'wip':
        return `${at} accepte ${card(r.limit)} au maximum. Le déplacement porterait le total à ${r.count}.`;
      case 'unknown-column':
        return `${String(r.column)} n’est pas une colonne où placer des cartes.`;
      case 'unknown-lane':
        return `${String(r.lane)} n’est pas un couloir où placer des cartes.`;
      case 'unknown-card':
        return 'Une carte déplacée n’existe plus.';
      case 'stale':
        return 'Le tableau a changé pendant le déplacement. Réessayez.';
      case 'not-allowed':
        return 'Cette carte ne peut pas être placée ici.';
    }
  },
  dropBlocked: (why) => `Dépôt impossible ici. ${why}`,
  readOnly: (name) => `${name} est en lecture seule`,
  cards: card,
  pickedUp: (name, position) => `Déplacement en cours\u00a0: ${name}. ${position} Touches fléchées pour déplacer, Espace pour déposer, Échap pour annuler.`,
  dropped: (name, position) => `Dépôt effectué\u00a0: ${name}, ${position}`,
  notMoved: (name, position) => `Non déplacé\u00a0: ${name}, reste dans ${position}`,
  cannotMove: (name, why) => `Impossible de déplacer ${name}. ${why}`,
  writeFailed: reason,
  moveCancelled: 'Déplacement annulé.',
  sorted: 'Le tableau est trié\u00a0: les cartes gardent l’ordre de tri dans une cellule.',
  history,
  selection: (selected, count) => `${selected ? 'Sélectionnée' : 'Non sélectionnée'}, ${count} dans la sélection.`,
  editCard: (name) => `Modifier ${name}`,
  related: (count) => n(count, 'carte associée', 'cartes associées'),
  relatedCard: (index, of) => `Carte associée ${index} sur ${of}.`,
  noRelated: 'Aucune carte associée affichée.',
  addRelation: 'Ajouter une carte associée',
  relation: (name, kind) => (kind === undefined ? name : `${name} (${kind})`),
  missingCard: (id) => `Carte introuvable ${String(id)}`,
  removeRelation: (relation) => `Retirer ${relation}`,
  relationChanged: (added, relation) => `${added ? 'Ajout' : 'Retrait'}\u00a0: ${relation}.`,
  editDiscarded: 'Modification abandonnée\u00a0: la carte a été supprimée.',
  overdue: 'En retard',
  cancel: 'Annuler',
  save: 'Enregistrer',
  columnKeys: 'Ctrl+Maj+Flèche gauche et Ctrl+Maj+Flèche droite pour déplacer la colonne, F2 pour la renommer.',
  columnName: (label) => `Nom de la colonne ${label}`,
  columnMoved: (label, position, count) => `Colonne ${label} déplacée, position ${position} sur ${count}`,
  columnNotMoved: (label, position, count) => `Colonne ${label} non déplacée, position ${position} sur ${count}`,
  columnRenamed: (from, to) => `Colonne ${from} renommée en ${to}`,
  columnRefused: (label, why) => why || `La colonne ${label} ne peut pas être modifiée ainsi`,
};

const STEPS = { day: 'du jour', week: 'de la semaine', month: 'du mois', quarter: 'du trimestre' } as const;
const hours = (minutes: number): string => `${decimal.format(minutes / 60)}\u00a0h`;

const timelineView: LanguagePack['timelineView'] = {
  timeline: 'Chronologie',
  lane: 'Couloir',
  none: 'Aucun',
  today: 'Aujourd’hui',
  previous: (preset) => `${UNITS[preset]} ${preset === 'week' ? 'précédente' : 'précédent'}`,
  next: (preset) => `${UNITS[preset]} ${preset === 'week' ? 'suivante' : 'suivant'}`,
  preset: (preset) => UNITS[preset],
  presets: 'Unité de temps',
  item: (title, when, lane) => `${title}, ${when}, ${lane}`,
  selected: 'sélectionné',
  predecessors: (titles) => `Prédécesseurs\u00a0: ${titles.join(', ')}`,
  untitled: 'Sans titre',
  more: (count, lane, when) => `${n(count, 'autre élément', 'autres éléments')}, ${lane}, ${when}`,
  periods: 'Périodes',
  period: (name, when) => `${name}, ${when}`,
  keys: 'Touches fléchées pour passer d’un élément à l’autre, Début et Fin pour aller au premier et au dernier d’un couloir ou d’une liste, Page précédente et Page suivante pour avancer d’une page. Espace pour sélectionner un élément, Entrée pour le déplacer, F2 pour modifier ses dates et son couloir.',
  moving: (title, periods) =>
    `Déplacement en cours\u00a0: ${title}. ${SIDEWAYS} pour le décaler, avec Maj pour changer la fin, avec Alt pour changer le début. ${UPRIGHT} pour changer de couloir${periods ? ', Flèche haut depuis le premier couloir pour aller aux périodes' : ''}. Entrée pour déposer, Échap pour annuler.`,
  edge: (side, preset, title, when) => `${side === 'start' ? 'Début' : 'Fin'} ${STEPS[preset]}. ${title}, ${when}`,
  endUnchanged: (title, when) => `Fin inchangée\u00a0: ${title}, ${when}`,
  startUnchanged: (title, when) => `Début inchangé\u00a0: ${title}, ${when}`,
  undated: 'Sans dates',
  moveCancelled: 'Déplacement annulé',
  moved: (title, when, to) => `Déplacement effectué\u00a0: ${title}, ${when}, ${to}`,
  notMoved: (title, to) => `Non déplacé\u00a0: ${title} ne peut pas aller dans ${to}`,
  readOnly: (title) => `${title} est en lecture seule`,
  cannotDrop: (title) => `Impossible de déposer ${title} ici`,
  unschedule: 'Retirer les dates',
  unscheduled: (title) => `Déplacement effectué\u00a0: ${title}, sans dates`,
  cannotClear: (title) => `Non déplacé\u00a0: ${title} conserve ses dates`,
  refused: (title, to) => `Non déplacé\u00a0: ${title}, déplacement refusé vers ${to}`,
  ambiguousTime,
  overlap: (title, lane, when) => `Non déplacé\u00a0: ${title} créerait un chevauchement dans ${lane}, ${when}`,
  load: (lane, when, load, available, over) => `${lane}, ${when}, ${hours(load)} sur ${hours(available)}${over ? ', en surutilisation' : ''}`,
  sum: (lane, when, sum) => `${lane}, ${when}, total ${sum}`,
  overCount: (lane, count) => `${lane}, ${n(count, 'cellule')} en surutilisation`,
  assigned: (when) => `affectation ${when}`,
  editItem: (title) => `Modifier ${title}`,
  dateField: 'Dates',
  timeField: 'Dates et heures',
  save: 'Enregistrer',
  cancel: 'Annuler',
  loading: 'Chargement des éléments…',
  loadError: (message) => `Échec du chargement des éléments\u00a0: ${message}`,
  retry: 'Réessayer',
};

const workCalendar: LanguagePack['workCalendar'] = {
  week: 'Horaires de la semaine',
  exceptions: 'Jours fériés et exceptions',
  ranges: 'Horaires d’une période',
  dayOff: 'Chômé',
  add: 'Ajouter des horaires',
  remove: 'Retirer',
  edit: 'Modifier',
  set: 'Appliquer',
  cancel: 'Annuler',
  start: 'Début',
  end: 'Fin',
  from: 'Premier jour',
  to: 'Dernier jour',
  name: 'Nom',
  also: 'Mêmes horaires le',
  addException: 'Ajouter une exception',
  addRange: 'Ajouter une période',
  working: 'Travaillé',
  year: 'Année',
  total: (count) => `${count}\u00a0h`,
  action: (verb, what) => `${verb} ${what}`,
  incomplete: 'Saisissez les deux heures.',
  incompleteDate: 'Saisissez les deux jours.',
  emptyHours: 'Le début et la fin sont identiques.',
  overnight: (start, midnight, end) => `Ces horaires passent minuit. Saisissez ${range(start, midnight)} ici et ${range(midnight, end)} le lendemain.`,
  overlapHours: 'Chevauche d’autres horaires de ce jour.',
  overlap: (what) => `Chevauche ${what}.`,
  backwards: 'Le dernier jour précède le premier.',
  tooLong: 'Plus d’un an. Utilisez les horaires d’une période.',
  tooLongRange: 'Plus de cent ans.',
  pending: 'Appliquez ou annulez d’abord cette saisie.',
  noWork: 'Ce calendrier n’a aucun temps de travail\u00a0: aucune tâche ne peut être planifiée.',
  yearly: 'Tous les ans',
  untilYear: 'Jusqu’à l’année',
  writes: (years, days) => `Jours ajoutés\u00a0: ${days} au total, une fois par an. Nombre d’années\u00a0: ${years}.`,
  removeYearly: 'Retirer de toutes les années',
  badYear: 'Saisissez une année comprise entre celle du premier jour et 9999.',
};

/** The one mark a view of the kit sets itself. Any other, and every kind, is the app's own text. */
const mark = (name: string): string => (name === 'critical' ? 'critique' : name);
const node = (count: number | string): string => n(count, 'nœud');

/** What the graph waits for a press on. */
const PRESS = {
  connect: 'Appuyez sur le nœud à lier',
  parent: 'Appuyez sur le nouveau parent, ou sur un endroit vide pour aucun',
  end: 'Appuyez sur le nœud où va cette extrémité',
  move: 'Appuyez à l’endroit où va le nœud',
  resize: 'Appuyez à l’endroit où va ce côté',
} as const;
/** The sides nodes line up at. */
const SIDE = { left: 'Bord gauche', center: 'Centre horizontal', right: 'Bord droit', top: 'Bord supérieur', middle: 'Centre vertical', bottom: 'Bord inférieur' } as const;
const ALIGN = { left: 'à gauche', center: 'au centre horizontalement', right: 'à droite', top: 'en haut', middle: 'au centre verticalement', bottom: 'en bas' } as const;

/** The edges that went along with the nodes of an edit. */
const links = (edges: number): string => (edges ? `, ${n(edges, 'lien')}` : '');
const graph: LanguagePack['graph'] = {
  graph: 'graphe',
  help: 'Touches fléchées pour aller au nœud le plus proche dans cette direction, Début et Fin pour aller au premier et au dernier nœud. ] et [ pour aller aux liens sortants et entrants. Sur un lien, Entrée pour aller à l’autre extrémité, Échap pour revenir. Plus et Moins pour zoomer. L sur un nœud pour créer un lien\u00a0: touches fléchées pour choisir la cible, K pour choisir le type, Entrée pour lier, Échap pour annuler. Sur un lien, K pour changer le type, Suppr pour le supprimer, F2 pour ouvrir son éditeur s’il en a un. Entrée sur un nœud déplaçable pour le déplacer\u00a0: touches fléchées pour le déplacer, Entrée pour enregistrer, Échap pour annuler. R sur un nœud redimensionnable pour le redimensionner de la même façon. F2 sur un nœud pour ouvrir son éditeur s’il en a un, N pour ajouter un nœud là où c’est possible. Espace pour ajouter un nœud à la sélection ou l’en retirer, Maj+Espace pour sélectionner la suite depuis le dernier. Sur un nœud groupe, Espace pour le réduire ou le développer, Ctrl+Espace pour le sélectionner. Là où un cadre peut sélectionner des nœuds, Ctrl+A pour tous les sélectionner, Échap pour effacer la sélection. Déplacer un nœud sélectionné déplace tous les nœuds sélectionnés. Ctrl+Entrée sur un nœud pour demander à l’application de l’ouvrir. P sur un nœud pour choisir son parent\u00a0: touches fléchées pour choisir, Entrée pour enregistrer, Suppr pour retirer le parent, Échap pour annuler.',
  zoom: (at) => `Zoom ${at}`,
  edge: (source, target, kind, marks = []) => `${source} vers ${target}${[...(kind === undefined ? [] : [kind]), ...marks.map(mark)].map((m) => `, ${m}`).join('')}`,
  portHelp: 'Pendant la création d’un lien, O pour choisir le port du nœud atteint ou du nœud de départ.',
  port: (name, port) => `${name}, ${port}`,
  connectFrom: (source) => `Création d’un lien depuis ${source}`,
  connectCancelled: 'Création du lien annulée',
  saved: (edge) => `Enregistré\u00a0: ${edge}`,
  deleted: (edge) => `Supprimé\u00a0: ${edge}`,
  deletedMerged: (edge, more, drawn) => `Supprimé\u00a0: ${edge}, ${n(more, 'autre lien encore représenté', 'autres liens encore représentés')} par ${drawn}`,
  refused: (refusal, edge) =>
    `Non enregistré, ${refusal ? { self: 'un nœud ne peut pas être lié à lui-même', duplicate: 'ce lien existe déjà', cycle: 'ce lien créerait une boucle', 'read-only': 'les liens sont en lecture seule' }[refusal.kind] : 'la modification a été refusée'}\u00a0: ${edge}`,
  save: 'Enregistrer',
  remove: 'Supprimer',
  cancel: 'Annuler',
  moving: (name, x, y) => `Déplacement en cours\u00a0: ${name}, ${x}, ${y}`,
  moved: (name, x, y) => `Déplacement effectué\u00a0: ${name}, ${x}, ${y}`,
  nodes: node,
  moveCancelled: 'Déplacement annulé',
  collapsed: (group, hidden) => `Groupe réduit\u00a0: ${group}, ${node(hidden)} à l’intérieur`,
  expanded: (group) => `Groupe développé\u00a0: ${group}`,
  grouping: (name) => `Choix du parent de ${name}`,
  inGroup: (name, group) => (group === undefined ? `${name} sans parent` : `${name} dans ${group}`),
  groupCancelled: 'Changement de parent annulé',
  parentReadOnly: (group) => `Non enregistré, le groupe est en lecture seule ici\u00a0: ${group}`,
  resizing: (name, width, height) => `Redimensionnement en cours\u00a0: ${name}, ${width} sur ${height}`,
  resized: (name, width, height) => `Redimensionnement effectué\u00a0: ${name}, ${width} sur ${height}`,
  resizeCancelled: 'Redimensionnement annulé',
  edited: (name) => `Enregistré\u00a0: ${name}`,
  add: 'Ajouter un nœud',
  added: (label) => `Ajout\u00a0: ${label}`,
  table: 'Tableau de données',
  node: 'Nœud',
  values: 'Valeurs',
  incoming: 'Liens entrants',
  outgoing: 'Liens sortants',
  end: (e) => {
    const more = [e.port, e.kind, ...e.marks.map(mark), e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name} (${more.join(', ')})` : e.name;
  },
  links: (incoming, outgoing) => [incoming.length ? `Liens depuis ${incoming.join(', ')}.` : '', outgoing.length ? `Liens vers ${outgoing.join(', ')}.` : ''].filter(Boolean).join(' '),
  readOnly: (name) => `${name} est en lecture seule`,
  selected: 'sélectionné',
  selection: (selected, count) => `${selected ? 'Sélectionné' : 'Non sélectionné'}, ${count} dans la sélection.`,
  historyHelp: 'Ctrl+Z pour annuler, avec Maj en plus pour rétablir.',
  removalHelp: 'Suppr sur un nœud pour le supprimer avec ses liens. S’il est sélectionné, tous les nœuds sélectionnés sont supprimés.',
  clipboardHelp: 'Ctrl+C pour copier un nœud ou les nœuds sélectionnés, Ctrl+V pour les coller, Ctrl+D pour les dupliquer. Ctrl+X pour les couper là où des nœuds peuvent être supprimés.',
  history,
  removed: (name, edges) => `Supprimé\u00a0: ${name}${links(edges)}`,
  copied: (name) => `Copié\u00a0: ${name}`,
  pasted: (name, edges) => `Collé\u00a0: ${name}${links(edges)}`,
  pasteNothing: 'Rien à coller',
  reconnectHelp: 'Sur un lien, S pour déplacer son début et T pour déplacer sa fin\u00a0: touches fléchées pour choisir le nœud, Entrée pour enregistrer, Échap pour annuler.',
  reconnecting: (edge, end) => `Déplacement ${end === 'source' ? 'du début' : 'de la fin'}\u00a0: ${edge}`,
  cannotConnect: (edge) => `Liaison impossible\u00a0: ${edge}`,
  snapHelp: 'Pendant le déplacement d’un nœud, Alt avec une touche fléchée le déplace d’un pixel. A aligne ou répartit les nœuds sélectionnés.',
  lined: (side, name) => `${SIDE[side]} aligné avec ${name}`,
  align: 'Aligner les nœuds',
  alignTo: (side) => `Aligner ${ALIGN[side]}`,
  distribute: (axis) => `Répartir ${axis === 'x' ? 'horizontalement' : 'verticalement'}`,
  aligned: (nodes, side) => `Alignement ${ALIGN[side]} effectué\u00a0: ${nodes}`,
  distributed: (nodes, axis) => `Répartition ${axis === 'x' ? 'horizontale' : 'verticale'} effectuée\u00a0: ${nodes}`,
  alignFew: 'Sélectionnez au moins deux nœuds déplaçables',
  nodeToolbarHelp: 'Tab sur un nœud sélectionné mène à ses actions. Après Lier ou Déplacer, un appui sur la cible termine, comme Entrée, et Échap annule.',
  nodeToolbar: (node) => `Actions pour ${node}`,
  connectNode: 'Lier',
  moveNode: 'Déplacer',
  parentNode: 'Changer le parent',
  duplicateNode: 'Dupliquer',
  selectMore: 'Sélectionner plusieurs',
  pressTarget: (kind) => PRESS[kind],
  insertHelp: 'N sur un lien y insère un nœud.',
  insertNode: (edge) => `Insérer un nœud dans ${edge}`,
  insertKind: 'Type du lien vers le nœud suivant',
  inserted: (node, source, target) => `${node} inséré entre ${source} et ${target}`,
  arranging: 'Disposition du graphe en cours…',
  arranged: 'Le graphe est disposé',
  arrangeFailed: (error) => `Impossible de disposer le graphe\u00a0: ${reason(error)}`,
  retry: 'Réessayer',
};

const pert: LanguagePack['pert'] = {
  duration: (work, day = 480, units = shared.units) => formatWorkDuration(work, day, units),
  values: (t) => {
    const kind = t.kind === 'summary' ? 'tâche récapitulative, ' : t.kind === 'milestone' ? 'jalon, ' : '';
    if (t.start === undefined && t.end === undefined) return `${kind}non planifiée`;
    if (t.end === undefined) return `${kind}début ${t.start}, sans fin`;
    if (t.start === undefined) return `${kind}fin ${t.end}, sans début`;
    const when = t.kind === 'milestone' ? t.start : `début ${t.start}, fin ${t.end}, durée ${t.duration}`;
    return `${kind}${when}, ${t.scheduled ? `marge totale ${t.totalSlack}, marge libre ${t.freeSlack}${t.critical ? ', critique' : ''}` : 'non planifiée'}`;
  },
  type: 'Type',
  lag: 'Décalage',
  notLag: 'Saisissez une durée de travail comme 1j 4h, ou -2h pour une avance',
  units: shared.units,
  elapsed: gantt.elapsed,
};

const value = (count: number): string => n(count, 'valeur');
const values = (count: number, first: string, last: string, low: string, high: string): string => `${value(count)}, première ${first}, dernière ${last}, minimum ${low}, maximum ${high}`;
const all = (counts: readonly { readonly series: string; readonly count: number }[]): string => counts.map(({ series, count }) => `${series} ${count}`).join(', ');
const brushed = (point: string, from: string, to: string): string => `${point}. Sélection\u00a0: ${range(from, to)}`;

const chart: LanguagePack['chart'] = {
  chart: 'Graphique',
  summary: (name, count, from, to) => `${name}, ${value(count)}, ${dates(from, to)}`,
  empty: (name) => `${name}, aucune valeur`,
  changes: (name, from, to, counts) => `${name}, ${dates(from, to)}, à la fin\u00a0: ${all(counts)}`,
  totals: (name, from, to, counts) => `${name}, ${dates(from, to)}, au total\u00a0: ${all(counts)}`,
  durations: (name, count, bin, to) => `${name}, ${value(count)} par tranches de ${bin} jusqu’à ${to}`,
  series: (key) => key,
  today: (at) => `Aujourd’hui\u00a0: ${at}`,
  area: (label, from, to) => `${label}\u00a0: ${dates(from, to)}`,
  marked: (summary, parts) => [summary, ...parts].join('. '),
  ranges: 'Plage de l’axe',
  cell: (date, cell) => `${date}\u00a0: ${cell ?? 'aucune valeur'}`,
  noValue: 'Aucune valeur',
  level: range,
  zoom: 'Plage affichée',
  shown: dates,
  table: 'Tableau de données',
  time: 'Date',
  duration: 'Durée',
  value: 'Valeur',
  span: range,
  point: (at, points) => [at, points.map((p) => `${p.series} ${p.value}`).join(', ')].filter(Boolean).join('\u00a0: '),
  brushed,
  trend: values,
};

const plot: LanguagePack['plot'] = {
  plot: 'Graphique',
  summary: (name, parts) => [name, ...parts].join('. '),
  empty: (name) => `${name}, aucune valeur`,
  emptyText: 'Aucune donnée',
  loading: (name) => `${name}, chargement`,
  loadingText: 'Chargement…',
  table: 'Tableau de données',
  category: 'Catégorie',
  series: (at) => `Série ${at}`,
  part: (series, head) => `${series}\u00a0: ${head}`,
  point: (series, label, points) => `${label}, ${series}\u00a0: ${points.join(', ')}`,
  noValue: 'Aucune valeur',
  zoom: (axis) => (axis === undefined ? 'Plage affichée' : `Plage affichée\u00a0: ${axis}`),
  shown: range,
  brushed,
};

/** A series' part of the image's name: what it has, or that it has nothing. */
const described = (series: string, count: number, text: string, none = 'aucune valeur'): string => `${series}\u00a0: ${count === 0 ? none : text}`;
const describeLine = (series: string, count: number, first: string, last: string, low: string, high: string): string => described(series, count, values(count, first, last, low, high));
/** The texts of a color map's legend. */
const steps = { step: range, below: (high: string) => `Moins de ${high}`, above: (low: string) => `${low} et plus` };

const plotParts: LanguagePack['plotParts'] = {
  bar: { ...steps, describe: describeLine, start: 'Début', end: 'Fin', range },
  boxPlot: {
    describe: (series, count, lowest, highest) => described(series, count, count === 1 ? `1 boîte, médiane ${lowest}` : `${count} boîtes, médianes de ${range(lowest, highest)}`),
    low: 'Bas',
    q1: 'Premier quartile',
    median: 'Médiane',
    q3: 'Troisième quartile',
    high: 'Haut',
    outliers: 'Valeurs aberrantes',
    outliersOf: (series) => `${series}\u00a0: valeurs aberrantes`,
    say: ({ low, q1, median, q3, high, outliers }) =>
      `médiane ${median}, boîte de ${range(q1, q3)}, moustaches de ${range(low, high)}${outliers.length === 0 ? '' : outliers.length > 5 ? `, ${outliers.length} valeurs aberrantes` : `, ${outliers.length === 1 ? 'valeur aberrante' : 'valeurs aberrantes'} ${outliers.join(', ')}`}`,
  },
  bullet: {
    describe: (series, count, reached) => described(series, count, `${value(count)}, objectif atteint pour ${reached}`),
    value: 'Valeur',
    target: 'Objectif',
    say: (text, target) => (target === null ? text : `${text}, objectif ${target}`),
  },
  candlestick: {
    start: 'Début',
    max: 'Max',
    min: 'Min',
    end: 'Fin',
    value: (head, text) => `${head} ${text}`,
    rise: (series) => `${series}, hausse`,
    fall: (series) => `${series}, baisse`,
    describe: (series, count, first, last, low, high) => described(series, count, `${n(count, 'chandelier')}, premier début ${first}, dernière fin ${last}, minimum ${low}, maximum ${high}`),
  },
  drill: {
    path: 'Niveaux',
    name: (plot, labels) => [plot, ...labels].join(', '),
    opened: (label, level) => `${label}, niveau ${level}`,
    opens: (point) => `${point}. Entrée ouvre le niveau suivant`,
    failed: (label, error) => `Impossible de charger ${label}\u00a0: ${reason(error)}`,
    retry: 'Réessayer',
  },
  errorBars: {
    value: 'Valeur',
    low: 'Bas',
    high: 'Haut',
    say: (point, low, high) => `${point}${low !== null && high !== null ? `, de ${range(low, high)}` : low !== null ? `, bas ${low}` : high !== null ? `, haut ${high}` : ''}`,
  },
  funnel: { describe: (series, count, first, last) => described(series, count, `${n(count, 'étape')}, première ${first}, dernière ${last}`), share: 'Part de la première étape' },
  gauge: {
    measure: 'Mesure',
    value: 'Valeur',
    min: 'Minimum',
    max: 'Maximum',
    valueText: (text, side, min, max) => (side < 0 ? `${text}, sous le minimum ${min}` : side > 0 ? `${text}, au-dessus du maximum ${max}` : text),
    describe: (series, text, min, max) => `${series}\u00a0: ${text}, échelle de ${range(min, max)}`,
  },
  heatmap: {
    ...steps,
    describe: (series, cells, count, low, high) => `${series}\u00a0: ${n(cells, 'cellule')}, ${count === 0 ? 'aucune valeur' : `${count} avec une valeur, minimum ${low}, maximum ${high}`}`,
    cell: (x, y) => `${y}, ${x}`,
  },
  histogram: {
    describe: (series, all, bins, from, to, most) => described(series, all, `${n(all, 'valeur')} en ${n(bins, 'tranche')} de ${range(from, to)}, le plus grand nombre de ${range(most.from, most.to)}\u00a0: ${most.count}`),
    range: (from, to) => `de ${from} à moins de ${to}`,
    bin: 'Tranche',
  },
  line: { describe: describeLine },
  pie: { describe: (series, count, total, largest, share) => described(series, count, `${n(count, 'secteur')}, total ${total}, le plus grand ${largest} avec ${share}`), share: 'Part' },
  radar: { describe: (series, count, metric, text, max) => described(series, count, `${n(count, 'indicateur')}, le plus élevé ${metric} avec ${text} sur ${max}`) },
  radial: { describe: describeLine },
  rangeArea: { describe: (series, count, low, high) => described(series, count, `${n(count, 'plage')}, minimum ${low}, maximum ${high}`), low: 'Bas', high: 'Haut', range },
  sankey: {
    describe: (series, nodes, links, total) => `${series}\u00a0: ${node(nodes)}, ${n(links, 'lien')}, flux total ${total}`,
    link: (source, target) => `${source} vers ${target}`,
    flows: (incoming, outgoing) => `entrant ${incoming}, sortant ${outgoing}`,
    label: (name, text) => `${name} ${text}`,
    nodeTable: (series) => `${series}\u00a0: nœuds`,
    linkTable: (series) => `${series}\u00a0: liens`,
    node: 'Nœud',
    incoming: 'Entrant',
    outgoing: 'Sortant',
    source: 'Source',
    target: 'Cible',
  },
  scatter: {
    ...steps,
    describe: (series, count, xLow, xHigh, yLow, yHigh) => described(series, count, `${n(count, 'point')}, x de ${range(xLow, xHigh)}, y de ${range(yLow, yHigh)}`, 'aucun point'),
    x: 'X',
    y: 'Y',
    z: 'Taille',
    color: 'Valeur de couleur',
    point: (series, parts) => `${series}\u00a0: ${parts.map(([head, text]) => `${head} ${text}`).join(', ')}`,
  },
  overview: { zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière' },
  toolbar: { toolbar: (name) => `Outils\u00a0: ${name}` },
  treemap: { ...steps, describe: (series, leaves, total, largest) => `${series}\u00a0: ${n(leaves, 'élément')} de dernier niveau, total ${total}, le plus grand ${largest}`, trail: (names) => names.join(' / '), path: 'Chemin' },
  waterfall: {
    describe: (series, count, start, end) => described(series, count, `${n(count, 'étape')}, de ${range(start, end)}`),
    change: 'Variation',
    sum: 'Cumul',
    say: (change, sum) => (change === null ? `total ${sum}` : `${change}, cumul ${sum}`),
    rise: 'Hausse',
    fall: 'Baisse',
    total: 'Total',
  },
};

// The basic UI.
const close = 'Fermer';
const clear = 'Effacer';
const loading = 'Chargement';
const previous = 'Précédent';
const next = 'Suivant';
const resize = 'Redimensionner';
const remove = (name: string): string => `Retirer ${name}`;
const removed = (name: string): string => `Retrait\u00a0: ${name}`;
const results = (count: number): string => n(count, 'résultat');
const empty = 'Aucun résultat';
/** A bare form field has no zone to name. */
const unzoned = { floating: '' };
/** A file's detail line with the French units of size. */
const detail: typeof fileDetail = (file) =>
  fileDetail(file).replace(/(\d+)(?:\.(\d))? ([KMG]?)B$/, (_, whole: string, tenth: string | undefined, unit: string) => `${whole}${tenth ? `,${tenth}` : ''}\u00a0${unit === 'K' ? 'k' : unit}o`);

const attachment: LanguagePack['attachment'] = { uploading: (at) => (at === undefined ? 'Envoi en cours' : `Envoi en cours, ${at}\u00a0%`), processing: 'Traitement en cours', error: 'Échec', remove };
const avatar: LanguagePack['avatar'] = { online: 'En ligne', away: 'Absent', busy: 'Occupé', offline: 'Hors ligne' };
const copyButton: LanguagePack['copyButton'] = { copy: 'Copier', copied: 'Copié', failed: 'Échec de la copie' };
const treeView: LanguagePack['treeView'] = { expanded: 'Développé', collapsed: 'Réduit', loading: (label) => `Chargement\u00a0: ${label}`, loadFailed: (label) => `Échec du chargement\u00a0: ${label}. Réessayez.`, failed: 'Échec du chargement' };
const datePicker: LanguagePack['datePicker'] = { ...shared, date: 'Date', weekOf: (week, year) => `Semaine ${week}, ${year}`, unavailable: 'Cette date n’est pas disponible' };
const monthPicker: LanguagePack['monthPicker'] = {
  month: 'Mois',
  placeholder: 'Choisir un mois',
  clear: shared.clear,
  pickMonth: (label) => `Choisir\u00a0: ${label}`,
  previousYear: 'Année précédente',
  nextYear: 'Année suivante',
  year: 'Année',
  quarter: grid.pivotQuarter,
  unavailable: 'Ce mois n’est pas disponible',
};

/** Every text of the kit in French. */
export const fr: LanguagePack = {
  locale: 'fr',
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

  labels: { loading, breadcrumb: 'Fil d’Ariane', typing: 'Saisie en cours', contents: 'Sur cette page' },
  alertDialog: { cancel: 'Annuler', confirm: 'Continuer' },
  attachment,
  avatar,
  avatarGroup: { ...avatar, more: (count) => n(count, 'autre') },
  carousel: {
    carousel: 'carrousel',
    slide: 'diapositive',
    position: (slide, count) => `${slide} sur ${count}`,
    previous: 'Diapositive précédente',
    next: 'Diapositive suivante',
    play: 'Lancer le diaporama',
    pause: 'Arrêter le diaporama',
    pages: 'Choisir une page',
    page: (page) => `Page ${page}`,
  },
  checkboxGroup: { selectAll: 'Tout sélectionner' },
  close: { close },
  codeBlock: { ...copyButton, code: 'Code' },
  colorMode: { label: 'Mode d’affichage', system: 'Système', light: 'Clair', dark: 'Sombre' },
  colorPicker: { color: 'Couleur', placeholder: 'Choisir une couleur', area: 'Saturation et luminosité', hue: 'Teinte', alpha: 'Opacité', text: 'Valeur de la couleur', swatches: 'Nuancier', eyeDropper: 'Prélever une couleur à l’écran', clear },
  combobox: {
    clear,
    open: 'Afficher les options',
    remove,
    removed,
    loading,
    empty,
    error: 'Échec du chargement des options',
    results,
    create: (text) => `Créer «\u00a0${text}\u00a0»`,
    createError: (text) => `Impossible de créer «\u00a0${text}\u00a0». Réessayez`,
    creating: 'Création en cours',
  },
  command: { placeholder: 'Saisir une commande ou rechercher', empty, loading, error: 'Échec du chargement des résultats', back: 'Retour' },
  copyButton,
  datePicker,
  dateTimePicker: { ...shared, ...datePicker, ...unzoned, dateTime: 'Date et heure', unavailable: 'Cette date et cette heure ne sont pas disponibles' },
  drawer: { close, resize },
  field: {
    valueMissing: 'Ce champ est obligatoire.',
    typeMismatch: (el) => (el.type === 'email' ? 'Saisissez une adresse e-mail valide.' : el.type === 'url' ? 'Saisissez une adresse web complète, comme https://example.com.' : 'Saisissez une valeur valide.'),
    patternMismatch: 'Respectez le format demandé.',
    tooLong: (el) => `Saisissez au plus ${n((el as HTMLInputElement).maxLength, 'caractère')}.`,
    tooShort: (el) => `Saisissez au moins ${n((el as HTMLInputElement).minLength, 'caractère')}.`,
    rangeUnderflow: (el) => `Valeur minimale\u00a0: ${(el as HTMLInputElement).min}.`,
    rangeOverflow: (el) => `Valeur maximale\u00a0: ${(el as HTMLInputElement).max}.`,
    stepMismatch: 'Cette valeur ne correspond pas aux paliers autorisés.',
    badInput: 'Saisissez une valeur valide.',
    count: (length, max) => (max === undefined ? String(length) : `${length} / ${max}`),
  },
  fileUpload: {
    drop: 'Déposez des fichiers ici ou',
    browse: 'Choisir des fichiers',
    files: 'Fichiers',
    remove,
    progress: (name) => `Envoi en cours\u00a0: ${name}`,
    processing: 'Traitement en cours',
    done: 'Envoyé',
    error: 'Échec',
    size: (bytes) => detail({ name: '', size: bytes }),
    wrongType: (accept) => `Ce type de fichier n’est pas accepté. Types acceptés\u00a0: ${accept}.`,
    tooLarge: (max) => `Taille supérieure à ${max}.`,
    tooSmall: (min) => `Taille inférieure à ${min}.`,
    tooMany: (max) => `${n(max, 'fichier')} au maximum.`,
    duplicate: 'Ce fichier est déjà présent.',
    added: (count) => `${n(count, 'fichier ajouté', 'fichiers ajoutés')}.`,
    removed: (name) => `${removed(name)}.`,
  },
  floatingPanel: {
    close,
    move: 'Déplacer',
    resize,
    hint: 'Utilisez les touches fléchées, avec Maj pour avancer plus vite.',
    placed: ({ x, y, width, height }) => `${width} sur ${height} pixels, à ${x} du bord et ${y} du haut`,
  },
  inputClear: { clear },
  mention: { list: 'Suggestions', none: 'Aucun résultat', loading, count: (count) => n(count, 'suggestion') },
  messageScroller: { label: 'Messages', toEnd: 'Aller au dernier message', unread: (count) => n(count, 'nouveau', 'nouveaux') },
  monthPicker,
  quarterPicker: { ...monthPicker, month: 'Trimestre', placeholder: 'Choisir un trimestre', unavailable: 'Ce trimestre n’est pas disponible' },
  navigationMenu: { more: (label) => `Sous-menu ${label}` },
  numberInput: { increase: 'Augmenter', decrease: 'Diminuer' },
  pagination: {
    label: 'Pagination',
    page: (page) => `Page ${page}`,
    first: 'Première page',
    previous: 'Page précédente',
    previousText: previous,
    next: 'Page suivante',
    nextText: next,
    last: 'Dernière page',
    status: (page, count) => `Page ${page} sur ${count}`,
  },
  passwordInput: { show: 'Afficher le mot de passe' },
  promptInput: {
    ...attachment,
    send: 'Envoyer',
    stop: 'Arrêter',
    attach: 'Joindre des fichiers',
    files: 'Pièces jointes',
    detail,
    changed: ({ added, removed: gone, rejected }) => {
      const names = (files: readonly File[]): string => files.map((file) => file.name).join(', ');
      return [added.length && `Ajout\u00a0: ${names(added)}.`, gone.length && `Retrait\u00a0: ${names(gone)}.`, rejected.length && `Non accepté\u00a0: ${names(rejected.map((one) => one.file))}.`].filter(Boolean).join(' ');
    },
  },
  questionnaire: { back: previous, next, skip: 'Passer', submit: 'Envoyer', progress: (current, total) => `Question ${current} sur ${total}`, required: 'Répondez à cette question.', other: 'Autre' },
  rating: { score: (score, max, readOnly) => (readOnly ? `${score} sur ${n(max, 'étoile')}` : n(score, 'étoile')) },
  search: { search: 'Rechercher', clear: 'Effacer la recherche', loading: 'Recherche en cours' },
  select: { placeholder: 'Sélectionner', clear, more: (count) => n(count, 'autre') },
  sidebar: { toggle: 'Afficher ou masquer la barre latérale', resize: 'Redimensionner la barre latérale', expand: (label) => `Pages de la section ${label}`, loading, close },
  skipLink: { skip: 'Aller au contenu' },
  slider: { start: 'Minimum', end: 'Maximum' },
  sortableList: {
    move: (label) => `Déplacer ${label}`,
    hint: 'Appuyez sur Espace pour prendre l’élément, sur les touches fléchées pour le déplacer, sur Espace pour le déposer et sur Échap pour annuler.',
    lifted: (label, position, count) => `Déplacement en cours\u00a0: ${label}, position ${position} sur ${count}`,
    moved: (label, position, count) => `${label}, position ${position} sur ${count}`,
    dropped: (label, position, count) => `Dépôt effectué\u00a0: ${label}, position ${position} sur ${count}`,
    canceled: (label) => `Retour à la position d’origine\u00a0: ${label}`,
  },
  splitButton: { more: 'Autres actions' },
  stepper: { completed: 'Terminé', invalid: 'Erreur', optional: 'Facultatif', loading, previous, next },
  tag: { remove },
  tagsInput: { tags: 'Étiquettes', remove, clear: 'Tout effacer', added: (tag) => `Ajout\u00a0: ${tag}`, removed, duplicate: (tag) => `Déjà présent\u00a0: ${tag}`, full: (max) => `${max} au maximum`, refused: (tag) => `Non autorisé\u00a0: ${tag}` },
  tileLayout: {
    move: (label) => `Déplacer ${label}`,
    hint: 'Appuyez sur Entrée pour prendre la carte, sur les touches fléchées pour la déplacer, sur Maj et les touches fléchées pour la redimensionner, sur Entrée pour la déposer et sur Échap pour annuler.',
    arrange: (label) => `Disposer ${label}`,
    moveLeft: 'Déplacer vers la gauche',
    moveRight: 'Déplacer vers la droite',
    moveUp: 'Déplacer vers le haut',
    moveDown: 'Déplacer vers le bas',
    wider: 'Élargir',
    narrower: 'Rétrécir',
    taller: 'Augmenter la hauteur',
    shorter: 'Réduire la hauteur',
    lifted: (label, { row, column, columns }) => `Déplacement en cours\u00a0: ${label}, ligne ${row}, colonne ${column} sur ${columns}`,
    moved: (label, { row, column, columns }) => `${label}, ligne ${row}, colonne ${column} sur ${columns}`,
    resized: (label, { width, height }) => `${label}, colonnes\u00a0: ${width}, lignes\u00a0: ${height}`,
    dropped: (label, { row, column, columns }) => `Dépôt effectué\u00a0: ${label}, ligne ${row}, colonne ${column} sur ${columns}`,
    canceled: (label) => `Retour à la position d’origine\u00a0: ${label}`,
    blocked: (label) => `Limite atteinte\u00a0: ${label}`,
  },
  timePicker: { ...shared, ...unzoned, pickTime: (label) => `Choisir\u00a0: ${label}`, time: 'Heure', unavailable: 'Cette heure n’est pas disponible' },
  toast: { region: 'Notifications', close, pending: 'Toujours en cours' },
  tour: { previous, next, done: 'Terminer', close, progress: (at, count) => `${at} sur ${count}` },
  trace: { pending: 'Non démarré', running: 'En cours', done: 'Terminé', error: 'Échec' },
  treeSelect: { ...treeView, placeholder: 'Sélectionner', options: 'Options', clear, search: 'Rechercher', results, empty },
  treeView,
};
