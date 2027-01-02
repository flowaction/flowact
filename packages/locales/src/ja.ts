import { formatMinute, formatWorkDuration, type BarInfo, type LinkInfo } from '@flowact/gantt';
import { fileDetail } from '@flowact/ui';
import type { CalculatedMessages, FormulaError } from '@flowact/grid';
import type { LanguagePack } from './en.ts';
import { relativeText } from './internal.ts';

type Minute = BarInfo['start'];

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const range = (from: string, to: string): string => `${from}～${to}`;
const refused = (cells: readonly { readonly message: string }[]): string => (cells.length ? `。${cells.length}個は拒否されました：${cells[0]?.message}` : '');
const history = (kind: 'undo' | 'redo'): string => (kind === 'undo' ? '元に戻しました' : 'やり直しました');
const percent = (p: number): string => `${Math.round(p * 100)}%`;
const time = (hours: number, minutes: number): string => `${hours}時間${minutes ? `${minutes}分` : ''}`;
/** A year as `Intl` writes it may carry its 年 already. */
const quarterOf = (quarter: number | string, year: string): string => `${year}${/\d$/.test(year) ? '年' : ''}第${quarter}四半期`;
const at = (position: number, count: number): string => `${count}件中${position}番目`;

const UNITS = { day: '日', week: '週', month: '月', quarter: '四半期', year: '年' } as const;
const SHARES = { 'percent-of-total': '総計に対する比率', 'percent-of-row': '行集計に対する比率', 'percent-of-column': '列集計に対する比率', 'running-total-down': '下方向の累計', 'running-total-across': '横方向の累計' } as const;
const AGGREGATES = { sum: '合計', avg: '平均', min: '最小', max: '最大', count: '個数', countUnique: '重複しない個数' } as const;

const SPANS = { day: '日', week: '週間', month: 'か月', quarter: '四半期', year: '年' } as const;
const relativeDates = relativeText({
  near: {
    day: ['昨日', '今日', '明日'],
    week: ['先週', '今週', '来週'],
    month: ['先月', '今月', '来月'],
    quarter: ['前四半期', '今四半期', '来四半期'],
    year: ['昨年', '今年', '来年'],
  },
  last: (count, unit) => `過去${count}${unit === 'day' ? '日間' : SPANS[unit]}`,
  next: (count, unit) => `今後${count}${unit === 'day' ? '日間' : SPANS[unit]}`,
  ago: (count, unit) => `${count}${SPANS[unit]}前`,
  ahead: (count, unit) => `${count}${SPANS[unit]}後`,
  span: (from, to) => `${from}から${to}まで`,
});

const FORMULA_ERRORS: Readonly<Record<FormulaError['kind'], (text: string) => string>> = {
  empty: () => '数式を入力してください。例: [価格] * 2',
  syntax: (text) => text ? `「${text}」はここに置けません` : '数式が途中で終わっています',
  column: (text) => `列${text}はありません`,
  function: (text) => `関数「${text}」はありません`,
  arguments: (text) => `${text}の値の数が正しくありません`,
  cycle: (text) => `${text}はこの列から計算されています`,
  total: (text) => `「${text}」はピボットでのみ使えます`,
  single: (text) => `${text}は集計が必要です。例: sum(${text})`,
  size: () => '数式が長すぎます',
};
const calculated: CalculatedMessages = {
  addCalculated: '計算列を追加',
  editCalculated: '数式を編集',
  removeCalculated: '計算列を削除',
  addCalculatedValue: '計算値を追加',
  calculatedValues: '計算値',
  calculatedColumn: (formula) => `計算式: ${formula}`,
  formulaName: '名前',
  formula: '数式',
  formulaTotal: '合計行の値',
  noTotal: 'なし',
  fromTotals: '合計から数式で計算',
  suggestions: '列と関数',
  saveFormula: '保存',
  cancelFormula: 'キャンセル',
  deleteFormula: '削除',
  firstRow: (value) => `最初の行: ${value}`,
  formulaComplete: '数式は完成しています',
  formulaError: ({ kind, from, text }) => `${FORMULA_ERRORS[kind](text)}（${from + 1}文字目）`,
  formulaFault: (fault, column) => (fault === 'column' ? `列「${column}」がありません` : fault === 'cycle' ? '自分自身から計算されています' : '値の種類が違います'),
  calculatedSaved: (name) => `${name}を保存しました。`,
  calculatedRemoved: (name) => `${name}を削除しました。`,
};

const grid: LanguagePack['grid'] = {
  ...calculated,
  bandMenu: (name) => `${name}の列グループメニュー`,
  bandToggled: (name, collapsed, columns) => `${name}を${collapsed ? '折りたたみました' : '展開しました'}。${columns}列を表示中`,
  bandMoved: (name, place, target) => `${name}を${target}の${place === 'before' ? '前' : '後'}に移動しました`,
  bandNotMoved: (name, why, parent) => (why === 'parent' ? `${name}は${parent}の外に移動できません` : why === 'pinned' ? `${name}は固定された側の外に移動できません` : `${name}のその側には列がありません`),
  selectColumn: '選択',
  selectAll: 'すべての行を選択',
  selectRow: '行を選択',
  toggleRow: (collapsed) => (collapsed ? '展開' : '折りたたむ'),
  total: '合計',
  sheet: 'シート1',
  aggregate: (fn) => AGGREGATES[fn],
  groupRow: (label) => label,
  groupTotal: (group) => `${group} 合計`,
  staleAggregates: '未保存の編集は反映されていません',
  loading: '読み込み中…',
  loadError: (message) => `行を読み込めませんでした：${message}`,
  retry: '再試行',
  checking: '確認中…',
  notNumber: (text) => `「${text}」は数値ではありません`,
  notDate: (text) => `「${text}」はYYYY-MM-DD形式の日付ではありません`,
  notDateTime: (text) => `「${text}」は日付または日時ではありません`,
  notDuration: (text) => `「${text}」は期間ではありません`,
  notOption: (text) => `「${text}」は選択肢にありません`,
  writeFailed: reason,
  incomplete: '値を最後まで入力してください',
  editDiscarded: (header) => `「${header}」の編集を破棄しました：セルが表示されなくなりました`,
  editRefused: (header) => `「${header}」の編集を破棄しました：セルを変更できなくなりました`,
  cellChanged: (header, value) => `「${header}」が変更されました：${value || '空白'}`,
  changedElsewhere: (header, value) => `「${header}」が別の場所で変更されました：${value || '空白'}。確定すると、編集中の値で上書きされます`,
  changedWhileChecking: (header, value) => `確認中に「${header}」が別の場所で変更されました：${value || '空白'}。その値をそのまま残しました`,
  rowEditing: (name, cells) => `「${name}」を編集中、セル${cells}個。Tabキーで移動、Enterキーで保存、Escapeキーでキャンセル。`,
  rowInvalid: (cells) => `行を保存できませんでした。${cells.map((c) => `${c.header}：${c.message}`).join('。')}`,
  rowSaved: (cells) => (cells ? `セル${cells}個を保存しました` : '変更はありません'),
  rowCancelled: '行の編集をキャンセルしました',
  saveRow: '行を保存',
  cancelRow: '行の編集をキャンセル',
  noneSelected: 'セルが選択されていません',
  rangeSelected: (rows, cols) => `${rows}行×${cols}列を選択中`,
  rangesSelected: (ranges, cells) => `${ranges}個の範囲、セル${cells}個を選択中`,
  rowsSelected: (rows) => `${rows}行を選択中`,
  selectionSummary: ({ cells, numbers, sum, average, min, max }, show) =>
    numbers ? `個数 ${numbers}${numbers < cells ? `（セル${cells}個中）` : ''} · 合計 ${show(sum)} · 平均 ${show(average!)} · 最小 ${show(min!)} · 最大 ${show(max!)}` : `セル${cells}個、数値なし`,
  allSelected: (except) => (except ? `${except}行を除くすべての行を選択中` : 'すべての行を選択中'),
  filled: (cells, rejected = []) => `セル${cells}個にフィルしました${refused(rejected)}`,
  cleared: (cells, rejected = []) => `セル${cells}個をクリアしました${refused(rejected)}`,
  fillMode: (rows, cols, rtl) =>
    `フィルモード、元の範囲は${rows}行×${cols}列。Shift+下矢印または${rtl ? '左' : '右'}矢印キーで範囲を拡大、Shift+上矢印または${rtl ? '右' : '左'}矢印キーで縮小、Enterキーで確定、Escapeキーでキャンセル。`,
  fillTarget: (count, down, rtl) => (count ? `${down ? '下' : rtl ? '左' : '右'}へ${count}${down ? '行' : '列'}フィル` : 'フィルするセルがありません'),
  fillCancelled: 'フィルをキャンセルしました',
  pasteNeedsRange: '貼り付けるには、長方形の範囲を1つ選択してください',
  pasted: (written, rejected, cutRows, cutCols) => {
    const cut = [...(cutRows ? [`${cutRows}行`] : []), ...(cutCols ? [`${cutCols}列`] : [])];
    return `セル${written}個を貼り付けました${refused(rejected)}${cut.length ? `。${cut.join('と')}は収まらないため除外しました` : ''}`;
  },
  copyNeedsShape: 'これらの範囲は同時にコピーできません：行または列をそろえて選択してください',
  copied: (rows, cols) => `${rows}行×${cols}列をコピーしました`,
  cut: (cells, rejected = []) => `セル${cells}個を切り取りました${refused(rejected)}`,
  history,
  cannotSort: (header) => `サーバーは「${header}」での並べ替えに対応していません`,
  maxSort: (max) => `サーバーで並べ替えに使用できるのは最大${max}列です`,
  noServerFilter: 'サーバーフィルターなし',
  cannotFilter: (header) => `サーバーは「${header}」でのフィルターに対応していません`,
  whereRefused: 'このフィルターは適用できないため解除しました。行は絞り込まれていません',
  rowsFound: (rows) => `${rows}行見つかりました`,
  found: (found, header, text) => (found ? `${at(found.at, found.count)}、${header}、${text || '空白'}` : '一致するものはありません'),
  cannotSearch: 'このグリッドでは検索できません',
  numberColumn: '行',
  moveColumn: '移動',
  moveRow: (name) => `「${name}」を移動`,
  moveUp: '上へ移動',
  moveDown: '下へ移動',
  moveOut: '1つ上のレベルへ移動',
  moveIn: '上の行の下位へ移動',
  rowsMoved: (rows, place, target) => `${rows}行を「${target}」の${place === 'before' ? '前' : place === 'after' ? '後' : '中'}へ移動しました`,
  moveSorted: 'グリッドの並べ替え中は行を移動できません。先に並べ替えを解除してください。',
  moveGrouped: 'グリッドのグループ化中は行を移動できません。先にグループ化を解除してください。',
  moveRefused: '行をその位置へ移動できません',
  detailColumn: '詳細',
  editValue: (header) => `「${header}」を編集`,
  toggleDetail: (open, name) => `「${name}」の詳細を${open ? '表示' : '非表示'}`,
  detailOf: (name) => `「${name}」の詳細`,
  openNote: 'メモを開く',
  noteOn: (header) => `「${header}」のメモ`,
  editNote: '編集',
  deleteNote: '削除',
  saveNote: '保存',
  cancelNote: 'キャンセル',
  sortPriority: (header, priority) => `${header}、並べ替えの優先順位${priority}`,
  columnMenu: (header) => `「${header}」の列メニュー`,
  groupByColumn: 'この列でグループ化',
  groupByUnit: (unit) => `${UNITS[unit]}単位でグループ化`,
  ungroup: 'グループ化を解除',
  rowsGrouped: (headers) => (headers.length ? `グループ化しました：${headers.join('、')}` : 'グループ化されていません'),
  sortAscending: '昇順で並べ替え',
  sortDescending: '降順で並べ替え',
  unsort: '並べ替えを解除',
  pinLeft: '左に固定',
  pinRight: '右に固定',
  unpin: '固定を解除',
  moveLeft: '左へ移動',
  moveRight: '右へ移動',
  autosize: '列幅の自動調整',
  resizeWithKeyboard: 'キーボードで幅を変更',
  hideColumn: '列を非表示',
  manageColumns: '列の管理',
  columns: '列',
  filterValues: (header) => `「${header}」のフィルター値`,
  findValues: (header) => `「${header}」の値を検索`,
  findPlaceholder: '検索',
  selectValues: (found) => (found ? '検索結果をすべて選択' : 'すべて選択'),
  valuesFound: (count) => (count ? `${count}件の値が見つかりました` : '値が見つかりません'),
  empty: '（空白）',
  filterOperator: (header) => `「${header}」のフィルター条件`,
  operator: (op) => ({ contains: '次を含む', notContains: '次を含まない', equals: '次と等しい', notEquals: '次と等しくない', startsWith: '次で始まる', endsWith: '次で終わる' })[op],
  compareNumber: (op) => ({ equals: '次と等しい', notEquals: '次と等しくない', greaterThan: '次より大きい', lessThan: '次より小さい' })[op],
  numberRange: '範囲',
  isBlank: '空白',
  isNotBlank: '空白以外',
  relativeDates,
  filterCondition: '条件でフィルター',
  filter: (header) => `「${header}」のフィルター`,
  filterPlaceholder: 'フィルター',
  minimum: (header) => `「${header}」の最小値`,
  maximum: (header) => `「${header}」の最大値`,
  from: (header) => `${header}（開始）`,
  to: (header) => `${header}（終了）`,
  dateRange: '期間',
  noDate: '日付なし',
  hasDate: '日付あり',
  clearFilter: (header) => `「${header}」のフィルターをクリア`,
  setFilter: (count) => (count === null ? 'すべて' : `${count}件選択中`),
  setFilterName: (header, summary) => `「${header}」のフィルター：${summary}`,
  pivotWeek: (day) => `${day}の週`,
  pivotQuarter: quarterOf,
  pivotRange: range,
  pivotOutside: '（範囲外）',
  pivotUnreadable: '（読み取り不可）',
  pivotRowHeader: (headers) => headers.join(' / '),
  pivotCountUnique: '重複しない個数',
  pivotShare: (show) => SHARES[show],
  pivotTooLarge: (maxCells) => `ピボットのセルが${maxCells}個を超えています。フィルターで絞り込むか、より大きい日付の単位を選択してください。`,
  pivotPartialData: 'ピボットにはすべてのレコードが必要ですが、一部しか読み込まれていません。サーバーはこのピボットを計算しません。',
  pivotFailed: (error) => `ピボットを読み込めませんでした：${reason(error)}`,
  pivotStale: 'サーバーでの計算後に行われた変更は、ピボットに含まれていません。',
  pivotOthers: 'その他',
  pivotKept: (header, count, pick, by) => `${header}（${by}の${pick === 'largest' ? '大きい' : '小さい'}順に${count}件）`,
  pivotTotal: (counted) => `合計（${counted === 'all' ? 'その他を含む' : counted === 'none' ? 'その他を除く' : 'その他の一部を除く'}）`,
  formatRange: (from, to) => (from === null ? `${to}まで` : to === null ? `${from}から` : `${from}から${to}まで`),
  formatRank: (count, pick) => (count === 1 ? (pick === 'largest' ? '最大' : '最小') : `${pick === 'largest' ? '大きい' : '小さい'}順に${count}件以内`),
  formatAverage: (side) => (side === 'over' ? '平均より大きい' : '平均より小さい'),
  formatScale: '値に応じた濃淡',
  formatBar: '値に応じた長さ',
  formatTone: (tone) => ({ danger: '重大', warning: '警告', success: '良好', info: '注目', neutral: '標準' })[tone],
  formatCell: (tone, rule) => (tone === null ? rule : `${tone}：${rule}`),
  formatPlace: (percent) => `最小から最大までの${percent}%の位置`,
  formatShare: (percent) => `最大の${percent}%`,
  formatRules: '書式ルール',
  formatRulesOf: (header) => `「${header}」の書式ルール`,
  formatNoRules: 'ルールなし',
  formatNewRule: '新しいルール',
  formatKind: '対象のセル',
  formatKindName: (kind) => ({ match: '条件', largest: '大きい数値', smallest: '小さい数値', over: '平均より大きい', under: '平均より小さい', scale: '値に応じた濃淡', bar: '値に応じた長さ' })[kind],
  formatCount: '件数',
  formatMeaning: '意味',
  formatMeaningAt: (place) => ({ smallest: '最小の意味', middle: '中間の意味', largest: '最大の意味' })[place],
  formatNoTone: 'なし',
  formatNoMiddle: '中間なし',
  formatName: '名前（任意）',
  formatAdd: 'ルールを追加',
  formatDone: '完了',
  formatAct: (act, rule) => `${{ earlier: '先に適用', later: '後に適用', delete: 'ルールを削除' }[act]}：${rule}`,
  formatSaid: (act, rule, position, count) => (act === 'deleted' ? `ルールを削除しました：${rule}。残り${count}件。` : `ルールを${act === 'added' ? '追加' : '移動'}しました：${rule}。${count}件中${position}件目。`),
  formatRefused: (why, max) => (why === 'value' ? '探す値を入力してください。' : why === 'count' ? `1から${max}までの数値を入力してください。` : `1つの表に設定できるルールは${max}件までです。`),
  viewFilter: (column, filter) => (filter === null ? `${column}: フィルターなし` : `${column}: ${filter}`),
  viewConditions: (conditions) => (conditions === null ? '条件なし' : `条件: ${conditions}`),
  viewCondition: (column, filter, not) => (not ? `${column}: ${filter} 以外` : `${column}: ${filter}`),
  viewJoined: (kind, conditions) => (conditions.length === 1 ? conditions[0]! : `(${conditions.join(kind === 'and' ? ' かつ ' : ' または ')})`),
  viewSorted: (columns) => (columns.length ? `並べ替え: ${columns.map(({ column, dir }) => `${column} ${dir === 'asc' ? '昇順' : '降順'}`).join('、')}` : '並べ替えなし'),
  viewGrouped: (columns) => (columns.length ? `グループ化: ${columns.map(({ column, unit }) => (unit ? `${column}（${{ day: '日', week: '週', month: '月', quarter: '四半期', year: '年' }[unit]}ごと）` : column)).join('、')}` : 'グループ化なし'),
  viewColumns: (act, columns) => `${act === 'hidden' ? '非表示にした列' : '表示した列'}: ${columns.join('、')}`,
  viewRule: (act, column, rule) => `${act === 'added' ? '書式ルール' : '削除した書式ルール'}: ${column}、${rule}`,
  viewOther: (what) => ({ rules: '書式ルールの順序を変更', layout: '列の位置、固定、または幅を変更', calculated: '計算列を変更' })[what],
  viewRefused: (part, why, column) => {
    const name = { answer: '回答', sort: '並べ替え', filters: 'フィルター', where: '条件', group: 'グループ化', columns: '列の表示', formatRules: '書式ルール' }[part];
    if (why === 'column') return `「${column ?? ''}」という列はありません`;
    if (why === 'value') return `${column ?? ''}にその値はありません`;
    if (why === 'many') return `一度に使える数を超えています: ${name}`;
    if (why === 'shape' || column === null) return `理解できませんでした: ${name}`;
    return `${why === 'server' ? 'サーバーが対応していません' : 'この列では使えません'}: ${column}、${name}`;
  },
};

const REST = { group: '「その他」にまとめる', hide: '非表示、合計には含む', drop: '合計からも除く' } as const;

const pivotPanel: LanguagePack['pivotPanel'] = {
  ...calculated,
  panel: 'ピボットの設定',
  zone: (zone) => ({ fields: 'フィールド', rows: '行', columns: '列', values: '値' })[zone],
  toolbar: (zone) => `${zone}の操作`,
  moveUp: '上へ移動',
  moveDown: '下へ移動',
  settings: '設定',
  remove: '削除',
  settingsOf: (item) => `「${item}」の設定`,
  addTo: (zone) => `${zone}に追加`,
  moveTo: (zone) => `${zone}へ移動`,
  groupBy: 'グループ化の単位',
  unit: (unit) => UNITS[unit],
  summarizeBy: '集計方法',
  aggregate: (fn) => AGGREGATES[fn],
  ownAggregate: '独自の数式',
  showAs: '計算の種類',
  share: (show) => (show === 'value' ? '値' : SHARES[show]),
  shownAs: (item, share) => `「${item}」の計算の種類：${share}。`,
  dateLevel: (item, unit) => `${item}（${unit}）`,
  rangesLevel: (item) => `${item}（範囲）`,
  value: (item, fn) => `${item} ${fn}`,
  from: (item) => `${item}（開始）`,
  to: (item) => `${item}（終了）`,
  relativeDates,
  filterOperator: grid.filterOperator,
  dateRange: grid.dateRange,
  added: (item, zone, position, count) => `「${item}」を${zone}に追加しました、${at(position, count)}。`,
  moved: (item, zone, position, count) => `「${item}」を${zone}へ移動しました、${at(position, count)}。`,
  reordered: (item, up, position, count) => `「${item}」を${up ? '上' : '下'}へ移動しました、${at(position, count)}。`,
  removed: (item, zone) => `「${item}」を${zone}から削除しました。`,
  grouped: (item, unit) => `「${item}」のグループ化の単位：${unit}。`,
  summarized: (item, fn) => `「${item}」の集計方法：${fn}。`,
  topMembers: '表示する項目',
  topCount: '件数',
  topBy: '順位の基準',
  topOthers: '残りの項目',
  topPick: (pick) => ({ all: 'すべて', largest: '大きい順', smallest: '小さい順' })[pick],
  topRest: (others) => REST[others],
  topLevel: (level, count, pick) => `${level}、${pick === 'largest' ? '大きい' : '小さい'}順に${count}件`,
  topSet: (field, count, pick, by, others) => (count === null ? `${field}はすべての項目を表示しています。` : `${field}は${by}の${pick === 'largest' ? '大きい' : '小さい'}順に${count}件を表示しています。残りの項目：${REST[others]}。`),
};

const JOINS = { and: 'すべて', or: 'いずれか' } as const;

const filterPanel: LanguagePack['filterPanel'] = {
  ...grid,
  panel: 'フィルター',
  group: (join, depth) => (depth === 1 ? `${JOINS[join]}に一致` : `${JOINS[join]}に一致、レベル${depth}のグループ`),
  match: '一致条件',
  join: (join) => JOINS[join],
  condition: (position, count) => `条件、${at(position, count)}`,
  column: '列',
  compare: '比較',
  is: '該当する',
  isNot: '該当しない',
  values: (header) => `「${header}」の値`,
  addCondition: '条件を追加',
  addGroup: 'グループを追加',
  removeCondition: '条件を削除',
  removeGroup: 'グループを削除',
  added: (item, position, count) => `${item}を追加しました、${at(position, count)}。`,
  removed: (item) => `${item}を削除しました。`,
  joined: (join) => `${join}に一致。`,
  apply: '適用',
  applied: 'フィルターを適用しました。',
  noColumns: 'この方法でフィルターできる列がありません',
  notEditable: 'ここでは編集できません',
};

const columnPanel: LanguagePack['columnPanel'] = {
  ...grid,
  findColumn: '列を検索',
  columnsFound: (count) => (count === 0 ? '該当する列はありません' : `${count} 列が見つかりました`),
  placeOf: (column) => `「${column}」の位置`,
  pinnedSide: (side) => (side === 'left' ? '左に固定中' : '右に固定中'),
  showAllColumns: 'すべて表示',
  resetColumns: '最初の状態に戻す',
  columnShown: (column) => `「${column}」を表示しました。`,
  columnHidden: (column) => `「${column}」を非表示にしました。`,
  columnMoved: (column, up, position, count) => `「${column}」を${up ? '上' : '下'}へ移動しました、${at(position, count)}。`,
  columnPinned: (column, side) => (side ? `「${column}」を${side === 'left' ? '左' : '右'}に固定しました。` : `「${column}」の固定を解除しました。`),
  allColumnsShown: 'すべての列を表示しました。',
  columnsReset: '列を最初の状態に戻しました。',
  lastColumn: (column) => `「${column}」は非表示にできません。列を 1 つは表示する必要があります。`,
};

const refusals = {
  large: 'このファイルは大きすぎて取り込めません。',
  locked: 'このファイルにはパスワードがあります。パスワードなしのコピーを保存して選んでください。',
  kind: 'Excel (.xlsx) または CSV のファイルではありません。',
  damaged: 'このファイルは壊れていて読み取れません。',
  empty: 'このファイルには行がありません。',
};

const fileImport: LanguagePack['fileImport'] = {
  required: '値が必要です',
  number: (text) => `「${text}」は数値ではありません`,
  date: (text) => `「${text}」は日付ではありません`,
  option: (text, options, more) => `「${text}」は次の値のどれでもありません: ${options.join('、')}${more ? `、ほか ${more} 件` : ''}`,
  boolean: (text) => `「${text}」は「はい」でも「いいえ」でもありません`,
  reading: (text) => `「${text}」は 2 通りに読めます`,
  cell: (text) => `ファイルのこのセルはエラー ${text} です`,
  refused: (why) => refusals[why],
};

const ambiguousTime = (zone: string): string => `この時刻は${zone}で2回あり、このフィールドには早い方しか保存できません`;
const shared: LanguagePack['timeEditor'] = {
  zone: (name, offset) => `${name}（UTC${offset}）`,
  recordZone: (name, offset) => `${name}（UTC${offset}）で保存`,
  incomplete: '値を最後まで入力してください',
  emptySegment: '空白',
  floating: 'すべてのタイムゾーンで同じ時刻',
  gap: (to) => `時刻の切り替えで存在しない時刻のため、${to}として扱います`,
  start: (label) => `${label}（開始）`,
  end: (label) => `${label}（終了）`,
  endBeforeStart: '終了が開始より前です',
  ambiguousTime,
  ambiguousDelete: (zone) => `この時刻は${zone}で2回あり、繰り返しでは早い方しかスキップできません`,
  rangeDays: (days) => `${days}日間`,
  rangeTime: time,
  nonWorking: '非稼働日',
  workTotal: (hours, minutes, hoursPerDay) => `= 稼働時間 ${time(hours, minutes)}（1日${hoursPerDay}時間）`,
  elapsed: '実際の経過時間を時間と分で入力',
  elapsedTotal: (hours, minutes) => `= 経過時間 ${time(hours, minutes)}`,
  units: { w: '週', d: '日', h: '時間', m: '分' },
  invalidWork: '「1日 4時間」のように期間を入力してください',
  invalidElapsed: '「12時間 30分」のように時間と分を入力してください',
  tooLarge: '大きすぎるため保存できません',
  tooEarly: '早すぎるため保存できません',
  pickTime: (label) => `${label}の時刻を選択`,
  hours: '時',
  minutes: '分',
  dayPeriod: '午前/午後',
  setTime: '時刻を設定',
  shortcuts: (label) => `${label}のクイック選択`,
  pickDate: (label) => `${label}の日付を選択`,
  pickRange: (label) => `${label}の期間を選択`,
  pickEnd: '開始日を選択しました。終了日を選択してください',
  picked: (date) => `${date}を選択しました`,
  pickedRange: (first, last) => `${first}から${last}までを選択しました`,
  previousMonth: '前の月',
  nextMonth: '次の月',
  weekNumber: '週',
  week: (week) => `第${week}週`,
  loading: '読み込み中',
  pickMonth: (month) => `${month}全体を選択`,
  pickYear: (year) => `${year}全体を選択`,
  showMonth: '月',
  showYear: '年',
  clear: (label) => `${label}をクリア`,
  repeat: '繰り返し',
  frequency: (freq) => (freq ? { YEARLY: '毎年', MONTHLY: '毎月', WEEKLY: '毎週', DAILY: '毎日', HOURLY: '毎時', MINUTELY: '毎分' }[freq] : '繰り返さない'),
  interval: (freq) => `間隔（${{ YEARLY: '年', MONTHLY: 'か月', WEEKLY: '週', DAILY: '日', HOURLY: '時間', MINUTELY: '分' }[freq]}）`,
  weekdays: '曜日',
  weekday: (day) => ({ MO: '月曜日', TU: '火曜日', WE: '水曜日', TH: '木曜日', FR: '金曜日', SA: '土曜日', SU: '日曜日' })[day],
  month: '月',
  monthName: (month) => `${month}月`,
  repeatsOn: '繰り返しの基準',
  repeatsOnKind: (kind) => (kind === 'day' ? '日付' : '曜日'),
  monthDay: '日',
  occurrence: '第何',
  ordinal: (nth) => ({ 1: '第1', 2: '第2', 3: '第3', 4: '第4', [-1]: '最終' })[nth]!,
  weekdayOfMonth: '曜日',
  noSuchDay: 'この月にはない日付です',
  ends: '終了',
  ending: (kind) => ({ never: '終了しない', count: '回数を指定', until: '日付を指定' })[kind],
  count: '繰り返し回数',
  until: '終了日',
  wholeNumber: '1以上の整数を入力してください',
  noWeekday: '曜日を1つ以上選択してください',
  untilBeforeStart: '終了日が開始より前です',
  keptParts: (parts) => `その他の繰り返し条件（${parts}）はそのまま保持されます`,
  exceptions: 'スキップする日付',
  exceptionDate: 'スキップする日付',
  addException: '日付をスキップ',
  removeException: (date) => `${date}を削除`,
  pickUntil: '終了日を選択',
  pickException: 'スキップする日付を選択',
};

const LINKS = { FS: '終了-開始', SS: '開始-開始', FF: '終了-終了', SF: '開始-終了' } as const;
/** Up to three names, and how many more. */
const someOf = (names: readonly string[]): string => `${names.slice(0, 3).join('、')}${names.length > 3 ? `、ほか${names.length - 3}件` : ''}`;
type ConstraintType = Parameters<LanguagePack['gantt']['constraintName']>[0];
/** A constraint, on the date `on` names. */
const constraintText = (type: ConstraintType, on: string): string =>
  ({ ASAP: 'できるだけ早く', ALAP: 'できるだけ遅く', SNET: `${on}以後に開始`, SNLT: `${on}までに開始`, FNET: `${on}以後に終了`, FNLT: `${on}までに終了`, MSO: `${on}に開始`, MFO: `${on}に終了` })[type];
const LENGTHS = { work: (m: number) => formatWorkDuration(m, 480, shared.units), clock: (m: number) => formatWorkDuration(m, 1440, shared.units) };
type Lengths = typeof LENGTHS;
const dayOf = (t: Minute): string => formatMinute(t).slice(0, 10);
const startText = (b: BarInfo): string => (b.dateOnly ? dayOf(b.start) : formatMinute(b.start));
const endText = (b: BarInfo): string => (b.dateOnly ? dayOf((b.end - 1) as Minute) : formatMinute(b.end));
const dateText = (b: BarInfo, t: Minute, end = false): string => (b.dateOnly && t % 1440 === 0 ? dayOf((end ? t - 1 : t) as Minute) : formatMinute(t));
const datesText = (b: BarInfo): string => (b.single ? (b.single === 'end' ? `終了 ${endText(b)}` : `開始 ${startText(b)}`) : b.kind === 'milestone' ? startText(b) : `開始 ${startText(b)}、終了 ${endText(b)}`);
const lengthText = (b: Pick<BarInfo, 'duration' | 'elapsed'>, write: Lengths): string => (b.elapsed ? `経過時間 ${write.clock(b.duration)}` : write.work(b.duration));
const planText = (word: string, b: BarInfo, start: Minute | undefined, end: Minute | undefined): string =>
  start === undefined || end === undefined ? '' : `、${word} ${b.kind === 'milestone' ? dateText(b, start) : range(dateText(b, start), dateText(b, end, true))}`;
const workText = (b: BarInfo, write: Lengths): string =>
  b.actualStart === undefined ? '' : `、実績開始 ${dateText(b, b.actualStart)}${b.actualEnd !== undefined ? `、実績終了 ${dateText(b, b.actualEnd, true)}` : b.remaining === undefined ? '' : `、残り ${write.work(b.remaining)}`}`;
/** All a bar says after its dates: its work, plans, deadline, constraints and state. */
const restText = (b: BarInfo, write: Lengths): string =>
  [
    workText(b, write),
    planText('ベースライン', b, b.baselineStart, b.baselineEnd),
    ...(b.baselines ?? []).slice(b.baselineStart === undefined ? 0 : 1).map((x) => planText(x.name === undefined ? 'ベースライン' : `ベースライン「${x.name}」`, b, x.start, x.end)),
    planText('代替スケジュール', b, b.alternativeStart, b.alternativeEnd),
    b.deadline === undefined ? '' : `、期限 ${dateText(b, b.deadline, true)}${b.late ? '、期限超過' : ''}`,
    ...[b.constraint, b.secondConstraint].map((c) => (c && c.type !== 'ASAP' ? `、${constraintText(c.type, 'date' in c ? dateText(b, c.date, c.type[0] === 'F' || c.type === 'MFO') : '')}` : '')),
    b.conflict ? '、スケジュールの競合' : '',
    b.inactive ? '、無効' : '',
    b.manual ? '、手動スケジュール' : '',
    b.critical ? '、クリティカル' : '',
    b.unloaded?.length ? `、読み込まれていない先行タスク ${b.unloaded.map((u) => `${u.name ?? String(u.id)}${u.start === undefined || u.end === undefined ? '' : ` ${range(formatMinute(u.start), formatMinute(u.end))}`}`).join('、')}` : '',
    b.selected ? '、選択中' : '',
  ].join('');
const linkText = (l: LinkInfo, write: Lengths): string =>
  `${l.name}（${LINKS[l.type]}${l.lag ? `、ラグ ${l.lagUnit === 'percent' ? `${l.lag}%` : l.lagUnit === 'elapsed' ? `経過時間 ${write.clock(l.lag)}` : write.work(l.lag)}` : ''}${l.unscheduled ? '、日程未定' : ''}）`;
const others = (count: number): string => (count ? `、ほか${count}件のタスクが移動` : '');
const placeOf = (place: string): string => (place === 'before' ? '前' : place === 'after' ? '後' : '中');

const gantt: LanguagePack['gantt'] = {
  timeline: 'タイムライン',
  splitter: 'グリッドとタイムラインのサイズを変更',
  bar: (b, write = LENGTHS) =>
    b.single
      ? `${b.name}、${b.kind === 'milestone' ? 'マイルストーン、' : ''}${datesText(b)}、${b.single === 'end' ? '開始' : '終了'}なし${restText(b, write)}`
      : b.kind === 'milestone'
        ? `${b.name}、マイルストーン、${startText(b)}${restText(b, write)}`
        : `${b.name}、${b.kind === 'summary' ? 'サマリータスク、' : ''}${datesText(b)}、期間 ${lengthText(b, write)}${b.hidden ? `、非表示の時間 ${write.clock(b.hidden)}` : ''}${b.segments ? `、${b.segments}区間` : ''}${restText(b, write)}${b.rollup?.length ? `、含まれるタスク ${b.rollup.map((r) => `${r.name} ${r.start === r.end ? dateText(b, r.start) : range(dateText(b, r.start), dateText(b, r.end, true))}`).join('、')}` : ''}`,
  segment: (s, write = LENGTHS) => `${s.count}区間中${s.index}番目、開始 ${formatMinute(s.start)}、終了 ${formatMinute(s.end)}、期間 ${lengthText(s, write)}`,
  links: (p, s, write = LENGTHS) => [p.length ? `先行タスク：${p.map((l) => linkText(l, write)).join('、')}。` : '', s.length ? `後続タスク：${s.map((l) => linkText(l, write)).join('、')}。` : ''].filter(Boolean).join(''),
  affected: (n) => `${n}件のタスクが移動`,
  moveMode: (b) =>
    b.single
      ? `「${b.name}」を移動中、${b.single === 'end' ? '開始' : '終了'}なし。矢印キーで${b.single === 'end' ? '終了' : '開始'}を1目盛り移動、Enterキーで保存、Escapeキーでキャンセル。`
      : `「${b.name}」を移動中。矢印キーで1目盛り移動、Shift+矢印キーで終了を変更、Alt+矢印キーで開始を変更、Enterキーで保存、Escapeキーでキャンセル。`,
  editAt: (b, n, mode, write = LENGTHS) =>
    `${mode === 'resize-end' ? `終了 ${endText(b)}、期間 ${lengthText(b, write)}` : mode === 'resize-start' ? `開始 ${startText(b)}、期間 ${lengthText(b, write)}` : datesText(b)}${others(n)}`,
  saved: (b, n) => `「${b.name}」を保存しました、${datesText(b)}${others(n)}`,
  finishMoved: (before, after) => `プロジェクトの終了が${before}から${after}に変わります`,
  linked: (a, b, t) => `「${a}」から「${b}」へリンクしました、${LINKS[t]}`,
  linkSelected: (a, b, t) => `「${a}」から「${b}」へのリンク、${LINKS[t]}。Deleteキーで削除、Escapeキーで選択解除。`,
  loadSelected: (tasks) => `タスク${tasks.length}件${tasks.length ? '：' : ''}${tasks.slice(0, 5).join('、')}${tasks.length > 5 ? `、ほか${tasks.length - 5}件` : ''}`,
  unlinked: (n, a, b, t) => (n > 1 ? `${n}件のリンクを削除しました` : `「${a}」から「${b}」へのリンクを削除しました、${LINKS[t]}`),
  unlink: 'リンクを削除',
  legend: (part) =>
    ({
      task: 'タスク',
      critical: 'クリティカルタスク',
      summary: 'サマリータスク',
      milestone: 'マイルストーン',
      progress: '進捗率',
      actual: '完了した作業',
      baseline: 'ベースライン',
      alternative: '代替スケジュール',
      slack: '余裕期間',
      deadline: '期限',
      link: 'リンク',
      today: '今日',
      statusDate: '状況報告日',
      progressLine: 'イナズマ線',
    })[part],
  cancelled: (name) => `キャンセルしました、「${name}」は変更されていません`,
  linkMode: (source) => `「${source}」からリンク中。上下の矢印キーで後続タスクを選択、左右の矢印キーで種類を変更、Enterキーで保存、Escapeキーでキャンセル。`,
  linkAt: (a, b, t) => `「${a}」から「${b}」へ、${LINKS[t]}`,
  statusDate: (when, project) => `${project === undefined ? '' : `「${project}」の`}状況報告日 ${formatMinute(when)}`,
  progressMode: (b, p) => `「${b.name}」の進捗率を変更中、${percent(p)}。矢印キーで10%ずつ、Shift+矢印キーで1%ずつ変更、Enterキーで保存、Escapeキーでキャンセル。`,
  progressAt: percent,
  progressSaved: (name, p) => `「${name}」を保存しました、進捗率 ${percent(p)}`,
  moved: (name, place, target) => `「${name}」を「${target}」の${placeOf(place)}へ移動しました`,
  copied: (count) => `${count}件のタスクをコピーしました`,
  cut: (count) => `${count}件のタスクを切り取りました。貼り付けると移動します`,
  pasted: (count, links) => `${count}件のタスク${links ? `と${links}件のリンク` : ''}を貼り付けました`,
  pasteNothing: '貼り付けるタスクがありません',
  history,
  zoom: (level) => `ズームレベル：${level}`,
  cannotSplit: (name) => `分割できませんでした：その時点の片側に「${name}」の作業がありません`,
  alternativeShown: (n) => `代替スケジュールを表示しました、タスク${n}件`,
  alternativeCleared: '代替スケジュールをクリアしました',
  recalculated: (n) => `再計算しました、${n ? `${n}件のタスクを変更` : '変更されたタスクはありません'}`,
  loadPanel: 'リソースの負荷',
  load: (l, write = LENGTHS) => `${l.resource}、${formatMinute(l.start)}、${write.work(l.available)}中 ${write.work(l.load)}${l.over ? '、割り当て超過' : ''}`,
  quarter: quarterOf,
  groupDates: (start, end, dateOnly) => range(dateOnly ? dayOf(start) : formatMinute(start), dateOnly ? dayOf((end - 1) as Minute) : formatMinute(end)),
  resourceColumn: 'リソース',
  wbsColumn: 'WBS',
  predecessorColumn: '先行タスク',
  durationColumn: '期間',
  notDuration: (text) => `「${text}」は「1日 4時間」のような期間ではありません`,
  notElapsed: (text) => `「${text}」は経過時間のため、このタスクには設定できません`,
  baselineColumn: (side, name) => `${name === undefined ? '' : `${name} `}${{ start: '開始', end: '終了', duration: '期間' }[side]}の差異`,
  newTask: '新しいタスク',
  branchLoading: 'サブタスクを読み込み中',
  branchFailed: 'サブタスクを読み込めませんでした',
  notPredecessor: (item, text, problem) => `${item}番目の項目「${text}」：${problem === 'task' ? 'その名前のタスクはありません' : problem === 'type' ? '種類がFS、SS、FF、SFのいずれでもありません' : 'ラグが「+1日」や「-4時間」のような期間ではありません'}`,
  unknownResource: (name) => `「${name}」というリソースはありません`,
  notUnits: (text) => `「${text}」は「50%」のような割り当て単位ではありません`,
  units: shared.units,
  elapsed: '経過',
  refused(r, name) {
    const names = (ids: readonly Parameters<typeof name>[0][]): string => ids.map((id) => `「${name(id)}」`).join('、');
    const why = (): string => {
      switch (r.kind) {
        case 'duplicate':
          return 'このリンクは既に存在します';
        case 'self':
          return 'タスクを自分自身にリンクすることはできません';
        case 'subtree':
          return 'タスクを自分の下位へ移動することはできません';
        case 'cycle':
          return `リンクが循環しています ${[...(r.cycles[0]?.tasks ?? []), r.cycles[0]?.tasks[0]].filter((t) => t !== undefined).map(name).join(' > ')}`;
        case 'conflict':
          return `${names(r.conflicts.map((c) => c.task))}と競合しています`;
        case 'end-before-start':
          return `${names(r.tasks)}の終了が開始より前になります`;
        case 'no-working-time':
          return `${names(r.tasks)}の稼働時間がなくなります`;
        case 'actual':
          return `${names(r.tasks)}は既に開始または終了しています`;
      }
    };
    return `保存できませんでした：${why()}`;
  },
  readOnly: (name) => `「${name}」は読み取り専用です`,
  cannotDrop: (name) => `「${name}」をここに置くことはできません`,
  overlap: (task, resource, start, end) => `保存できませんでした：「${task}」が「${resource}」で重複します、${range(formatMinute(start), formatMinute(end))}`,
  conflictTitle: 'スケジュールの競合',
  conflictText: (task, c, to) => `ここに置くと、「${task}」は制約（${constraintText(c.type, formatMinute(c.date))}）を外れて${formatMinute(to)}に移動します。`,
  conflictCancel: 'キャンセル',
  conflictRemove: (n) => (n === 1 ? '制約を削除' : `${n}件の制約を削除`),
  conflictMove: (n) => (n === 1 ? '制約を新しい日付に移動' : `${n}件の制約を新しい日付に移動`),
  editTask: (name) => `「${name}」を編集`,
  save: '保存',
  nameField: '名前',
  datesField: '日付',
  progressField: '進捗率（%）',
  constraintField: '制約',
  noConstraint: 'なし',
  constraintDate: '制約の指定日',
  secondConstraintField: '2つ目の制約',
  secondConstraintDate: '2つ目の制約の指定日',
  constraintName: (type) => constraintText(type, '指定日'),
  editSaved: (name, n) => `「${name}」を保存しました${others(n)}`,
  generalSection: '全般',
  assignmentSection: '割り当て',
  linkSection: '依存関係',
  calendarSection: 'カレンダーと制約',
  unitsField: '単位（%）',
  workField: '作業時間',
  totalWork: '総作業時間',
  taskField: 'タスク',
  linkTypeField: '種類',
  lagField: 'ラグ',
  linkTypeName: (type) => LINKS[type],
  successorField: '後続タスク',
  addAssignment: 'リソースを追加',
  addPredecessor: '先行タスクを追加',
  addSuccessor: '後続タスクを追加',
  removeRow: (name) => `「${name}」を削除`,
  calendarField: 'カレンダー',
  ownCalendarNone: '既定のカレンダー',
  calendarName: (key) => key,
  saveEffect: ({ dates, finish, moves, writes }) =>
    [dates && `保存後の開始は${dates.start}、終了は${dates.end}です。`, moves.length > 0 && `${someOf(moves)}が移動します。`, finish && `プロジェクトの終了が${finish.before}から${finish.after}に変わります。`, writes.length > 0 && `${someOf(writes)}のリンクが変わります。`].filter(Boolean).join(''),
  notHours: (text) => `「${text}」は「4」や「4時間 30分」のような時間ではありません`,
  planChange: (kind) => ({ added: '追加', removed: '削除', moved: '移動', changed: '変更' })[kind],
  planColumn: (column) => ({ change: '変更内容', before: '変更前', after: '変更後' })[column],
  planField: (field) =>
    ({ name: '名前', kind: '種類', parent: 'サマリータスク', dates: '日付', duration: '期間', segments: '分割', progress: '進捗率', constraint: '制約', secondConstraint: '2つ目の制約', calendar: 'カレンダー', deadline: '期限', manual: '手動スケジュール', active: '有効', actualStart: '実際の開始日', actualEnd: '実際の終了日', remaining: '残りの作業時間', work: '作業時間', fixed: '固定する値', projectKey: 'プロジェクト', predecessors: '先行タスク', assignments: 'リソース' })[field],
  planFlag: (on) => (on ? 'はい' : 'いいえ'),
  planRestored: (count, moved, left) => `${count ? `${count}件のタスクを元に戻しました` : '元に戻したものはありません'}${others(moved)}${left ? `、${left}件は元に戻せませんでした` : ''}`,
  planLeft: ({ kind, task, other, fields }) =>
    ({
      link: `「${task}」：「${other}」がないため、リンクを除きました`,
      assignment: `「${task}」：「${other}」がないため、割り当てを除きました`,
      parent: `「${task}」：「${other}」がないため、サマリータスクはありません`,
      loop: `「${task}」：「${other}」は自身のサブタスクのため、そこへは移動しませんでした`,
      children: `「${task}」：サブタスクが残るため、削除しませんでした`,
      locked: `「${task}」は読み取り専用です`,
      schedule: `「${task}」：自動スケジュールにより別の値になりました：${fields?.join('、')}`,
    })[kind],
  levelReason: (reason, task) =>
    `${task}: ${{
      started: 'すでに開始しています',
      pinned: '日付が固定されています',
      split: '分割されています',
      early: '平準化の期間より前に始まります',
      capacity: '平準化の期間のどこでも使える量を超えます',
      slack: '空きのある位置まで動かす余裕がありません',
      schedule: '空きのある位置では制約に反します',
      range: '平準化の期間に空きがありません',
      pushed: '平準化の期間より後に終わるようになりました',
    }[reason]}`,
  totals: '合計',
  total: (t) => `${t.label}、${t.from}${t.to ? ` から ${t.to}` : ''}${t.value && `：${t.value}`}${t.need ? ` / 必要 ${t.need}` : ''}${t.short ? `、${t.short} 不足` : ''}`,
  totalFrom: '開始',
  totalTo: '終了',
  totalNeed: (label) => `${label}（必要数）`,
  shownRange: '表示範囲',
  shown: (from, to) => `${from} から ${to}`,
  zoomIn: '拡大',
  zoomOut: '縮小',
  jumpTo: (name, from) => `${name}（${from}）へ移動`,
  jumped: (name, from, to) => `${name}、${from} から ${to}、表示中`,
};

type View = Parameters<LanguagePack['scheduler']['view']>[0];
const VIEWS: Readonly<Record<View, string>> = {
  day: '日',
  week: '週',
  'week-agenda': '週間リスト',
  'month-list': '月間リスト',
  'day-timeline': '日別タイムライン',
  month: '月',
  year: '年',
  agenda: '予定リスト',
  grid: 'グリッド',
  'resource-day': 'リソース別（日）',
  'resource-week': 'リソース別（週）',
  'resource-two-weeks': 'リソース別（2週間）',
  'resource-month': 'リソース別（月）',
  'resource-period': 'リソース別（期間）',
  units: 'リソース列',
  'units-period': '日別のリソース列',
  period: '期間',
};
/** The length a step of a view goes by. */
const step = (view: View, days: number): string =>
  view === 'agenda' ? `${days}日間` : view === 'units' || view.endsWith('day') ? '日' : view === 'grid' || view === 'month-list' || view.endsWith('month') ? '月' : view === 'resource-two-weeks' ? '2週間' : view === 'year' ? '年' : view.endsWith('period') ? '期間' : '週';
const nth = (n: number): string => (n === -1 ? '最終' : n < 0 ? `最後から${-n}番目の` : `第${n}`);
const SHIFT = '、Shift+同じ矢印キーで終了を変更';
const EVENT_KEYS = 'F2キーで編集、Deleteキーで削除。';
const place = (resource: string | undefined): string => (resource === undefined ? '' : `${resource}、`);

const scheduler: LanguagePack['scheduler'] = {
  scheduler: 'スケジューラー',
  viewGroup: '表示',
  groups: 'グループ',
  readOnlyGroup: '読み取り専用',
  readOnly: (title) => `「${title}」は読み取り専用です`,
  cannotDrop: (title) => `「${title}」をここに置くことはできません`,
  repeating: (title) => `「${title}」は繰り返しの予定です。時刻はカレンダー表示で変更してください`,
  today: '今日',
  view: (view) => VIEWS[view],
  previous: (view, days) => `前の${step(view, days)}`,
  next: (view, days) => `次の${step(view, days)}`,
  weeks: (count, part) => (part === 'previous' ? `前の${count}週間` : part === 'next' ? `次の${count}週間` : `${count}週間`),
  weeksEdge: (side, count, title, when) => `${count}週間ビューの${side === 'start' ? '先頭' : '末尾'}です。${title}、${when}`,
  viewShown: (view, title) => `${VIEWS[view]}ビュー、${title}`,
  help(layout, snap, create) {
    const slot = (arrows: string): string => `予定でEscapeキーを押すとその時間枠へ移動し、時間枠では${arrows}${create ? '、Enterキーで新しい予定を作成' : ''}、EキーまたはShift+Eキーで次または前の予定へ移動。`;
    const pick = (moves: string): string => `Spaceキーで予定を選択、Enterキーで移動を開始：${moves}。${EVENT_KEYS}`;
    switch (layout) {
      case 'time':
        return `矢印キーで、ほかの日や終日の行も含めて予定の間を移動。Spaceキーで予定を選択、Enterキーで移動を開始。${EVENT_KEYS}${slot(`矢印キーで${snap}分または1日ずつ移動`)}`;
      case 'month':
        return `矢印キーで日付の間、または予定の間を日をまたいで移動、HomeキーとEndキーでその日の最初と最後の予定へ移動。Spaceキーで予定を選択、Enterキーで移動を開始、移動中はShift+矢印キーで終了を変更。${EVENT_KEYS}予定でEscapeキーを押すとその日付へ移動し、日付ではEキーまたはShift+Eキーで次または前の予定へ移動${create ? '、Enterキーで新しい予定を作成' : ''}。`;
      case 'year':
        return '矢印キーで日付の間、Page UpキーとPage Downキーで月の間を移動。日付でEnterキーまたはSpaceキーを押すと、その日の予定を一覧表示。';
      case 'timeline':
        return `左右の矢印キーで同じリソースの予定の間、上下の矢印キーで別のリソースの最も近い予定へ移動。${pick('左右の矢印キーで時間を移動、Shift+同じ矢印キーで終了を変更、上下の矢印キーで別のリソースへ移動')}${slot('矢印キーで1目盛りまたは1リソースずつ移動')}`;
      case 'units':
        return `上下の矢印キーで同じリソースの予定の間と終日の行、左右の矢印キーで別のリソースの最も近い予定へ移動。${pick(`上下の矢印キーで${snap}分ずつ移動、Shift+同じ矢印キーで終了を変更、左右の矢印キーで別のリソースへ移動`)}${slot(`上下の矢印キーで${snap}分ずつ、左右の矢印キーで別のリソースへ移動`)}`;
      case 'units-period':
        return `各列は1日の1つのリソースです。上下の矢印キーで同じ列の予定の間と終日の行、左右の矢印キーで別の列の最も近い予定へ、CtrlキーまたはCmdキーを押しながらだと次の日付またはリソースの同じ列へ移動。${pick(`上下の矢印キーで${snap}分ずつ移動、Shift+同じ矢印キーで終了を変更、左右の矢印キーで別の列へ移動`)}${slot(`上下の矢印キーで${snap}分ずつ、左右の矢印キーで別の列へ移動`)}`;
      case 'day-timeline':
        return `左右の矢印キーで同じ日の予定の間、上下の矢印キーで別の日の最も近い予定へ移動。${pick(`左右の矢印キーで${snap}分ずつ移動、Shift+同じ矢印キーで終了を変更、上下の矢印キーで1日ずつ移動`)}${slot(`左右の矢印キーで${snap}分ずつ、上下の矢印キーで1日ずつ移動`)}`;
      case 'agenda':
        return '上下の矢印キーで予定の間を移動。Spaceキーで予定を選択、EnterキーまたはF2キーで編集、Deleteキーで削除。';
    }
  },
  time: '時刻',
  times: '時刻',
  allDay: '終日',
  period: range,
  allDayPeriod: (days) => `${days}、終日`,
  selected: '選択中',
  slot: (when, resource) => `時間枠、${place(resource)}${when}`,
  total: (when, total) => `${when}、合計 ${total}`,
  folded: (resource, collapsed, count) => `「${resource}」を${collapsed ? '折りたたみました' : '展開しました'}、リソース${count}件`,
  foldKeys: 'マイナスキーで行のグループを折りたたみ、プラスキーで展開。',
  more: (count) => `ほか${count}件`,
  moreEvents: (count, when) => `ほか${count}件の予定、${when}`,
  moreOnDay: (count, day) => `${day}のほか${count}件の予定`,
  yearDay: (day, count) => `${day}、予定${count}件`,
  monthListKeys: '矢印キーで日を選択し、HomeとEndでその週の最初と最後の日、Page UpとPage Downで別の月の同じ日を選択します。Enterでその日の予定に移動し、Escで戻ります。',
  monthScrollKeys: 'Page UpとPage Downで別の月の同じ日に移動します。週は途切れずに続きます。',
  noEvents: '予定はありません',
  until: (when) => `${when}まで`,
  continues: (day, before, after) => `${day}の部分、${before && after ? '前日から翌日へ' : before ? '前日から' : '翌日へ'}継続`,
  ends: (day) => `${day}に終了`,
  unassigned: '未割り当て',
  resource: 'リソース',
  repeats(r) {
    if (!r) return '繰り返し';
    const [one, many] = ({ YEARLY: ['毎年', '年'], MONTHLY: ['毎月', 'か月'], WEEKLY: ['毎週', '週間'], DAILY: ['毎日', '日'], HOURLY: ['毎時', '時間'], MINUTELY: ['毎分', '分'] } as const)[r.freq];
    return `繰り返し：${[
      r.interval === 1 ? one : `${r.interval}${many}ごと`,
      r.days.map((d) => (d.nth === undefined ? d.name : `${nth(d.nth)}${d.name}`)).join('、'),
      r.monthDays.length ? r.monthDays.map((d) => (d < 0 ? (d === -1 ? '月末' : `月末から${-d}日目`) : `${d}日`)).join('、') : '',
    ]
      .filter(Boolean)
      .join(' ')}${r.count !== undefined ? `、${r.count}回` : r.until !== undefined ? `、${r.until}まで` : ''}`;
  },
  newEvent: '新しい予定',
  keys(k) {
    const shift = k.resize ? SHIFT : '';
    const sideways = '左右の矢印キーで';
    const upright = '上下の矢印キーで';
    if (k.units) {
      const across = k.rows ? `${sideways}${k.columns ? '次の列へ移動、CtrlキーまたはCmdキーを押しながらだと次の日付またはリソースの同じ列へ移動' : '別のリソースへ移動'}` : '';
      if (k.layout !== 'time') return across || '矢印キーでは移動できません';
      return `${upright}${k.snap}分ずつ移動${shift}${across ? `、${across}` : ''}`;
    }
    if (k.days) return k.layout === 'time' ? `${sideways}${k.snap}分ずつ移動${shift}、${upright}1日ずつ移動` : `矢印キーで1日ずつ移動${shift}`;
    if (k.lane) return `${sideways}${k.layout === 'time' ? `${k.snap}分` : '1日'}ずつ移動${shift}${k.rows ? `、${upright}別のリソースへ移動` : ''}`;
    if (k.layout === 'time') return `${upright}${k.snap}分ずつ移動${shift}、${sideways}1日ずつ移動`;
    return k.layout === 'month' ? `矢印キーで1日または1週間ずつ移動${shift}` : `${sideways}1日ずつ移動${shift}`;
  },
  moving: (title, keys) => `「${title}」を移動中。${keys}。Enterキーで確定、Escapeキーでキャンセル。`,
  creating: (when, keys, resource) => `新しい予定、${place(resource)}${when}。${keys}。Enterキーで作成、Escapeキーでキャンセル。`,
  edge: (side, view, title, when) => `${VIEWS[view]}ビューの${side === 'start' ? '先頭' : '末尾'}です。${title}、${when}`,
  createCancelled: '作成をキャンセルしました',
  moveCancelled: '移動をキャンセルしました',
  keepsResources: (title) => `「${title}」は繰り返しの予定のため、リソースは変わりません`,
  created: (when, resource, denied) => `予定を作成しました、${place(resource)}${when}${denied === undefined ? '' : `、「${denied}」には割り当てられませんでした`}`,
  moved: (title, when, resource) => `「${title}」を移動しました：${place(resource)}${when}`,
  copied: (count) => `${count}件の予定をコピーしました`,
  pasted: (count) => `${count}件の予定を貼り付けました`,
  pasteNothing: '貼り付ける予定がありません',
  group: (title, count) => `${title} ほか${count}件`,
  notMoved: (title, resource) => `移動できませんでした：「${title}」は「${resource}」へ移動できません`,
  overlap: (title, resource, when) => `移動できませんでした：「${title}」が「${resource}」で重複します、${when}`,
  blocked: (when) => `利用できません：${when}はブロックされています`,
  refused: (title) => `保存できませんでした：「${title}」の変更が拒否されました`,
  recurring: (action) => (action === 'edit' ? '繰り返しの予定を編集' : '繰り返しの予定を削除'),
  scopePrompt: (action, title) => (action === 'edit' ? `「${title}」の変更を適用する範囲：` : `「${title}」を削除する範囲：`),
  scope: (scope) => ({ this: 'この予定のみ', following: 'これ以降のすべての予定', all: 'すべての予定' })[scope],
  scopeRefused: (label) => `「${label}」には適用できません：第2火曜日を1日ずらす場合のように、繰り返しルールで表せない移動です。別の範囲を選択するか、キャンセルしてください。`,
  rdateRefused: (label) => `「${label}」には適用できません：個別に追加した日付にも繰り返され、この範囲ではその日付を変更できません。別の範囲を選択するか、キャンセルしてください。`,
  exceptionsLost: (label, n) => `「${label}」を適用すると、個別に変更した予定のうち新しいルールに含まれない${n}件が削除されます。続行するにはもう一度選択してください。`,
  editEvent: (title) => `「${title}」を編集`,
  saved: (title) => `「${title}」を保存しました`,
  deleted: (title) => `「${title}」を削除しました`,
  delete: '削除',
  cancel: 'キャンセル',
  save: '保存',
  loading: '予定を読み込み中…',
  loadError: (message) => `予定を読み込めませんでした：${message}`,
  retry: '再試行',
  titleField: 'タイトル',
  startField: '開始',
  endField: '終了',
  dateField: '日付',
  timeField: '時刻',
  allDayField: '終日',
  resourceField: 'リソース',
  memberField: 'カレンダー',
  recurrenceField: '繰り返しルール',
  buffers: (before, after) => [before && `前に${before}分`, after && `後に${after}分`].filter(Boolean).join('、'),
  bufferBeforeField: '前の余裕（分）',
  bufferAfterField: '後の余裕（分）',
  zoneField: 'タイムゾーン',
  links: (before, after) => [before.length ? `先行する予定：${before.join('、')}` : '', after.length ? `後続の予定：${after.join('、')}` : ''].filter(Boolean).join('、'),
  linkKeys: '予定でLキーを押すと別の予定にリンク、Kキーで次のリンクを選択。',
  linkMode: (source) => `「${source}」からリンク中。上下の矢印キーで後続の予定を選択、Page UpキーとPage Downキーで別の行の予定を選択、左右の矢印キーで種類を変更、Enterキーで保存、Escapeキーでキャンセル。`,
  linkAt: (a, b, t) => `「${a}」から「${b}」へ、${LINKS[t]}`,
  linkRefused: (why, a, b, circle) =>
    `リンクできませんでした：${why === 'self' ? '予定を自分自身にリンクすることはできません' : why === 'duplicate' ? `「${a}」から「${b}」へのリンクは既に存在します` : why === 'cycle' ? `リンクが循環します：${circle.join('、')}` : `「${a}」を「${b}」にリンクすることはできません`}`,
  linkCancelled: 'リンクをキャンセルしました',
  linked: (a, b, t) => `「${a}」から「${b}」へリンクしました、${LINKS[t]}`,
  linkSelected: (a, b, t) => `「${a}」から「${b}」へのリンク、${LINKS[t]}。Deleteキーで削除、Escapeキーで選択解除。`,
  unlinked: (n, a, b, t) => (n > 1 ? `${n}件のリンクを削除しました` : `「${a}」から「${b}」へのリンクを削除しました、${LINKS[t]}`),
  unlink: 'リンクを削除',
};

const kanban: LanguagePack['kanban'] = {
  board: 'カンバンボード',
  help: (editable, related) =>
    `Spaceキーでカードまたは選択したカードを持ち上げ、矢印キーで移動、Spaceキーでドロップ、Escapeキーでキャンセル。Control+Spaceキーで選択。${editable ? 'Enterキーでカードを編集。' : ''}${related ? 'Rキーで次の関連カード、Shift+Rキーで前の関連カードへ移動。' : ''}`,
  selected: '選択中',
  dropPosition: 'ドロップ位置',
  card: 'カード',
  wip: (state, inLane) => `${inLane ? 'レーン内で' : ''}${{ at: '上限に到達', over: '上限を超過', blocked: '追加不可' }[state]}`,
  column: (label, count, limit, state) => `${label}、カード${count}枚${limit === null ? '' : `、上限${limit}枚`}${state && `、${state}`}`,
  lane: (label, count) => `${label}、カード${count}枚`,
  toggleColumn: (collapsed, label) => `列「${label}」を${collapsed ? '展開' : '折りたたむ'}`,
  toggleLane: (collapsed, label) => `レーン「${label}」を${collapsed ? '展開' : '折りたたむ'}`,
  cell: (name, shown, count, limit, state) => `${name}、カード${count}枚${shown < count ? `中${shown}枚を表示` : ''}${limit === null ? '' : `、上限${limit}枚`}${state && `、${state}`}`,
  position: (name, index, of) => `${name}、${of}枚中${index}番目。`,
  refused(r, where) {
    switch (r.kind) {
      case 'wip':
        return `「${where}」の上限はカード${r.limit}枚で、移動すると${r.count}枚になります。`;
      case 'unknown-column':
        return `「${String(r.column)}」はカードを移動できる列ではありません。`;
      case 'unknown-lane':
        return `「${String(r.lane)}」はカードを移動できるレーンではありません。`;
      case 'unknown-card':
        return '移動中のカードは既に存在しません。';
      case 'stale':
        return '移動中にボードが変更されました。もう一度お試しください。';
      case 'not-allowed':
        return 'このカードをここに置くことはできません。';
    }
  },
  dropBlocked: (why) => `ここにはドロップできません。${why}`,
  readOnly: (name) => `「${name}」は読み取り専用です`,
  cards: (count) => `カード${count}枚`,
  pickedUp: (name, position) => `${name}を持ち上げました。${position}矢印キーで移動、Spaceキーでドロップ、Escapeキーでキャンセル。`,
  dropped: (name, position) => `${name}をドロップしました：${position}`,
  notMoved: (name, position) => `${name}は移動していません：元の位置のまま ${position}`,
  cannotMove: (name, why) => `${name}を移動できません。${why}`,
  writeFailed: reason,
  moveCancelled: '移動をキャンセルしました。',
  sorted: 'ボードは並べ替えられています：セル内ではカードの並び順が保たれます。',
  history,
  selection: (selected, count) => `${selected ? '選択しました' : '選択を解除しました'}、合計${count}件を選択中。`,
  editCard: (name) => `「${name}」を編集`,
  related: (count) => `関連カード${count}枚`,
  relatedCard: (index, of) => `関連カード、${of}枚中${index}番目。`,
  noRelated: '表示されている関連カードはありません。',
  addRelation: '関連カードを追加',
  relation: (name, kind) => (kind === undefined ? name : `${name}（${kind}）`),
  missingCard: (id) => `見つからないカード ${String(id)}`,
  removeRelation: (relation) => `「${relation}」を削除`,
  relationChanged: (added, relation) => `「${relation}」を${added ? '追加しました' : '削除しました'}。`,
  editDiscarded: '編集を破棄しました：カードが削除されました。',
  overdue: '期限超過',
  cancel: 'キャンセル',
  save: '保存',
  columnKeys: 'Control+Shift+左矢印または右矢印キーで列を移動、F2キーで名前を変更。',
  columnName: (label) => `列「${label}」の名前`,
  columnMoved: (label, position, count) => `列「${label}」を移動しました、${count}列中${position}番目`,
  columnNotMoved: (label, position, count) => `列「${label}」は移動していません、${count}列中${position}番目`,
  columnRenamed: (from, to) => `列の名前を「${from}」から「${to}」に変更しました`,
  columnRefused: (label, why) => why || `列「${label}」をそのように変更することはできません`,
};

const PRESETS = { day: '日', week: '週', month: '月', quarter: '四半期' } as const;
const hours = (minutes: number): string => `${Math.round((minutes / 60) * 10) / 10}時間`;

const timelineView: LanguagePack['timelineView'] = {
  timeline: 'タイムライン',
  lane: 'レーン',
  none: 'なし',
  today: '今日',
  previous: (preset) => `前の${PRESETS[preset]}`,
  next: (preset) => `次の${PRESETS[preset]}`,
  preset: (preset) => PRESETS[preset],
  presets: '時間の単位',
  item: (title, when, lane) => `${title}、${when}、${lane}`,
  selected: '選択中',
  predecessors: (titles) => `先行アイテム：${titles.join('、')}`,
  untitled: '無題',
  more: (count, lane, when) => `ほか${count}件のアイテム、${lane}、${when}`,
  periods: '期間',
  period: (name, when) => `${name}、${when}`,
  keys: '矢印キーでアイテムの間を移動、HomeキーとEndキーでレーンまたはリストの最初と最後、Page UpキーとPage Downキーで1ページ分移動。Spaceキーでアイテムを選択、Enterキーで移動を開始、F2キーで日付とレーンを編集。',
  moving: (title, periods) =>
    `「${title}」を移動中。左右の矢印キーで移動、Shift+左右の矢印キーで終了を変更、Alt+左右の矢印キーで開始を変更。上下の矢印キーでレーンを変更${periods ? '、一番上のレーンで上矢印キーを押すと期間へ移動' : ''}。Enterキーで確定、Escapeキーでキャンセル。`,
  edge: (side, preset, title, when) => `${PRESETS[preset]}の${side === 'start' ? '先頭' : '末尾'}です。${title}、${when}`,
  endUnchanged: (title, when) => `終了は変更されていません：${title}、${when}`,
  startUnchanged: (title, when) => `開始は変更されていません：${title}、${when}`,
  undated: '日付なし',
  moveCancelled: '移動をキャンセルしました',
  moved: (title, when, to) => `移動しました：${title}、${when}、${to}`,
  notMoved: (title, to) => `移動できませんでした：「${title}」は「${to}」へ移動できません`,
  readOnly: (title) => `「${title}」は読み取り専用です`,
  cannotDrop: (title) => `「${title}」をここに置くことはできません`,
  unschedule: '日付を削除',
  unscheduled: (title) => `移動しました：「${title}」は日付なしになりました`,
  cannotClear: (title) => `移動できませんでした：「${title}」の日付は削除できません`,
  refused: (title, to) => `移動できませんでした：「${title}」の「${to}」への移動が拒否されました`,
  ambiguousTime,
  overlap: (title, lane, when) => `移動できませんでした：「${title}」が「${lane}」で重複します、${when}`,
  load: (lane, when, load, available, over) => `${lane}、${when}、${hours(available)}中 ${hours(load)}${over ? '、割り当て超過' : ''}`,
  sum: (lane, when, sum) => `${lane}、${when}、合計 ${sum}`,
  overCount: (lane, count) => `「${lane}」に割り当て超過のセルが${count}個あります`,
  assigned: (when) => `割り当て ${when}`,
  editItem: (title) => `「${title}」を編集`,
  dateField: '日付',
  timeField: '日時',
  save: '保存',
  cancel: 'キャンセル',
  loading: 'アイテムを読み込み中…',
  loadError: (message) => `アイテムを読み込めませんでした：${message}`,
  retry: '再試行',
};

const workCalendar: LanguagePack['workCalendar'] = {
  week: '週の稼働時間',
  exceptions: '休日と例外',
  ranges: '期間別の稼働時間',
  dayOff: '休み',
  add: '時間を追加',
  remove: '削除',
  edit: '編集',
  set: '適用',
  cancel: 'キャンセル',
  start: '開始',
  end: '終了',
  from: '開始日',
  to: '終了日',
  name: '名前',
  also: '同じ時間を適用する曜日',
  addException: '例外を追加',
  addRange: '期間を追加',
  working: '稼働日',
  year: '年',
  total: (count) => `${count}時間`,
  action: (verb, what) => `${what}を${verb}`,
  incomplete: '開始と終了の両方の時刻を入力してください。',
  incompleteDate: '開始日と終了日の両方を入力してください。',
  emptyHours: '開始と終了が同じです。',
  overnight: (start, midnight, end) => `午前0時をまたいでいます。この日に${range(start, midnight)}、翌日に${range(midnight, end)}と分けて入力してください。`,
  overlapHours: 'この日のほかの時間と重複しています。',
  overlap: (what) => `${what}と重複しています。`,
  backwards: '終了日が開始日より前です。',
  tooLong: '1年を超えています。期間別の稼働時間を使用してください。',
  tooLongRange: '100年を超えています。',
  pending: '先にこの項目を適用するか、キャンセルしてください。',
  noWork: 'このカレンダーには稼働時間がないため、タスクを配置できません。',
  yearly: '毎年',
  untilYear: '終了年',
  writes: (years, days) => `${years}年間、毎年1回ずつ、合計${days}日を書き込みます。`,
  removeYearly: 'すべての年から削除',
  badYear: '開始日の年から9999年までの年を入力してください。',
};

/** The one mark a view of the kit sets itself. Any other, and every kind, is the app's own text. */
const mark = (name: string): string => (name === 'critical' ? 'クリティカル' : name);

/** What the graph waits for a press on. */
const PRESS = {
  connect: '接続先のノードを押してください',
  parent: '新しい親を押してください。親をなくすには空いている場所を押します',
  end: 'この端の接続先のノードを押してください',
  move: 'ノードの移動先を押してください',
  resize: 'この辺の移動先を押してください',
} as const;
/** The sides nodes line up at. */
const SIDE = { left: '左端', center: '左右中央', right: '右端', top: '上端', middle: '上下中央', bottom: '下端' } as const;

/** The edges that went along with the nodes of an edit. */
const links = (edges: number): string => (edges ? `、リンク${edges}件` : '');
const graph: LanguagePack['graph'] = {
  graph: 'グラフ',
  help: '矢印キーでその方向の最も近いノード、HomeキーとEndキーで最初と最後のノードへ移動。]キーと[キーで出力リンクと入力リンクへ移動し、リンクではEnterキーで反対側の端、Escapeキーで元のノードへ移動。プラスキーとマイナスキーで拡大と縮小。ノードでLキーを押すと接続を開始：矢印キーで接続先を選択、Kキーで種類を選択、Enterキーで接続、Escapeキーでキャンセル。リンクではKキーで種類を変更、Deleteキーで削除、エディターがある場合はF2キーで開く。移動できるノードではEnterキーで移動を開始：矢印キーで移動、Enterキーで保存、Escapeキーでキャンセル。サイズを変更できるノードではRキーで同じようにサイズを変更。ノードでは、エディターがある場合はF2キーで開き、ノードを追加できる場合はNキーで追加。Spaceキーでノードを選択または選択解除、Shift+Spaceキーで最後のノードからの範囲を選択、グループノードではSpaceキーで折りたたみまたは展開、Control+Spaceキーで選択。範囲を囲んでノードを選択できる場合は、Control+Aキーですべてのノードを選択、Escapeキーで選択をクリア。選択したノードを移動すると、選択中のすべてのノードが移動。ノードでControl+Enterキーを押すとアプリで開く。ノードでPキーを押すと親ノードを選択：矢印キーで選択、Enterキーで保存、Deleteキーで親ノードを解除、Escapeキーでキャンセル。',
  zoom: (level) => `ズーム ${level}`,
  edge: (source, target, kind, marks = []) => `${source}から${target}へ${[...(kind === undefined ? [] : [kind]), ...marks.map(mark)].map((m) => `、${m}`).join('')}`,
  portHelp: '接続中はOキーで、到達したノードまたは開始元のノードのポートを選択。',
  port: (node, port) => `${node}、${port}`,
  connectFrom: (source) => `「${source}」から接続中`,
  connectCancelled: '接続をキャンセルしました',
  saved: (edge) => `保存しました：${edge}`,
  deleted: (edge) => `削除しました：${edge}`,
  deletedMerged: (edge, more, drawn) => `削除しました：${edge}。ほか${more}件は「${drawn}」として表示されています`,
  refused: (refusal, edge) =>
    `保存できませんでした、${refusal ? { self: 'ノードを自分自身に接続することはできません', duplicate: 'このリンクは既に存在します', cycle: 'リンクが循環します', 'read-only': 'リンクは読み取り専用です' }[refusal.kind] : '変更が拒否されました'}：${edge}`,
  save: '保存',
  remove: '削除',
  cancel: 'キャンセル',
  moving: (node, x, y) => `${node}を移動中、${x}、${y}`,
  moved: (node, x, y) => `${node}を移動しました：${x}、${y}`,
  nodes: (count) => `${count}個のノード`,
  moveCancelled: '移動をキャンセルしました',
  collapsed: (group, hidden) => `「${group}」を折りたたみました、中にノード${hidden}個`,
  expanded: (group) => `「${group}」を展開しました`,
  grouping: (node) => `「${node}」の親ノードを選択中`,
  inGroup: (node, group) => (group === undefined ? `${node}、親ノードなし` : `「${group}」の中の「${node}」`),
  groupCancelled: '親ノードの変更をキャンセルしました',
  parentReadOnly: (group) => `保存できませんでした、ここではグループ化は読み取り専用です：${group}`,
  resizing: (node, width, height) => `「${node}」のサイズを変更中、幅${width}、高さ${height}`,
  resized: (node, width, height) => `「${node}」のサイズを変更しました：幅${width}、高さ${height}`,
  resizeCancelled: 'サイズの変更をキャンセルしました',
  edited: (node) => `「${node}」を保存しました`,
  add: 'ノードを追加',
  added: (label) => `「${label}」を追加しました`,
  table: 'データテーブル',
  node: 'ノード',
  values: '値',
  incoming: '入力リンク',
  outgoing: '出力リンク',
  end: (e) => {
    const more = [e.port, e.kind, ...e.marks.map(mark), e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name}（${more.join('、')}）` : e.name;
  },
  links: (incoming, outgoing) => [incoming.length ? `入力リンク：${incoming.join('、')}。` : '', outgoing.length ? `出力リンク：${outgoing.join('、')}。` : ''].filter(Boolean).join(''),
  readOnly: (node) => `「${node}」は読み取り専用です`,
  selected: '選択中',
  selection: (selected, count) => `${selected ? '選択しました' : '選択を解除しました'}、合計${count}件を選択中。`,
  historyHelp: 'Control+Zキーで元に戻し、Shift+Control+Zキーでやり直し。',
  removalHelp: 'ノードでDeleteキーを押すと、そのノードとリンクを削除。選択中のノードの場合は、選択中のすべてのノードを削除。',
  clipboardHelp: 'Control+Cキーでノードまたは選択中のノードをコピー、Control+Vキーで貼り付け、Control+Dキーで複製。ノードを削除できる場合は、Control+Xキーで切り取り。',
  history,
  removed: (node, edges) => `削除しました：${node}${links(edges)}`,
  copied: (node) => `コピーしました：${node}`,
  pasted: (node, edges) => `貼り付けました：${node}${links(edges)}`,
  pasteNothing: '貼り付けるノードがありません',
  reconnectHelp: 'リンクではSキーで始点、Tキーで終点を移動：矢印キーでノードを選択、Enterキーで保存、Escapeキーでキャンセル。',
  reconnecting: (edge, end) => `${end === 'source' ? '始点' : '終点'}を移動中：${edge}`,
  cannotConnect: (edge) => `接続できません：${edge}`,
  snapHelp: 'ノードの移動中は、Altキーと矢印キーで1ピクセルずつ移動。Aキーで選択したノードを整列または等間隔に配置。',
  lined: (side, node) => `${SIDE[side]}が${node}と揃っています`,
  align: 'ノードの整列',
  alignTo: (side) => `${SIDE[side]}で揃える`,
  distribute: (axis) => `${axis === 'x' ? '左右' : '上下'}に等間隔で配置`,
  aligned: (nodes, side) => `${SIDE[side]}で揃えました：${nodes}`,
  distributed: (nodes, axis) => `${axis === 'x' ? '左右' : '上下'}に等間隔で配置しました：${nodes}`,
  alignFew: '移動できるノードを2つ以上選択してください',
  nodeToolbarHelp: '選択したノードでTabキーを押すと操作に移動。「接続」または「移動」の後は、目的の場所を押すかEnterキーで完了、Escapeキーでキャンセル。',
  nodeToolbar: (node) => `${node}の操作`,
  connectNode: '接続',
  moveNode: '移動',
  parentNode: '親を変更',
  duplicateNode: '複製',
  selectMore: '追加で選択',
  pressTarget: (kind) => PRESS[kind],
  insertHelp: '接続でNキーを押すと、その間にノードを追加。',
  insertNode: (edge) => `${edge}の間にノードを追加`,
  insertKind: '次のノードへの接続の種類',
  inserted: (node, source, target) => `${source}と${target}の間に${node}を追加しました`,
  arranging: 'グラフを配置中…',
  arranged: 'グラフの配置が完了しました',
  arrangeFailed: (error) => `グラフを配置できませんでした：${reason(error)}`,
  retry: '再試行',
};

const pert: LanguagePack['pert'] = {
  duration: (work, day = 480, units = shared.units) => formatWorkDuration(work, day, units),
  values: (t) => {
    const kind = t.kind === 'summary' ? 'サマリータスク、' : t.kind === 'milestone' ? 'マイルストーン、' : '';
    if (t.start === undefined && t.end === undefined) return `${kind}日程未定`;
    if (t.end === undefined) return `${kind}開始 ${t.start}、終了なし`;
    if (t.start === undefined) return `${kind}終了 ${t.end}、開始なし`;
    const dates = t.kind === 'milestone' ? t.start : `開始 ${t.start}、終了 ${t.end}、期間 ${t.duration}`;
    return `${kind}${dates}、${t.scheduled ? `総余裕期間 ${t.totalSlack}、自由余裕期間 ${t.freeSlack}${t.critical ? '、クリティカル' : ''}` : '日程未定'}`;
  },
  type: '種類',
  lag: 'ラグ',
  notLag: '「1日 4時間」のような期間を入力してください。前倒しする場合は「-2時間」のように入力します',
  units: shared.units,
  elapsed: gantt.elapsed,
};

const values = (count: number, first: string, last: string, low: string, high: string): string => `値${count}件、最初 ${first}、最後 ${last}、最小 ${low}、最大 ${high}`;
const all = (counts: readonly { readonly series: string; readonly count: number }[]): string => counts.map(({ series, count }) => `${series} ${count}`).join('、');
const brushed = (point: string, from: string, to: string): string => `${point}。選択範囲 ${range(from, to)}`;

const chart: LanguagePack['chart'] = {
  chart: 'グラフ',
  summary: (name, count, from, to) => `${name}、値${count}件、${range(from, to)}`,
  empty: (name) => `${name}、値なし`,
  changes: (name, from, to, counts) => `${name}、${range(from, to)}、最終値 ${all(counts)}`,
  totals: (name, from, to, counts) => `${name}、${range(from, to)}、合計 ${all(counts)}`,
  durations: (name, count, bin, to) => `${name}、値${count}件、${bin}間隔、最大 ${to}`,
  series: (key) => key,
  today: (when) => `今日：${when}`,
  area: (label, from, to) => `${label}：${range(from, to)}`,
  marked: (summary, parts) => [summary, ...parts].join('。'),
  ranges: '軸の範囲',
  cell: (date, value) => `${date}：${value ?? '値なし'}`,
  noValue: '値なし',
  level: range,
  zoom: '表示範囲',
  shown: range,
  table: 'データテーブル',
  time: '時刻',
  duration: '期間',
  value: '値',
  span: range,
  point: (when, points) => [when, points.map(({ series, value }) => `${series} ${value}`).join('、')].filter(Boolean).join('：'),
  brushed,
  trend: values,
};

const plot: LanguagePack['plot'] = {
  plot: 'グラフ',
  summary: (name, parts) => [name, ...parts].join('。'),
  empty: (name) => `${name}、値なし`,
  emptyText: 'データがありません',
  loading: (name) => `${name}、読み込み中`,
  loadingText: '読み込み中…',
  table: 'データテーブル',
  category: '項目',
  series: (n) => `系列${n}`,
  part: (series, head) => `${series}：${head}`,
  point: (series, label, points) => `${label}、${series}：${points.join('、')}`,
  noValue: '値なし',
  zoom: (axis) => (axis === undefined ? '表示範囲' : `${axis}の表示範囲`),
  shown: range,
  brushed,
};

/** A series' part of the image's name: what it has, or that it has nothing. */
const described = (series: string, count: number, text: string): string => `${series}：${count === 0 ? '値なし' : text}`;
const describeLine = (series: string, count: number, first: string, last: string, low: string, high: string): string => described(series, count, values(count, first, last, low, high));
/** The texts of a color map's legend. */
const steps = { step: range, below: (high: string) => `${high}未満`, above: (low: string) => `${low}以上` };

const plotParts: LanguagePack['plotParts'] = {
  bar: { ...steps, describe: describeLine, start: '開始', end: '終了', range },
  boxPlot: {
    describe: (series, count, lowest, highest) => described(series, count, `箱${count}個、中央値 ${count === 1 ? lowest : range(lowest, highest)}`),
    low: '下限',
    q1: '第1四分位数',
    median: '中央値',
    q3: '第3四分位数',
    high: '上限',
    outliers: '外れ値',
    outliersOf: (series) => `${series}：外れ値`,
    say: ({ low, q1, median, q3, high, outliers }) =>
      `中央値 ${median}、箱 ${range(q1, q3)}、ひげ ${range(low, high)}${outliers.length === 0 ? '' : outliers.length > 5 ? `、外れ値${outliers.length}個` : `、外れ値 ${outliers.join('、')}`}`,
  },
  bullet: {
    describe: (series, count, reached) => described(series, count, `値${count}件、目標達成${reached}件`),
    value: '値',
    target: '目標',
    say: (value, target) => (target === null ? value : `${value}、目標 ${target}`),
  },
  candlestick: {
    start: '開始',
    max: '最大',
    min: '最小',
    end: '終了',
    value: (head, text) => `${head} ${text}`,
    rise: (series) => `${series}、上昇`,
    fall: (series) => `${series}、下降`,
    describe: (series, count, first, last, low, high) => described(series, count, `ローソク足${count}本、最初の開始 ${first}、最後の終了 ${last}、最小 ${low}、最大 ${high}`),
  },
  drill: {
    path: '階層',
    name: (plot, labels) => [plot, ...labels].join('、'),
    opened: (label, level) => `${label}、階層${level}`,
    opens: (point) => `${point}。Enterキーで次の階層を開きます`,
    failed: (label, error) => `${label}を読み込めませんでした：${reason(error)}`,
    retry: '再試行',
  },
  errorBars: {
    value: '値',
    low: '下限',
    high: '上限',
    say: (point, low, high) => `${point}${low !== null && high !== null ? `、${range(low, high)}` : low !== null ? `、下限 ${low}` : high !== null ? `、上限 ${high}` : ''}`,
  },
  funnel: { describe: (series, count, first, last) => described(series, count, `${count}段階、最初 ${first}、最後 ${last}`), share: '最初の段階に対する比率' },
  gauge: {
    measure: '項目',
    value: '値',
    min: '最小値',
    max: '最大値',
    valueText: (value, side, min, max) => (side < 0 ? `${value}、最小値 ${min} 未満` : side > 0 ? `${value}、最大値 ${max} 超過` : value),
    describe: (series, value, min, max) => `${series}：${value}、範囲 ${range(min, max)}`,
  },
  heatmap: {
    ...steps,
    describe: (series, cells, count, low, high) => `${series}：セル${cells}個、${count === 0 ? '値なし' : `値のあるセル${count}個、最小 ${low}、最大 ${high}`}`,
    cell: (x, y) => `${y}、${x}`,
  },
  histogram: {
    describe: (series, all, bins, from, to, most) => described(series, all, `${range(from, to)}の${bins}区間に${all}個の値、最多は${range(most.from, most.to)}で${most.count}`),
    range: (from, to) => `${from}以上${to}未満`,
    bin: '範囲',
  },
  line: { describe: describeLine },
  pie: { describe: (series, count, total, largest, share) => described(series, count, `スライス${count}個、合計 ${total}、最大は${largest}で${share}`), share: '構成比' },
  radar: { describe: (series, count, metric, value, max) => described(series, count, `指標${count}件、最も高い指標は${metric}、${max}中 ${value}`) },
  radial: { describe: describeLine },
  rangeArea: { describe: (series, count, low, high) => described(series, count, `範囲${count}件、最小 ${low}、最大 ${high}`), low: '下限', high: '上限', range },
  sankey: {
    describe: (series, nodes, links, total) => `${series}：ノード${nodes}個、リンク${links}件、総流量 ${total}`,
    link: (source, target) => `${source}から${target}へ`,
    flows: (incoming, outgoing) => `流入 ${incoming}、流出 ${outgoing}`,
    label: (name, value) => `${name} ${value}`,
    nodeTable: (series) => `${series}：ノード`,
    linkTable: (series) => `${series}：リンク`,
    node: 'ノード',
    incoming: '流入',
    outgoing: '流出',
    source: '流出元',
    target: '流入先',
  },
  scatter: {
    ...steps,
    describe: (series, count, xLow, xHigh, yLow, yHigh) => (count === 0 ? `${series}：点なし` : `${series}：点${count}個、x ${range(xLow, xHigh)}、y ${range(yLow, yHigh)}`),
    x: 'X',
    y: 'Y',
    z: 'サイズ',
    color: '色の値',
    point: (series, parts) => `${series}：${parts.map(([head, value]) => `${head} ${value}`).join('、')}`,
  },
  overview: { zoomIn: '拡大', zoomOut: '縮小' },
  toolbar: { toolbar: (name) => `${name}のツール` },
  treemap: { ...steps, describe: (series, leaves, total, largest) => `${series}：末端の項目${leaves}件、合計 ${total}、最大の項目 ${largest}`, trail: (names) => names.join(' / '), path: 'パス' },
  waterfall: {
    describe: (series, count, start, end) => described(series, count, `${count}段階、${range(start, end)}`),
    change: '増減',
    sum: '累計',
    say: (change, sum) => (change === null ? `合計 ${sum}` : `${change}、累計 ${sum}`),
    rise: '増加',
    fall: '減少',
    total: '合計',
  },
};

// The basic UI.
const close = '閉じる';
const clear = 'クリア';
const loading = '読み込み中';
const previous = '戻る';
const next = '次へ';
const resize = 'サイズを変更';
const remove = (name: string): string => `「${name}」を削除`;
const removed = (name: string): string => `「${name}」を削除しました`;
const results = (count: number): string => `${count}件の結果`;
const empty = '結果がありません';
const unavailable = (what: string): string => `この${what}は選択できません`;
/** A bare form field has no zone to name. */
const unzoned = { floating: '' };

const attachment: LanguagePack['attachment'] = { uploading: (done) => (done === undefined ? 'アップロード中' : `アップロード中、${done}%`), processing: '処理中', error: '失敗', remove };
const avatar: LanguagePack['avatar'] = { online: 'オンライン', away: '退席中', busy: '取り込み中', offline: 'オフライン' };
const copyButton: LanguagePack['copyButton'] = { copy: 'コピー', copied: 'コピーしました', failed: 'コピーできませんでした' };
const treeView: LanguagePack['treeView'] = { expanded: '展開済み', collapsed: '折りたたみ済み', loading: (label) => `「${label}」を読み込み中`, loadFailed: (label) => `「${label}」を読み込めませんでした。もう一度お試しください。`, failed: '読み込めませんでした' };
const datePicker: LanguagePack['datePicker'] = { ...shared, date: '日付', weekOf: (week, year) => `${year}年第${week}週`, unavailable: unavailable('日付') };
const monthPicker: LanguagePack['monthPicker'] = {
  month: '月',
  placeholder: '月を選択',
  clear: shared.clear,
  pickMonth: (label) => `${label}を選択`,
  previousYear: '前の年',
  nextYear: '次の年',
  year: '年',
  quarter: quarterOf,
  unavailable: unavailable('月'),
};

/** Every text of the kit in Japanese. */
export const ja: LanguagePack = {
  locale: 'ja',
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

  labels: { loading, breadcrumb: 'パンくずリスト', typing: '入力中', contents: 'このページの内容' },
  alertDialog: { cancel: 'キャンセル', confirm: '続行' },
  attachment,
  avatar,
  avatarGroup: { ...avatar, more: (count) => `ほか${count}人` },
  carousel: {
    carousel: 'カルーセル',
    slide: 'スライド',
    position: (slide, count) => `${count}枚中${slide}枚目`,
    previous: '前のスライド',
    next: '次のスライド',
    play: 'スライドショーを開始',
    pause: 'スライドショーを停止',
    pages: 'ページを選択',
    page: (page) => `${page}ページ`,
  },
  checkboxGroup: { selectAll: 'すべて選択' },
  close: { close },
  codeBlock: { ...copyButton, code: 'コード' },
  colorMode: { label: '外観モード', system: 'システム', light: 'ライト', dark: 'ダーク' },
  colorPicker: { color: '色', placeholder: '色を選択', area: '彩度と明度', hue: '色相', alpha: '不透明度', text: '色の値', swatches: '色見本', eyeDropper: '画面から色を選択', clear },
  combobox: {
    clear,
    open: '選択肢を表示',
    remove,
    removed,
    loading,
    empty,
    error: '選択肢を読み込めませんでした',
    results,
    create: (text) => `「${text}」を作成`,
    createError: (text) => `「${text}」を作成できませんでした。もう一度お試しください`,
    creating: '作成中',
  },
  command: { placeholder: 'コマンドを入力または検索', empty, loading, error: '結果を読み込めませんでした', back: '戻る' },
  copyButton,
  datePicker,
  dateTimePicker: { ...shared, ...datePicker, ...unzoned, dateTime: '日時', unavailable: unavailable('日時') },
  drawer: { close, resize },
  field: {
    valueMissing: 'この項目は必須です。',
    typeMismatch: (el) => (el.type === 'email' ? '有効なメールアドレスを入力してください。' : el.type === 'url' ? 'https://example.com のような完全なURLを入力してください。' : '有効な値を入力してください。'),
    patternMismatch: '指定された形式で入力してください。',
    tooLong: (el) => `${(el as HTMLInputElement).maxLength}文字以内で入力してください。`,
    tooShort: (el) => `${(el as HTMLInputElement).minLength}文字以上で入力してください。`,
    rangeUnderflow: (el) => `${(el as HTMLInputElement).min}以上の値を入力してください。`,
    rangeOverflow: (el) => `${(el as HTMLInputElement).max}以下の値を入力してください。`,
    stepMismatch: '入力できる刻みの値ではありません。',
    badInput: '有効な値を入力してください。',
    count: (length, max) => (max === undefined ? String(length) : `${length} / ${max}`),
  },
  fileUpload: {
    drop: 'ここにファイルをドロップ、または',
    browse: 'ファイルを選択',
    files: 'ファイル',
    remove,
    progress: (name) => `「${name}」をアップロード中`,
    processing: '処理中',
    done: 'アップロード済み',
    error: '失敗',
    size: (bytes) => fileDetail({ name: '', size: bytes }),
    wrongType: (accept) => `この形式は使用できません。使用できる形式：${accept}。`,
    tooLarge: (max) => `${max}を超えています。`,
    tooSmall: (min) => `${min}未満です。`,
    tooMany: (max) => `ファイルは最大${max}件です。`,
    duplicate: 'このファイルは既に追加されています。',
    added: (count) => `${count}件のファイルを追加しました。`,
    removed: (name) => `${removed(name)}。`,
  },
  floatingPanel: {
    close,
    move: '移動',
    resize,
    hint: '矢印キーで調整、Shift+矢印キーで大きく調整。',
    placed: ({ x, y, width, height }) => `幅${width}、高さ${height}ピクセル、横から${x}、上から${y}`,
  },
  inputClear: { clear },
  mention: { list: '候補', none: '一致するものはありません', loading, count: (count) => `${count}件の候補` },
  messageScroller: { label: 'メッセージ', toEnd: '最新へ移動', unread: (count) => `新着${count}件` },
  monthPicker,
  quarterPicker: { ...monthPicker, month: '四半期', placeholder: '四半期を選択', unavailable: unavailable('四半期') },
  navigationMenu: { more: (label) => `「${label}」のサブメニュー` },
  numberInput: { increase: '増やす', decrease: '減らす' },
  pagination: {
    label: 'ページ切り替え',
    page: (page) => `${page}ページ`,
    first: '最初のページ',
    previous: '前のページ',
    previousText: '前へ',
    next: '次のページ',
    nextText: next,
    last: '最後のページ',
    status: (page, count) => `${count}ページ中${page}ページ目`,
  },
  passwordInput: { show: 'パスワードを表示' },
  promptInput: {
    ...attachment,
    send: '送信',
    stop: '停止',
    attach: 'ファイルを添付',
    files: '添付ファイル',
    detail: fileDetail,
    changed: ({ added, removed: gone, rejected }) => {
      const names = (files: readonly File[]): string => files.map((file) => file.name).join('、');
      return [added.length && `追加しました：${names(added)}。`, gone.length && `削除しました：${names(gone)}。`, rejected.length && `使用できません：${names(rejected.map((one) => one.file))}。`].filter(Boolean).join('');
    },
  },
  questionnaire: { back: previous, next, skip: 'スキップ', submit: '送信', progress: (current, total) => `質問${total}問中${current}問目`, required: 'この質問に回答してください。', other: 'その他' },
  rating: { score: (value, max, readOnly) => (readOnly ? `星${max}個中${value}個` : `星${value}個`) },
  search: { search: '検索', clear: '検索をクリア', loading: '検索中' },
  select: { placeholder: '選択', clear, more: (count) => `ほか${count}件` },
  sidebar: { toggle: 'サイドバーの表示切り替え', resize: 'サイドバーのサイズを変更', expand: (label) => `「${label}」のページ`, loading, close },
  skipLink: { skip: '本文へスキップ' },
  slider: { start: '最小値', end: '最大値' },
  sortableList: {
    move: (label) => `「${label}」を移動`,
    hint: 'Spaceキーで持ち上げ、矢印キーで移動、Spaceキーでドロップ、Escapeキーでキャンセル。',
    lifted: (label, position, count) => `「${label}」を持ち上げました、${at(position, count)}`,
    moved: (label, position, count) => `${label}、${at(position, count)}`,
    dropped: (label, position, count) => `「${label}」をドロップしました、${at(position, count)}`,
    canceled: (label) => `「${label}」を元の位置に戻しました`,
  },
  splitButton: { more: 'その他の操作' },
  stepper: { completed: '完了', invalid: 'エラー', optional: '任意', loading, previous, next },
  tag: { remove },
  tagsInput: { tags: 'タグ', remove, clear: 'すべてクリア', added: (tag) => `「${tag}」を追加しました`, removed, duplicate: (tag) => `「${tag}」は既にあります`, full: (max) => `最大${max}件です`, refused: (tag) => `「${tag}」は使用できません` },
  tileLayout: {
    move: (label) => `「${label}」を移動`,
    hint: 'Enterキーで持ち上げ、矢印キーで移動、Shift+矢印キーでサイズ変更、Enterキーでドロップ、Escapeキーでキャンセル。',
    arrange: (label) => `「${label}」の配置`,
    moveLeft: '左へ移動',
    moveRight: '右へ移動',
    moveUp: '上へ移動',
    moveDown: '下へ移動',
    wider: '幅を広げる',
    narrower: '幅を狭める',
    taller: '高くする',
    shorter: '低くする',
    lifted: (label, { row, column, columns }) => `「${label}」を持ち上げました、${row}行目、${columns}列中${column}列目`,
    moved: (label, { row, column, columns }) => `${label}、${row}行目、${columns}列中${column}列目`,
    resized: (label, { width, height }) => `${label}、幅${width}列、高さ${height}行`,
    dropped: (label, { row, column, columns }) => `「${label}」をドロップしました、${row}行目、${columns}列中${column}列目`,
    canceled: (label) => `「${label}」を元の位置に戻しました`,
    blocked: (label) => `「${label}」はこれ以上動かせません`,
  },
  timePicker: { ...shared, ...unzoned, pickTime: (label) => `${label}を選択`, time: '時刻', unavailable: unavailable('時刻') },
  toast: { region: '通知', close, pending: 'まだ処理中です' },
  tour: { previous, next, done: '完了', close, progress: (step, count) => `${step} / ${count}` },
  trace: { pending: '未開始', running: '実行中', done: '完了', error: '失敗' },
  treeSelect: { ...treeView, placeholder: '選択', options: '選択肢', clear, search: '検索', results, empty },
  treeView,
};
