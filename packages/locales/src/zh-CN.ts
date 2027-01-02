import { formatMinute, formatWorkDuration, type BarInfo, type LinkInfo } from '@flowact/gantt';
import { fileDetail } from '@flowact/ui';
import type { CalculatedMessages, FormulaError } from '@flowact/grid';
import type { LanguagePack } from './en.ts';
import { relativeText } from './internal.ts';

type Minute = BarInfo['start'];

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const range = (from: string, to: string): string => `${from} 至 ${to}`;
const refused = (cells: readonly { readonly message: string }[]): string => (cells.length ? `，${cells.length} 个被拒绝：${cells[0]?.message}` : '');
const history = (kind: 'undo' | 'redo'): string => (kind === 'undo' ? '已撤销' : '已重做');
const percent = (p: number): string => `${Math.round(p * 100)}%`;
const time = (hours: number, minutes: number): string => `${hours} 小时${minutes ? ` ${minutes} 分钟` : ''}`;
/** A year as `Intl` writes it may carry its 年 already. */
const quarterOf = (quarter: number | string, year: string): string => `${year}${/\d$/.test(year) ? '年' : ''}第${quarter}季度`;
const at = (position: number, count: number): string => `第 ${position} 项，共 ${count} 项`;

const UNITS = { day: '日', week: '周', month: '月', quarter: '季度', year: '年' } as const;
const SHARES = { 'percent-of-total': '占总计的百分比', 'percent-of-row': '占行总计的百分比', 'percent-of-column': '占列总计的百分比', 'running-total-down': '向下累计', 'running-total-across': '横向累计' } as const;
const AGGREGATES = { sum: '求和', avg: '平均值', min: '最小值', max: '最大值', count: '计数', countUnique: '非重复计数' } as const;

const SPANS = { day: '天', week: '周', month: '个月', quarter: '个季度', year: '年' } as const;
const relativeDates = relativeText({
  near: {
    day: ['昨天', '今天', '明天'],
    week: ['上周', '本周', '下周'],
    month: ['上个月', '本月', '下个月'],
    quarter: ['上季度', '本季度', '下季度'],
    year: ['去年', '今年', '明年'],
  },
  last: (count, unit) => `最近 ${count} ${SPANS[unit]}`,
  next: (count, unit) => `未来 ${count} ${SPANS[unit]}`,
  ago: (count, unit) => `${count} ${SPANS[unit]}前`,
  ahead: (count, unit) => `${count} ${SPANS[unit]}后`,
  span: (from, to) => `${from}至${to}`,
});

const FORMULA_ERRORS: Readonly<Record<FormulaError['kind'], (text: string) => string>> = {
  empty: () => '请输入公式，例如 [价格] * 2',
  syntax: (text) => text ? `“${text}”不能放在这里` : '公式尚未写完',
  column: (text) => `没有列 ${text}`,
  function: (text) => `没有函数“${text}”`,
  arguments: (text) => `${text} 的参数个数不对`,
  cycle: (text) => `${text} 是由此列计算得出的`,
  total: (text) => `“${text}”只能用于数据透视表`,
  single: (text) => `${text} 需要汇总，例如 sum(${text})`,
  size: () => '公式过长',
};
const calculated: CalculatedMessages = {
  addCalculated: '添加计算列',
  editCalculated: '编辑公式',
  removeCalculated: '移除计算列',
  addCalculatedValue: '添加计算值',
  calculatedValues: '计算值',
  calculatedColumn: (formula) => `计算公式：${formula}`,
  formulaName: '名称',
  formula: '公式',
  formulaTotal: '总计',
  noTotal: '无',
  fromTotals: '按总计计算公式',
  suggestions: '列和函数',
  saveFormula: '保存',
  cancelFormula: '取消',
  deleteFormula: '移除',
  firstRow: (value) => `第一行：${value}`,
  formulaComplete: '公式已完整',
  formulaError: ({ kind, from, text }) => `${FORMULA_ERRORS[kind](text)}（第 ${from + 1} 个字符）`,
  formulaFault: (fault, column) => (fault === 'column' ? `没有列“${column}”` : fault === 'cycle' ? '由自身计算得出' : '值的类型不对'),
  calculatedSaved: (name) => `已保存“${name}”。`,
  calculatedRemoved: (name) => `已移除“${name}”。`,
};

const grid: LanguagePack['grid'] = {
  ...calculated,
  bandMenu: (name) => `${name} 列组菜单`,
  bandToggled: (name, collapsed, columns) => `${name} 已${collapsed ? '折叠' : '展开'}，显示 ${columns} 列`,
  bandMoved: (name, place, target) => `${name} 已移到 ${target} ${place === 'before' ? '之前' : '之后'}`,
  bandNotMoved: (name, why, parent) => (why === 'parent' ? `${name} 不能移出 ${parent}` : why === 'pinned' ? `${name} 不能离开其固定的一侧` : `${name} 的那一侧没有其他列`),
  selectColumn: '选择',
  selectAll: '选择所有行',
  selectRow: '选择行',
  toggleRow: (collapsed) => (collapsed ? '展开' : '折叠'),
  total: '总计',
  sheet: '工作表1',
  aggregate: (fn) => AGGREGATES[fn],
  groupRow: (label) => label,
  groupTotal: (group) => `${group} 总计`,
  staleAggregates: '尚未包含未保存的编辑',
  loading: '正在加载…',
  loadError: (message) => `无法加载行：${message}`,
  retry: '重试',
  checking: '正在检查…',
  notNumber: (text) => `“${text}”不是数字`,
  notDate: (text) => `“${text}”不是 YYYY-MM-DD 格式的日期`,
  notDateTime: (text) => `“${text}”不是日期或日期时间`,
  notDuration: (text) => `“${text}”不是时长`,
  notOption: (text) => `“${text}”不在可选项中`,
  writeFailed: reason,
  incomplete: '请输入完整的值',
  editDiscarded: (header) => `已放弃对“${header}”的编辑：单元格已不再显示`,
  editRefused: (header) => `已放弃对“${header}”的编辑：单元格已无法更改`,
  cellChanged: (header, value) => `“${header}”已更改为：${value || '空'}`,
  changedElsewhere: (header, value) => `“${header}”已在别处更改为：${value || '空'}。提交后将替换为您编辑的值`,
  changedWhileChecking: (header, value) => `检查期间“${header}”已在别处更改为：${value || '空'}。已保留该值`,
  rowEditing: (name, cells) => `正在编辑“${name}”，${cells} 个单元格。按 Tab 键依次切换，按 Enter 键保存，按 Escape 键取消。`,
  rowInvalid: (cells) => `行未保存。${cells.map((c) => `${c.header}：${c.message}`).join('。')}`,
  rowSaved: (cells) => (cells ? `已保存 ${cells} 个单元格` : '没有更改'),
  rowCancelled: '已取消行编辑',
  saveRow: '保存行',
  cancelRow: '取消行编辑',
  noneSelected: '未选择单元格',
  rangeSelected: (rows, cols) => `已选择 ${rows} 行 × ${cols} 列`,
  rangesSelected: (ranges, cells) => `已选择 ${ranges} 个区域，${cells} 个单元格`,
  rowsSelected: (rows) => `已选择 ${rows} 行`,
  selectionSummary: ({ cells, numbers, sum, average, min, max }, show) =>
    numbers ? `计数 ${numbers}${numbers < cells ? `（共 ${cells} 个单元格）` : ''} · 求和 ${show(sum)} · 平均值 ${show(average!)} · 最小值 ${show(min!)} · 最大值 ${show(max!)}` : `${cells} 个单元格，没有数字`,
  allSelected: (except) => (except ? `已选择除 ${except} 行以外的所有行` : '已选择所有行'),
  filled: (cells, rejected = []) => `已填充 ${cells} 个单元格${refused(rejected)}`,
  cleared: (cells, rejected = []) => `已清除 ${cells} 个单元格${refused(rejected)}`,
  fillMode: (rows, cols, rtl) =>
    `填充模式，源区域为 ${rows} 行 × ${cols} 列。按 Shift+向下键或${rtl ? '向左' : '向右'}键扩大填充范围，按 Shift+向上键或${rtl ? '向右' : '向左'}键缩小范围，按 Enter 键填充，按 Escape 键取消。`,
  fillTarget: (count, down, rtl) => (count ? `${down ? '向下' : rtl ? '向左' : '向右'}填充 ${count} ${down ? '行' : '列'}` : '没有可填充的内容'),
  fillCancelled: '已取消填充',
  pasteNeedsRange: '粘贴时需要选择一个矩形区域',
  pasted: (written, rejected, cutRows, cutCols) => {
    const cut = [...(cutRows ? [`${cutRows} 行`] : []), ...(cutCols ? [`${cutCols} 列`] : [])];
    return `已粘贴 ${written} 个单元格${refused(rejected)}${cut.length ? `；${cut.join('和 ')}超出范围，未粘贴` : ''}`;
  },
  copyNeedsShape: '无法同时复制这些区域：它们必须位于相同的行或相同的列',
  copied: (rows, cols) => `已复制 ${rows} 行 × ${cols} 列`,
  cut: (cells, rejected = []) => `已剪切 ${cells} 个单元格${refused(rejected)}`,
  history,
  cannotSort: (header) => `服务器不支持按“${header}”排序`,
  maxSort: (max) => `服务器最多支持按 ${max} 列排序`,
  noServerFilter: '无服务器筛选',
  cannotFilter: (header) => `服务器不支持按“${header}”筛选`,
  whereRefused: '此筛选无法应用，已忽略：行未按其筛选',
  rowsFound: (rows) => `找到 ${rows} 行`,
  found: (found, header, text) => (found ? `${at(found.at, found.count)}，${header}，${text || '空'}` : '无匹配项'),
  cannotSearch: '此表格不支持搜索',
  numberColumn: '行',
  moveColumn: '移动',
  moveRow: (name) => `移动“${name}”`,
  moveUp: '上移',
  moveDown: '下移',
  moveOut: '提升一级',
  moveIn: '移为上一行的子级',
  rowsMoved: (rows, place, target) => `已将 ${rows} 行移到“${target}”${place === 'before' ? '之前' : place === 'after' ? '之后' : '之内'}`,
  moveSorted: '表格排序时无法移动行。请先取消排序。',
  moveGrouped: '表格分组时无法移动行。请先取消分组。',
  moveRefused: '无法将行移到该位置',
  detailColumn: '详细信息',
  editValue: (header) => `编辑“${header}”`,
  toggleDetail: (open, name) => `${open ? '显示' : '隐藏'}“${name}”的详细信息`,
  detailOf: (name) => `“${name}”的详细信息`,
  openNote: '打开批注',
  noteOn: (header) => `“${header}”的批注`,
  editNote: '编辑',
  deleteNote: '删除',
  saveNote: '保存',
  cancelNote: '取消',
  sortPriority: (header, priority) => `${header}，排序优先级 ${priority}`,
  columnMenu: (header) => `“${header}”列菜单`,
  groupByColumn: '按此列分组',
  groupByUnit: (unit) => `按${UNITS[unit]}分组`,
  ungroup: '取消分组',
  rowsGrouped: (headers) => (headers.length ? `分组依据：${headers.join('、')}` : '未分组'),
  sortAscending: '升序排序',
  sortDescending: '降序排序',
  unsort: '取消排序',
  pinLeft: '固定到左侧',
  pinRight: '固定到右侧',
  unpin: '取消固定',
  moveLeft: '左移',
  moveRight: '右移',
  autosize: '自动调整列宽',
  resizeWithKeyboard: '用键盘调整列宽',
  hideColumn: '隐藏列',
  manageColumns: '管理列',
  columns: '列',
  filterValues: (header) => `“${header}”的筛选值`,
  findValues: (header) => `搜索“${header}”的值`,
  findPlaceholder: '搜索',
  selectValues: (found) => (found ? '全选搜索结果' : '全选'),
  valuesFound: (count) => (count ? `找到 ${count} 个值` : '未找到值'),
  empty: '（空）',
  filterOperator: (header) => `“${header}”的筛选条件`,
  operator: (op) => ({ contains: '包含', notContains: '不包含', equals: '等于', notEquals: '不等于', startsWith: '开头是', endsWith: '结尾是' })[op],
  compareNumber: (op) => ({ equals: '等于', notEquals: '不等于', greaterThan: '大于', lessThan: '小于' })[op],
  numberRange: '介于',
  isBlank: '为空',
  isNotBlank: '不为空',
  relativeDates,
  filterCondition: '按条件筛选',
  filter: (header) => `“${header}”筛选`,
  filterPlaceholder: '筛选',
  minimum: (header) => `“${header}”最小值`,
  maximum: (header) => `“${header}”最大值`,
  from: (header) => `${header}（开始）`,
  to: (header) => `${header}（结束）`,
  dateRange: '介于',
  noDate: '无日期',
  hasDate: '有日期',
  clearFilter: (header) => `清除“${header}”筛选`,
  setFilter: (count) => (count === null ? '全部' : `已选择 ${count} 项`),
  setFilterName: (header, summary) => `“${header}”筛选：${summary}`,
  pivotWeek: (day) => `${day}所在周`,
  pivotQuarter: quarterOf,
  pivotRange: range,
  pivotOutside: '（范围外）',
  pivotUnreadable: '（无法读取）',
  pivotRowHeader: (headers) => headers.join(' / '),
  pivotCountUnique: '非重复计数',
  pivotShare: (show) => SHARES[show],
  pivotTooLarge: (maxCells) => `透视表超过 ${maxCells} 个单元格。请缩小筛选范围或选择更大的日期单位。`,
  pivotPartialData: '透视表需要所有记录，但目前只加载了一部分。服务器不计算此透视表。',
  pivotFailed: (error) => `无法加载透视表：${reason(error)}`,
  pivotStale: '透视表不包含服务器计算之后所做的更改。',
  pivotOthers: '其他',
  pivotKept: (header, count, pick, by) => `${header}（按${by}${pick === 'largest' ? '最大' : '最小'}的 ${count} 项）`,
  pivotTotal: (counted) => `总计（${counted === 'all' ? '含其他' : counted === 'none' ? '不含其他' : '不含部分其他'}）`,
  formatRange: (from, to) => (from === null ? `不超过 ${to}` : to === null ? `不低于 ${from}` : `从 ${from} 到 ${to}`),
  formatRank: (count, pick) => (count === 1 ? (pick === 'largest' ? '最大值' : '最小值') : `${pick === 'largest' ? '最大' : '最小'}的 ${count} 项之一`),
  formatAverage: (side) => (side === 'over' ? '高于平均值' : '低于平均值'),
  formatScale: '按值显示深浅',
  formatBar: '按值显示长度',
  formatTone: (tone) => ({ danger: '严重', warning: '警告', success: '良好', info: '关注', neutral: '中性' })[tone],
  formatCell: (tone, rule) => (tone === null ? rule : `${tone}：${rule}`),
  formatPlace: (percent) => `位于最小值到最大值之间的 ${percent}%`,
  formatShare: (percent) => `最大值的 ${percent}%`,
  formatRules: '格式规则',
  formatRulesOf: (header) => `“${header}”的格式规则`,
  formatNoRules: '没有规则',
  formatNewRule: '新规则',
  formatKind: '单元格',
  formatKindName: (kind) => ({ match: '条件', largest: '最大的数字', smallest: '最小的数字', over: '高于平均值', under: '低于平均值', scale: '按值显示深浅', bar: '按值显示长度' })[kind],
  formatCount: '项数',
  formatMeaning: '含义',
  formatMeaningAt: (place) => ({ smallest: '最小值的含义', middle: '中间值的含义', largest: '最大值的含义' })[place],
  formatNoTone: '无',
  formatNoMiddle: '无中间值',
  formatName: '名称（可选）',
  formatAdd: '添加规则',
  formatDone: '完成',
  formatAct: (act, rule) => `${{ earlier: '提前应用', later: '推后应用', delete: '删除规则' }[act]}：${rule}`,
  formatSaid: (act, rule, position, count) => (act === 'deleted' ? `规则已删除：${rule}。剩余 ${count} 条。` : `规则已${act === 'added' ? '添加' : '移动'}：${rule}。第 ${position} 条，共 ${count} 条。`),
  formatRefused: (why, max) => (why === 'value' ? '请输入要查找的值。' : why === 'count' ? `请输入 1 到 ${max} 之间的数字。` : `一个表格最多 ${max} 条规则。`),
  viewFilter: (column, filter) => (filter === null ? `${column}：无筛选` : `${column}：${filter}`),
  viewConditions: (conditions) => (conditions === null ? '无条件' : `条件：${conditions}`),
  viewCondition: (column, filter, not) => (not ? `非（${column}：${filter}）` : `${column}：${filter}`),
  viewJoined: (kind, conditions) => (conditions.length === 1 ? conditions[0]! : `（${conditions.join(kind === 'and' ? ' 且 ' : ' 或 ')}）`),
  viewSorted: (columns) => (columns.length ? `排序：${columns.map(({ column, dir }) => `${column} ${dir === 'asc' ? '升序' : '降序'}`).join('，')}` : '无排序'),
  viewGrouped: (columns) => (columns.length ? `分组：${columns.map(({ column, unit }) => (unit ? `${column}（按${{ day: '日', week: '周', month: '月', quarter: '季度', year: '年' }[unit]}）` : column)).join('，')}` : '无分组'),
  viewColumns: (act, columns) => `${act === 'hidden' ? '已隐藏的列' : '已显示的列'}：${columns.join('、')}`,
  viewRule: (act, column, rule) => `${act === 'added' ? '格式规则' : '已删除的格式规则'}：${column}，${rule}`,
  viewOther: (what) => ({ rules: '格式规则的顺序已更改', layout: '列的位置、固定或宽度已更改', calculated: '计算列已更改' })[what],
  viewRefused: (part, why, column) => {
    const name = { answer: '回答', sort: '排序', filters: '筛选', where: '条件', group: '分组', columns: '列的显示', formatRules: '格式规则' }[part];
    if (why === 'column') return `没有名为“${column ?? ''}”的列`;
    if (why === 'value') return `${column ?? ''}中没有该值`;
    if (why === 'many') return `一次使用过多：${name}`;
    if (why === 'shape' || column === null) return `无法理解：${name}`;
    return `${why === 'server' ? '服务器不支持' : '该列不支持'}：${column}，${name}`;
  },
};

const REST = { group: '合并为“其他”', hide: '隐藏，但计入总计', drop: '也不计入总计' } as const;

const pivotPanel: LanguagePack['pivotPanel'] = {
  ...calculated,
  panel: '透视表设置',
  zone: (zone) => ({ fields: '字段', rows: '行', columns: '列', values: '值' })[zone],
  toolbar: (zone) => `${zone}操作`,
  moveUp: '上移',
  moveDown: '下移',
  settings: '设置',
  remove: '移除',
  settingsOf: (item) => `“${item}”设置`,
  addTo: (zone) => `添加到${zone}`,
  moveTo: (zone) => `移到${zone}`,
  groupBy: '分组依据',
  unit: (unit) => UNITS[unit],
  summarizeBy: '汇总方式',
  aggregate: (fn) => AGGREGATES[fn],
  ownAggregate: '自定义公式',
  showAs: '显示方式',
  share: (show) => (show === 'value' ? '值' : SHARES[show]),
  shownAs: (item, share) => `“${item}”的显示方式：${share}。`,
  dateLevel: (item, unit) => `${item}（${unit}）`,
  rangesLevel: (item) => `${item}（范围）`,
  value: (item, fn) => `${item} ${fn}`,
  from: (item) => `${item}（开始）`,
  to: (item) => `${item}（结束）`,
  relativeDates,
  filterOperator: grid.filterOperator,
  dateRange: grid.dateRange,
  added: (item, zone, position, count) => `已将“${item}”添加到${zone}，${at(position, count)}。`,
  moved: (item, zone, position, count) => `已将“${item}”移到${zone}，${at(position, count)}。`,
  reordered: (item, up, position, count) => `已${up ? '上移' : '下移'}“${item}”，${at(position, count)}。`,
  removed: (item, zone) => `已从${zone}中移除“${item}”。`,
  grouped: (item, unit) => `“${item}”的分组依据：${unit}。`,
  summarized: (item, fn) => `“${item}”的汇总方式：${fn}。`,
  topMembers: '显示的项',
  topCount: '项数',
  topBy: '排名依据',
  topOthers: '其余项',
  topPick: (pick) => ({ all: '全部', largest: '最大', smallest: '最小' })[pick],
  topRest: (others) => REST[others],
  topLevel: (level, count, pick) => `${level}，${pick === 'largest' ? '最大' : '最小'}的 ${count} 项`,
  topSet: (field, count, pick, by, others) => (count === null ? `${field}：显示全部项。` : `${field}：显示按${by}${pick === 'largest' ? '最大' : '最小'}的 ${count} 项。其余项：${REST[others]}。`),
};

const JOINS = { and: '所有条件', or: '任一条件' } as const;

const filterPanel: LanguagePack['filterPanel'] = {
  ...grid,
  panel: '筛选',
  group: (join, depth) => (depth === 1 ? `满足${JOINS[join]}` : `满足${JOINS[join]}，第 ${depth} 级分组`),
  match: '满足',
  join: (join) => JOINS[join],
  condition: (position, count) => `条件，${at(position, count)}`,
  column: '列',
  compare: '比较',
  is: '符合',
  isNot: '不符合',
  values: (header) => `“${header}”的值`,
  addCondition: '添加条件',
  addGroup: '添加分组',
  removeCondition: '移除条件',
  removeGroup: '移除分组',
  added: (item, position, count) => `已添加${item}，${at(position, count)}。`,
  removed: (item) => `已移除${item}。`,
  joined: (join) => `满足${join}。`,
  apply: '应用',
  applied: '已应用筛选。',
  noColumns: '没有可以用这种方式筛选的列',
  notEditable: '无法在此处编辑',
};

const columnPanel: LanguagePack['columnPanel'] = {
  ...grid,
  findColumn: '查找列',
  columnsFound: (count) => (count === 0 ? '未找到列' : `找到 ${count} 列`),
  placeOf: (column) => `“${column}”的位置`,
  pinnedSide: (side) => (side === 'left' ? '已固定到左侧' : '已固定到右侧'),
  showAllColumns: '全部显示',
  resetColumns: '恢复初始状态',
  columnShown: (column) => `已显示“${column}”。`,
  columnHidden: (column) => `已隐藏“${column}”。`,
  columnMoved: (column, up, position, count) => `已${up ? '上移' : '下移'}“${column}”，${at(position, count)}。`,
  columnPinned: (column, side) => (side ? `已将“${column}”固定到${side === 'left' ? '左侧' : '右侧'}。` : `已取消固定“${column}”。`),
  allColumnsShown: '已显示所有列。',
  columnsReset: '列已恢复初始状态。',
  lastColumn: (column) => `无法隐藏“${column}”：至少要显示一列。`,
};

const refusals = {
  large: '文件太大，无法导入。',
  locked: '文件有密码。请保存一份没有密码的副本再选择。',
  kind: '这不是 Excel (.xlsx) 或 CSV 文件。',
  damaged: '文件已损坏，无法读取。',
  empty: '文件没有任何行。',
};

const fileImport: LanguagePack['fileImport'] = {
  required: '需要填写值',
  number: (text) => `“${text}”不是数字`,
  date: (text) => `“${text}”不是日期`,
  option: (text, options, more) => `“${text}”不是以下值之一：${options.join('、')}${more ? `，还有 ${more} 个` : ''}`,
  boolean: (text) => `“${text}”既不是“是”也不是“否”`,
  reading: (text) => `“${text}”有两种读法`,
  cell: (text) => `文件的这个单元格有错误 ${text}`,
  refused: (why) => refusals[why],
};

const ambiguousTime = (zone: string): string => `此时间在 ${zone} 时区出现两次，此字段只能保存较早的一次`;
const shared: LanguagePack['timeEditor'] = {
  zone: (name, offset) => `${name}（UTC${offset}）`,
  recordZone: (name, offset) => `按 ${name}（UTC${offset}）保存`,
  incomplete: '请输入完整的值',
  emptySegment: '空',
  floating: '在所有时区都是同一时间',
  gap: (to) => `因时钟调整，此时间不存在，按 ${to} 处理`,
  start: (label) => `${label}（开始）`,
  end: (label) => `${label}（结束）`,
  endBeforeStart: '结束早于开始',
  ambiguousTime,
  ambiguousDelete: (zone) => `此时间在 ${zone} 时区出现两次，重复系列只能跳过较早的一次`,
  rangeDays: (days) => `${days} 天`,
  rangeTime: time,
  nonWorking: '非工作日',
  workTotal: (hours, minutes, hoursPerDay) => `= 工作时间 ${time(hours, minutes)}（每天 ${hoursPerDay} 小时）`,
  elapsed: '以小时和分钟表示的日历时间',
  elapsedTotal: (hours, minutes) => `= 日历时间 ${time(hours, minutes)}`,
  units: { w: '周', d: '天', h: '小时', m: '分钟' },
  invalidWork: '请输入时长，例如“1天 4小时”',
  invalidElapsed: '请输入小时和分钟，例如“12小时 30分钟”',
  tooLarge: '数值过大，无法保存',
  tooEarly: '时间过早，无法保存',
  pickTime: (label) => `选择${label}的时间`,
  hours: '小时',
  minutes: '分钟',
  dayPeriod: '上午/下午',
  setTime: '设置时间',
  shortcuts: (label) => `${label}的快捷选项`,
  pickDate: (label) => `选择${label}的日期`,
  pickRange: (label) => `选择${label}的日期范围`,
  pickEnd: '已选择开始日期。请选择结束日期',
  picked: (date) => `已选择 ${date}`,
  pickedRange: (first, last) => `已选择 ${range(first, last)}`,
  previousMonth: '上个月',
  nextMonth: '下个月',
  weekNumber: '周',
  week: (week) => `第 ${week} 周`,
  loading: '正在加载',
  pickMonth: (month) => `选择整个${month}`,
  pickYear: (year) => `选择整个${year}`,
  showMonth: '月',
  showYear: '年',
  clear: (label) => `清除${label}`,
  repeat: '重复',
  frequency: (freq) => (freq ? { YEARLY: '每年', MONTHLY: '每月', WEEKLY: '每周', DAILY: '每天', HOURLY: '每小时', MINUTELY: '每分钟' }[freq] : '不重复'),
  interval: (freq) => `间隔（${{ YEARLY: '年', MONTHLY: '个月', WEEKLY: '周', DAILY: '天', HOURLY: '小时', MINUTELY: '分钟' }[freq]}）`,
  weekdays: '星期',
  weekday: (day) => ({ MO: '星期一', TU: '星期二', WE: '星期三', TH: '星期四', FR: '星期五', SA: '星期六', SU: '星期日' })[day],
  month: '月份',
  monthName: (month) => `${month}月`,
  repeatsOn: '重复方式',
  repeatsOnKind: (kind) => (kind === 'day' ? '按日期' : '按星期'),
  monthDay: '日',
  occurrence: '第几个',
  ordinal: (nth) => ({ 1: '第一个', 2: '第二个', 3: '第三个', 4: '第四个', [-1]: '最后一个' })[nth]!,
  weekdayOfMonth: '星期',
  noSuchDay: '该月没有这一天',
  ends: '结束',
  ending: (kind) => ({ never: '永不', count: '按次数', until: '按日期' })[kind],
  count: '重复次数',
  until: '截止日期',
  wholeNumber: '请输入大于或等于 1 的整数',
  noWeekday: '请至少选择一天',
  untilBeforeStart: '截止日期早于开始日期',
  keptParts: (parts) => `其他重复条件（${parts}）将原样保留`,
  exceptions: '跳过的日期',
  exceptionDate: '要跳过的日期',
  addException: '跳过日期',
  removeException: (date) => `移除 ${date}`,
  pickUntil: '选择截止日期',
  pickException: '选择要跳过的日期',
};

const LINKS = { FS: '完成-开始', SS: '开始-开始', FF: '完成-完成', SF: '开始-完成' } as const;
/** Up to three names, and how many more. */
const someOf = (names: readonly string[]): string => `${names.slice(0, 3).join('、')}${names.length > 3 ? ` 等 ${names.length} 项` : ''}`;
type ConstraintType = Parameters<LanguagePack['gantt']['constraintName']>[0];
/** A constraint, on the date `on` names. */
const constraintText = (type: ConstraintType, on: string): string =>
  ({ ASAP: '越早越好', ALAP: '越晚越好', SNET: `不得早于${on}开始`, SNLT: `不得晚于${on}开始`, FNET: `不得早于${on}完成`, FNLT: `不得晚于${on}完成`, MSO: `必须于${on}开始`, MFO: `必须于${on}完成` })[type];
/** A date inside a sentence, with the space a digit takes beside a Chinese character. */
const spaced = (date: string): string => ` ${date} `;
const LENGTHS = { work: (m: number) => formatWorkDuration(m, 480, shared.units), clock: (m: number) => formatWorkDuration(m, 1440, shared.units) };
type Lengths = typeof LENGTHS;
const dayOf = (t: Minute): string => formatMinute(t).slice(0, 10);
const startText = (b: BarInfo): string => (b.dateOnly ? dayOf(b.start) : formatMinute(b.start));
const endText = (b: BarInfo): string => (b.dateOnly ? dayOf((b.end - 1) as Minute) : formatMinute(b.end));
const dateText = (b: BarInfo, t: Minute, end = false): string => (b.dateOnly && t % 1440 === 0 ? dayOf((end ? t - 1 : t) as Minute) : formatMinute(t));
const datesText = (b: BarInfo): string => (b.single ? (b.single === 'end' ? `结束 ${endText(b)}` : `开始 ${startText(b)}`) : b.kind === 'milestone' ? startText(b) : `开始 ${startText(b)}，结束 ${endText(b)}`);
const lengthText = (b: Pick<BarInfo, 'duration' | 'elapsed'>, write: Lengths): string => (b.elapsed ? `日历时间 ${write.clock(b.duration)}` : write.work(b.duration));
const planText = (word: string, b: BarInfo, start: Minute | undefined, end: Minute | undefined): string =>
  start === undefined || end === undefined ? '' : `，${word} ${b.kind === 'milestone' ? dateText(b, start) : range(dateText(b, start), dateText(b, end, true))}`;
const workText = (b: BarInfo, write: Lengths): string =>
  b.actualStart === undefined ? '' : `，实际开始 ${dateText(b, b.actualStart)}${b.actualEnd !== undefined ? `，实际完成 ${dateText(b, b.actualEnd, true)}` : b.remaining === undefined ? '' : `，剩余 ${write.work(b.remaining)}`}`;
/** All a bar says after its dates: its work, plans, deadline, constraints and state. */
const restText = (b: BarInfo, write: Lengths): string =>
  [
    workText(b, write),
    planText('基线', b, b.baselineStart, b.baselineEnd),
    ...(b.baselines ?? []).slice(b.baselineStart === undefined ? 0 : 1).map((x) => planText(x.name === undefined ? '基线' : `基线“${x.name}”`, b, x.start, x.end)),
    planText('备选计划', b, b.alternativeStart, b.alternativeEnd),
    b.deadline === undefined ? '' : `，截止日期 ${dateText(b, b.deadline, true)}${b.late ? '，已逾期' : ''}`,
    ...[b.constraint, b.secondConstraint].map((c) => (c && c.type !== 'ASAP' ? `，${constraintText(c.type, 'date' in c ? spaced(dateText(b, c.date, c.type[0] === 'F' || c.type === 'MFO')) : '')}` : '')),
    b.conflict ? '，计划冲突' : '',
    b.inactive ? '，已停用' : '',
    b.manual ? '，手动计划' : '',
    b.critical ? '，关键' : '',
    b.unloaded?.length ? `，未加载的前置任务 ${b.unloaded.map((u) => `${u.name ?? String(u.id)}${u.start === undefined || u.end === undefined ? '' : ` ${range(formatMinute(u.start), formatMinute(u.end))}`}`).join('、')}` : '',
    b.selected ? '，已选择' : '',
  ].join('');
const linkText = (l: LinkInfo, write: Lengths): string =>
  `${l.name}（${LINKS[l.type]}${l.lag ? `，延隔时间 ${l.lagUnit === 'percent' ? `${l.lag}%` : l.lagUnit === 'elapsed' ? `日历时间 ${write.clock(l.lag)}` : write.work(l.lag)}` : ''}${l.unscheduled ? '，未排期' : ''}）`;
const others = (count: number): string => (count ? `，另有 ${count} 个任务移动` : '');
const placeOf = (place: string): string => (place === 'before' ? '之前' : place === 'after' ? '之后' : '之内');

const gantt: LanguagePack['gantt'] = {
  timeline: '时间线',
  splitter: '调整表格和时间线的大小',
  bar: (b, write = LENGTHS) =>
    b.single
      ? `${b.name}，${b.kind === 'milestone' ? '里程碑，' : ''}${datesText(b)}，无${b.single === 'end' ? '开始' : '结束'}日期${restText(b, write)}`
      : b.kind === 'milestone'
        ? `${b.name}，里程碑，${startText(b)}${restText(b, write)}`
        : `${b.name}，${b.kind === 'summary' ? '摘要任务，' : ''}${datesText(b)}，工期 ${lengthText(b, write)}${b.hidden ? `，未显示的时间 ${write.clock(b.hidden)}` : ''}${b.segments ? `，${b.segments} 个分段` : ''}${restText(b, write)}${b.rollup?.length ? `，包含 ${b.rollup.map((r) => `${r.name} ${r.start === r.end ? dateText(b, r.start) : range(dateText(b, r.start), dateText(b, r.end, true))}`).join('、')}` : ''}`,
  segment: (s, write = LENGTHS) => `第 ${s.index} 个分段，共 ${s.count} 个，开始 ${formatMinute(s.start)}，结束 ${formatMinute(s.end)}，工期 ${lengthText(s, write)}`,
  links: (p, s, write = LENGTHS) => [p.length ? `前置任务：${p.map((l) => linkText(l, write)).join('、')}。` : '', s.length ? `后续任务：${s.map((l) => linkText(l, write)).join('、')}。` : ''].filter(Boolean).join(''),
  affected: (n) => `${n} 个任务移动`,
  moveMode: (b) =>
    b.single
      ? `正在移动“${b.name}”，无${b.single === 'end' ? '开始' : '结束'}日期。按方向键将${b.single === 'end' ? '结束' : '开始'}移动一格，按 Enter 键保存，按 Escape 键取消。`
      : `正在移动“${b.name}”。按方向键移动一格，按 Shift+方向键更改结束，按 Alt+方向键更改开始，按 Enter 键保存，按 Escape 键取消。`,
  editAt: (b, n, mode, write = LENGTHS) =>
    `${mode === 'resize-end' ? `结束 ${endText(b)}，工期 ${lengthText(b, write)}` : mode === 'resize-start' ? `开始 ${startText(b)}，工期 ${lengthText(b, write)}` : datesText(b)}${others(n)}`,
  saved: (b, n) => `已保存“${b.name}”，${datesText(b)}${others(n)}`,
  finishMoved: (before, after) => `项目完成时间从 ${before} 变为 ${after}`,
  linked: (a, b, t) => `已将“${a}”链接到“${b}”，${LINKS[t]}`,
  linkSelected: (a, b, t) => `从“${a}”到“${b}”的链接，${LINKS[t]}。按 Delete 键删除，按 Escape 键取消选择。`,
  loadSelected: (tasks) => `${tasks.length} 个任务${tasks.length ? '：' : ''}${tasks.slice(0, 5).join('、')}${tasks.length > 5 ? `，另外 ${tasks.length - 5} 个` : ''}`,
  unlinked: (n, a, b, t) => (n > 1 ? `已删除 ${n} 个链接` : `已删除从“${a}”到“${b}”的链接，${LINKS[t]}`),
  unlink: '删除链接',
  legend: (part) =>
    ({
      task: '任务',
      critical: '关键任务',
      summary: '摘要任务',
      milestone: '里程碑',
      progress: '进度',
      actual: '已完成的工作',
      baseline: '基线',
      alternative: '备选计划',
      slack: '浮动时间',
      deadline: '截止日期',
      link: '链接',
      today: '今天',
      statusDate: '状态日期',
      progressLine: '进度线',
    })[part],
  cancelled: (name) => `已取消，“${name}”未更改`,
  linkMode: (source) => `正在从“${source}”创建链接。按向上键和向下键选择后续任务，按向左键和向右键更改类型，按 Enter 键保存，按 Escape 键取消。`,
  linkAt: (a, b, t) => `从“${a}”到“${b}”，${LINKS[t]}`,
  statusDate: (when, project) => `${project === undefined ? '' : `“${project}”的`}状态日期 ${formatMinute(when)}`,
  progressMode: (b, p) => `正在更改“${b.name}”的进度，${percent(p)}。按方向键每次更改 10%，按 Shift+方向键每次更改 1%，按 Enter 键保存，按 Escape 键取消。`,
  progressAt: percent,
  progressSaved: (name, p) => `已保存“${name}”，进度 ${percent(p)}`,
  moved: (name, place, target) => `已将“${name}”移到“${target}”${placeOf(place)}`,
  copied: (count) => `已复制 ${count} 个任务`,
  cut: (count) => `已剪切 ${count} 个任务。粘贴后将移动`,
  pasted: (count, links) => `已粘贴 ${count} 个任务${links ? `和 ${links} 个链接` : ''}`,
  pasteNothing: '没有可粘贴的任务',
  history,
  zoom: (level) => `缩放级别：${level}`,
  cannotSplit: (name) => `未拆分：“${name}”在该时间的一侧没有工作`,
  alternativeShown: (n) => `已显示备选计划，${n} 个任务`,
  alternativeCleared: '已清除备选计划',
  recalculated: (n) => `已重新计算，${n ? `${n} 个任务有更改` : '没有任务更改'}`,
  loadPanel: '资源负荷',
  load: (l, write = LENGTHS) => `${l.resource}，${formatMinute(l.start)}，已分配 ${write.work(l.load)}，可用 ${write.work(l.available)}${l.over ? '，过度分配' : ''}`,
  quarter: quarterOf,
  groupDates: (start, end, dateOnly) => range(dateOnly ? dayOf(start) : formatMinute(start), dateOnly ? dayOf((end - 1) as Minute) : formatMinute(end)),
  resourceColumn: '资源',
  wbsColumn: 'WBS',
  predecessorColumn: '前置任务',
  durationColumn: '工期',
  notDuration: (text) => `“${text}”不是有效的工期，正确示例：“1天 4小时”`,
  notElapsed: (text) => `“${text}”是日历时间，此任务无法使用`,
  baselineColumn: (side, name) => `${name === undefined ? '' : `${name} `}${{ start: '开始', end: '结束', duration: '工期' }[side]}差异`,
  newTask: '新任务',
  branchLoading: '正在加载子任务',
  branchFailed: '无法加载子任务',
  notPredecessor: (item, text, problem) => `第 ${item} 项“${text}”：${problem === 'task' ? '没有该名称的任务' : problem === 'type' ? '类型不是 FS、SS、FF 或 SF' : '延隔时间无效，正确示例：“+1天”或“-4小时”'}`,
  unknownResource: (name) => `没有名为“${name}”的资源`,
  notUnits: (text) => `“${text}”不是有效的分配单位，正确示例：“50%”`,
  units: shared.units,
  elapsed: '日历',
  refused(r, name) {
    const names = (ids: readonly Parameters<typeof name>[0][]): string => ids.map((id) => `“${name(id)}”`).join('、');
    const why = (): string => {
      switch (r.kind) {
        case 'duplicate':
          return '该链接已存在';
        case 'self':
          return '任务不能链接到自身';
        case 'subtree':
          return '任务不能移到自己的子级中';
        case 'cycle':
          return `链接形成循环 ${[...(r.cycles[0]?.tasks ?? []), r.cycles[0]?.tasks[0]].filter((t) => t !== undefined).map(name).join(' > ')}`;
        case 'conflict':
          return `与${names(r.conflicts.map((c) => c.task))}冲突`;
        case 'end-before-start':
          return `${names(r.tasks)}的结束将早于开始`;
        case 'no-working-time':
          return `${names(r.tasks)}将没有工作时间`;
        case 'actual':
          return `${names(r.tasks)}已经开始或完成`;
      }
    };
    return `未保存：${why()}`;
  },
  readOnly: (name) => `“${name}”为只读`,
  cannotDrop: (name) => `“${name}”不能放在此处`,
  overlap: (task, resource, start, end) => `未保存：“${task}”在“${resource}”上会发生重叠，${range(formatMinute(start), formatMinute(end))}`,
  conflictTitle: '计划冲突',
  conflictText: (task, c, to) => `放在此处会使“${task}”违反限制条件（${constraintText(c.type, spaced(formatMinute(c.date)))}），并移到 ${formatMinute(to)}。`,
  conflictCancel: '取消',
  conflictRemove: (n) => (n === 1 ? '移除限制条件' : `移除 ${n} 个限制条件`),
  conflictMove: (n) => (n === 1 ? '将限制条件移到新日期' : `将 ${n} 个限制条件移到新日期`),
  editTask: (name) => `编辑“${name}”`,
  save: '保存',
  nameField: '名称',
  datesField: '日期',
  progressField: '进度（%）',
  constraintField: '限制条件',
  noConstraint: '无',
  constraintDate: '限制日期',
  secondConstraintField: '第二个限制条件',
  secondConstraintDate: '第二个限制日期',
  constraintName: (type) => constraintText(type, '指定日期'),
  editSaved: (name, n) => `已保存“${name}”${others(n)}`,
  generalSection: '常规',
  assignmentSection: '分配',
  linkSection: '依赖关系',
  calendarSection: '日历和限制条件',
  unitsField: '单位 (%)',
  workField: '工时',
  totalWork: '总工时',
  taskField: '任务',
  linkTypeField: '类型',
  lagField: '延隔时间',
  linkTypeName: (type) => LINKS[type],
  successorField: '后续任务',
  addAssignment: '添加资源',
  addPredecessor: '添加前置任务',
  addSuccessor: '添加后续任务',
  removeRow: (name) => `移除“${name}”`,
  calendarField: '日历',
  ownCalendarNone: '默认日历',
  calendarName: (key) => key,
  saveEffect: ({ dates, finish, moves, writes }) =>
    [dates && `保存后开始时间为 ${dates.start}，完成时间为 ${dates.end}。`, moves.length > 0 && `将移动 ${someOf(moves)}。`, finish && `项目完成时间从 ${finish.before} 变为 ${finish.after}。`, writes.length > 0 && `将更改 ${someOf(writes)} 的链接。`].filter(Boolean).join(''),
  notHours: (text) => `“${text}”不是有效的小时数，正确示例：“4”或“4小时 30分钟”`,
  planChange: (kind) => ({ added: '已添加', removed: '已移除', moved: '已移动', changed: '已更改' })[kind],
  planColumn: (column) => ({ change: '更改', before: '之前', after: '之后' })[column],
  planField: (field) =>
    ({ name: '名称', kind: '类型', parent: '摘要任务', dates: '日期', duration: '工期', segments: '分段', progress: '进度', constraint: '限制条件', secondConstraint: '第二个限制条件', calendar: '日历', deadline: '截止日期', manual: '手动排程', active: '启用', actualStart: '实际开始', actualEnd: '实际完成', remaining: '剩余工时', work: '工时', fixed: '固定值', projectKey: '项目', predecessors: '前置任务', assignments: '资源' })[field],
  planFlag: (on) => (on ? '是' : '否'),
  planRestored: (count, moved, left) => `${count ? `已恢复 ${count} 个任务` : '未恢复任何内容'}${others(moved)}${left ? `，${left} 项无法恢复` : ''}`,
  planLeft: ({ kind, task, other, fields }) =>
    ({
      link: `“${task}”：“${other}”已不存在，未恢复链接`,
      assignment: `“${task}”：“${other}”已不存在，未恢复分配`,
      parent: `“${task}”：“${other}”已不存在，因此没有摘要任务`,
      loop: `“${task}”：“${other}”是其子任务，未移入其中`,
      children: `“${task}”：仍有子任务保留，未移除`,
      locked: `“${task}”为只读`,
      schedule: `“${task}”：自动排程得出了其他值：${fields?.join('、')}`,
    })[kind],
  levelReason: (reason, task) =>
    `${task}：${{
      started: '已开始',
      pinned: '日期已固定',
      split: '已拆分',
      early: '开始时间早于平衡的时间范围',
      capacity: '在平衡的时间范围内任何位置都超出可用量',
      slack: '没有足够的时差移到空闲位置',
      schedule: '移到空闲位置会违反限制',
      range: '在平衡的时间范围内没有空闲位置',
      pushed: '现在的结束时间晚于平衡的时间范围',
    }[reason]}`,
  totals: '合计',
  total: (t) => `${t.label}，${t.from}${t.to ? ` 至 ${t.to}` : ''}${t.value && `：${t.value}`}${t.need ? ` / 需要 ${t.need}` : ''}${t.short ? `，缺 ${t.short}` : ''}`,
  totalFrom: '开始',
  totalTo: '结束',
  totalNeed: (label) => `${label}（需要）`,
  shownRange: '显示范围',
  shown: (from, to) => `${from} 至 ${to}`,
  zoomIn: '放大',
  zoomOut: '缩小',
  jumpTo: (name, from) => `转到 ${name}，${from}`,
  jumped: (name, from, to) => `${name}，${from} 至 ${to}，已显示`,
};

type View = Parameters<LanguagePack['scheduler']['view']>[0];
const VIEWS: Readonly<Record<View, string>> = {
  day: '日',
  week: '周',
  'week-agenda': '周列表',
  'month-list': '月列表',
  'day-timeline': '日时间线',
  month: '月',
  year: '年',
  agenda: '日程列表',
  grid: '表格',
  'resource-day': '资源（日）',
  'resource-week': '资源（周）',
  'resource-two-weeks': '资源（2 周）',
  'resource-month': '资源（月）',
  'resource-period': '资源（时段）',
  units: '资源列',
  'units-period': '按天的资源列',
  period: '时段',
};
/** The name of the range one step before or after the one a view shows. */
const step = (word: '上' | '下', view: View, days: number): string => {
  const side = word === '上' ? '前' : '后';
  if (view === 'agenda') return `${side} ${days} 天`;
  if (view === 'resource-two-weeks') return `${side} 2 周`;
  return `${word}${view === 'units' || view.endsWith('day') ? '一天' : view === 'grid' || view === 'month-list' || view.endsWith('month') ? '个月' : view === 'year' ? '一年' : view.endsWith('period') ? '一时段' : '一周'}`;
};
const nth = (n: number): string => (n === -1 ? '最后一个' : n < 0 ? `倒数第 ${-n} 个` : `第 ${n} 个`);
const SHIFT = '，同时按住 Shift 键可更改结束时间';
const EVENT_KEYS = '按 F2 键编辑，按 Delete 键删除。';
const place = (resource: string | undefined): string => (resource === undefined ? '' : `${resource}，`);

const scheduler: LanguagePack['scheduler'] = {
  scheduler: '日程安排',
  viewGroup: '视图',
  groups: '分组',
  readOnlyGroup: '只读',
  readOnly: (title) => `“${title}”为只读`,
  cannotDrop: (title) => `“${title}”不能放在此处`,
  repeating: (title) => `“${title}”是重复日程，请在日历视图中更改时间`,
  today: '今天',
  view: (view) => VIEWS[view],
  previous: (view, days) => step('上', view, days),
  next: (view, days) => step('下', view, days),
  weeks: (count, part) => (part === 'previous' ? `上 ${count} 周` : part === 'next' ? `下 ${count} 周` : `${count} 周`),
  weeksEdge: (side, count, title, when) => `已到 ${count} 周视图的${side === 'start' ? '开头' : '末尾'}。${title}，${when}`,
  viewShown: (view, title) => `${VIEWS[view]}视图，${title}`,
  help(layout, snap, create) {
    const slot = (arrows: string): string => `在日程上按 Escape 键转到其时间段，在时间段上${arrows}${create ? '，按 Enter 键新建日程' : ''}，按 E 键或 Shift+E 键转到下一个或上一个日程。`;
    const pick = (moves: string): string => `按空格键选择日程，按 Enter 键开始移动：${moves}。${EVENT_KEYS}`;
    switch (layout) {
      case 'time':
        return `按方向键在日程之间移动，可跨天并进入全天行。按空格键选择日程，按 Enter 键开始移动。${EVENT_KEYS}${slot(`按方向键每次移动 ${snap} 分钟或一天`)}`;
      case 'month':
        return `按方向键在日期之间移动，或在日程之间跨天移动；按 Home 键和 End 键转到当天的第一个和最后一个日程。按空格键选择日程，按 Enter 键开始移动，移动时按 Shift+方向键更改结束时间。${EVENT_KEYS}在日程上按 Escape 键转到其日期，在日期上按 E 键或 Shift+E 键转到下一个或上一个日程${create ? '，按 Enter 键新建日程' : ''}。`;
      case 'year':
        return '按方向键在日期之间移动，按 Page Up 键和 Page Down 键在月份之间移动。在日期上按 Enter 键或空格键列出当天的日程。';
      case 'timeline':
        return `按向左键和向右键在同一资源的日程之间移动，按向上键和向下键转到其他资源中最近的日程。${pick('按向左键和向右键移动时间，同时按住 Shift 键可更改结束时间，按向上键和向下键移到其他资源')}${slot('按方向键每次移动一格或一个资源')}`;
      case 'units':
        return `按向上键和向下键在同一资源的日程之间移动并进入全天行，按向左键和向右键转到其他资源中最近的日程。${pick(`按向上键和向下键每次移动 ${snap} 分钟，同时按住 Shift 键可更改结束时间，按向左键和向右键移到其他资源`)}${slot(`按向上键和向下键每次移动 ${snap} 分钟，按向左键和向右键转到其他资源`)}`;
      case 'units-period':
        return `每列是某一天的一个资源。按向上键和向下键在同一列的日程之间移动并进入全天行，按向左键和向右键转到其他列中最近的日程，同时按住 Ctrl 键或 Cmd 键可转到下一天或下一个资源的同一列。${pick(`按向上键和向下键每次移动 ${snap} 分钟，同时按住 Shift 键可更改结束时间，按向左键和向右键移到其他列`)}${slot(`按向上键和向下键每次移动 ${snap} 分钟，按向左键和向右键转到其他列`)}`;
      case 'day-timeline':
        return `按向左键和向右键在同一天的日程之间移动，按向上键和向下键转到其他日期中最近的日程。${pick(`按向左键和向右键每次移动 ${snap} 分钟，同时按住 Shift 键可更改结束时间，按向上键和向下键每次移动一天`)}${slot(`按向左键和向右键每次移动 ${snap} 分钟，按向上键和向下键每次移动一天`)}`;
      case 'agenda':
        return '按向上键和向下键在日程之间移动。按空格键选择日程，按 Enter 键或 F2 键编辑，按 Delete 键删除。';
    }
  },
  time: '时间',
  times: '时间',
  allDay: '全天',
  period: range,
  allDayPeriod: (days) => `${days}，全天`,
  selected: '已选择',
  slot: (when, resource) => `时间段，${place(resource)}${when}`,
  total: (when, total) => `${when}，总计 ${total}`,
  folded: (resource, collapsed, count) => `${collapsed ? '已折叠' : '已展开'}“${resource}”，${count} 个资源`,
  foldKeys: '按减号键折叠该行的分组，按加号键展开。',
  more: (count) => `另外 ${count} 项`,
  moreEvents: (count, when) => `另外 ${count} 个日程，${when}`,
  moreOnDay: (count, day) => `${day}另外 ${count} 个日程`,
  yearDay: (day, count) => `${day}，${count} 个日程`,
  monthListKeys: '方向键选择日期，Home 和 End 选择该周的第一天和最后一天，Page Up 和 Page Down 选择其他月份的同一天。Enter 转到当天的日程，Esc 返回。',
  monthScrollKeys: 'Page Up 和 Page Down 转到其他月份的同一天。各周会一直延续下去。',
  noEvents: '没有日程',
  until: (when) => `至 ${when}`,
  continues: (day, before, after) => `${day}部分，${before && after ? '从前一天延续并持续到后一天' : before ? '从前一天延续' : '持续到后一天'}`,
  ends: (day) => `${day}结束`,
  unassigned: '未分配',
  resource: '资源',
  repeats(r) {
    if (!r) return '重复';
    const [one, many] = ({ YEARLY: ['每年', '年'], MONTHLY: ['每月', '个月'], WEEKLY: ['每周', '周'], DAILY: ['每天', '天'], HOURLY: ['每小时', '小时'], MINUTELY: ['每分钟', '分钟'] } as const)[r.freq];
    return `${[
      r.interval === 1 ? one : `每 ${r.interval} ${many}`,
      r.days.map((d) => (d.nth === undefined ? d.name : `${nth(d.nth)}${d.name}`)).join('、'),
      r.monthDays.length ? r.monthDays.map((d) => (d < 0 ? (d === -1 ? '月末最后一天' : `月末倒数第 ${-d} 天`) : `${d} 日`)).join('、') : '',
    ]
      .filter(Boolean)
      .join(' ')}重复${r.count !== undefined ? `，共 ${r.count} 次` : r.until !== undefined ? `，直到 ${r.until}` : ''}`;
  },
  newEvent: '新建日程',
  keys(k) {
    const shift = k.resize ? SHIFT : '';
    const sideways = '按向左键和向右键';
    const upright = '按向上键和向下键';
    if (k.units) {
      const across = k.rows ? `${sideways}${k.columns ? '移到下一列，同时按住 Ctrl 键或 Cmd 键可移到下一天或下一个资源的同一列' : '移到其他资源'}` : '';
      if (k.layout !== 'time') return across || '无法用方向键移动';
      return `${upright}每次移动 ${k.snap} 分钟${shift}${across ? `，${across}` : ''}`;
    }
    if (k.days) return k.layout === 'time' ? `${sideways}每次移动 ${k.snap} 分钟${shift}，${upright}每次移动一天` : `按方向键每次移动一天${shift}`;
    if (k.lane) return `${sideways}每次移动${k.layout === 'time' ? ` ${k.snap} 分钟` : '一天'}${shift}${k.rows ? `，${upright}移到其他资源` : ''}`;
    if (k.layout === 'time') return `${upright}每次移动 ${k.snap} 分钟${shift}，${sideways}每次移动一天`;
    return k.layout === 'month' ? `按方向键每次移动一天或一周${shift}` : `${sideways}每次移动一天${shift}`;
  },
  moving: (title, keys) => `正在移动“${title}”。${keys}。按 Enter 键放下，按 Escape 键取消。`,
  creating: (when, keys, resource) => `新建日程，${place(resource)}${when}。${keys}。按 Enter 键创建，按 Escape 键取消。`,
  edge: (side, view, title, when) => `已到${VIEWS[view]}视图的${side === 'start' ? '开头' : '末尾'}。${title}，${when}`,
  createCancelled: '已取消创建',
  moveCancelled: '已取消移动',
  keepsResources: (title) => `“${title}”是重复日程，因此保留其资源`,
  created: (when, resource, denied) => `已创建日程，${place(resource)}${when}${denied === undefined ? '' : `，未分配给“${denied}”`}`,
  moved: (title, when, resource) => `已移动“${title}”：${place(resource)}${when}`,
  copied: (count) => `已复制 ${count} 个日程`,
  pasted: (count) => `已粘贴 ${count} 个日程`,
  pasteNothing: '没有可粘贴的日程',
  group: (title, count) => `${title}及另外 ${count} 项`,
  notMoved: (title, resource) => `未移动：“${title}”不能移到“${resource}”`,
  overlap: (title, resource, when) => `未移动：“${title}”在“${resource}”上会发生重叠，${when}`,
  blocked: (when) => `不可用：${when} 已被锁定`,
  refused: (title) => `未保存：对“${title}”的更改被拒绝`,
  recurring: (action) => (action === 'edit' ? '编辑重复日程' : '删除重复日程'),
  scopePrompt: (action, title) => (action === 'edit' ? `将对“${title}”的更改应用于：` : `删除“${title}”的范围：`),
  scope: (scope) => ({ this: '仅此日程', following: '此日程及后续日程', all: '所有日程' })[scope],
  scopeRefused: (label) => `无法应用“${label}”：重复规则无法表示此移动，例如将第二个星期二推后一天。请选择其他选项或取消。`,
  rdateRefused: (label) => `无法应用“${label}”：该系列还在额外添加的日期重复，此选项无法更改这些日期。请选择其他选项或取消。`,
  exceptionsLost: (label, n) => `应用“${label}”会删除 ${n} 个单独修改过且不在新规则中的日程。要继续，请再次选择。`,
  editEvent: (title) => `编辑“${title}”`,
  saved: (title) => `已保存“${title}”`,
  deleted: (title) => `已删除“${title}”`,
  delete: '删除',
  cancel: '取消',
  save: '保存',
  loading: '正在加载日程…',
  loadError: (message) => `无法加载日程：${message}`,
  retry: '重试',
  titleField: '标题',
  startField: '开始',
  endField: '结束',
  dateField: '日期',
  timeField: '时间',
  allDayField: '全天',
  resourceField: '资源',
  memberField: '日历',
  recurrenceField: '重复规则',
  buffers: (before, after) => [before && `前 ${before} 分钟`, after && `后 ${after} 分钟`].filter(Boolean).join('，'),
  bufferBeforeField: '前置缓冲（分钟）',
  bufferAfterField: '后置缓冲（分钟）',
  zoneField: '时区',
  links: (before, after) => [before.length ? `前置日程：${before.join('、')}` : '', after.length ? `后续日程：${after.join('、')}` : ''].filter(Boolean).join('，'),
  linkKeys: '在日程上按 L 键将其链接到其他日程，按 K 键选择下一个链接。',
  linkMode: (source) => `正在从“${source}”创建链接。按向上键和向下键选择后续日程，按 Page Up 键和 Page Down 键选择其他行的日程，按向左键和向右键更改类型，按 Enter 键保存，按 Escape 键取消。`,
  linkAt: (a, b, t) => `从“${a}”到“${b}”，${LINKS[t]}`,
  linkRefused: (why, a, b, circle) =>
    `未链接：${why === 'self' ? '日程不能链接到自身' : why === 'duplicate' ? `从“${a}”到“${b}”的链接已存在` : why === 'cycle' ? `链接会形成循环：${circle.join('、')}` : `“${a}”不能链接到“${b}”`}`,
  linkCancelled: '已取消链接',
  linked: (a, b, t) => `已将“${a}”链接到“${b}”，${LINKS[t]}`,
  linkSelected: (a, b, t) => `从“${a}”到“${b}”的链接，${LINKS[t]}。按 Delete 键删除，按 Escape 键取消选择。`,
  unlinked: (n, a, b, t) => (n > 1 ? `已删除 ${n} 个链接` : `已删除从“${a}”到“${b}”的链接，${LINKS[t]}`),
  unlink: '删除链接',
};

const kanban: LanguagePack['kanban'] = {
  board: '看板',
  help: (editable, related) =>
    `按空格键拿起卡片或所选卡片，按方向键移动，按空格键放下，按 Escape 键取消。按 Control+空格键选择。${editable ? '按 Enter 键编辑卡片。' : ''}${related ? '按 R 键转到下一张相关卡片，按 Shift+R 键转到上一张。' : ''}`,
  selected: '已选择',
  dropPosition: '放置位置',
  card: '卡片',
  wip: (state, inLane) => `${inLane ? '泳道中' : ''}${{ at: '已达上限', over: '超出上限', blocked: '禁止移入' }[state]}`,
  column: (label, count, limit, state) => `${label}，${count} 张卡片${limit === null ? '' : `，上限 ${limit} 张`}${state && `，${state}`}`,
  lane: (label, count) => `${label}，${count} 张卡片`,
  toggleColumn: (collapsed, label) => `${collapsed ? '展开' : '折叠'}列“${label}”`,
  toggleLane: (collapsed, label) => `${collapsed ? '展开' : '折叠'}泳道“${label}”`,
  cell: (name, shown, count, limit, state) => `${name}，${shown < count ? `显示 ${shown} 张，共 ${count} 张卡片` : `${count} 张卡片`}${limit === null ? '' : `，上限 ${limit} 张`}${state && `，${state}`}`,
  position: (name, index, of) => `${name}，第 ${index} 位，共 ${of} 位。`,
  refused(r, where) {
    switch (r.kind) {
      case 'wip':
        return `“${where}”最多允许 ${r.limit} 张卡片，移动后将有 ${r.count} 张。`;
      case 'unknown-column':
        return `“${String(r.column)}”不是可以移入卡片的列。`;
      case 'unknown-lane':
        return `“${String(r.lane)}”不是可以移入卡片的泳道。`;
      case 'unknown-card':
        return '移动的卡片已不存在。';
      case 'stale':
        return '移动期间看板发生了更改。请重试。';
      case 'not-allowed':
        return '此卡片不能放在此处。';
    }
  },
  dropBlocked: (why) => `无法放在此处。${why}`,
  readOnly: (name) => `“${name}”为只读`,
  cards: (count) => `${count} 张卡片`,
  pickedUp: (name, position) => `已拿起 ${name}。${position}按方向键移动，按空格键放下，按 Escape 键取消。`,
  dropped: (name, position) => `已放下 ${name}：${position}`,
  notMoved: (name, position) => `${name} 未移动：仍在 ${position}`,
  cannotMove: (name, why) => `无法移动 ${name}。${why}`,
  writeFailed: reason,
  moveCancelled: '已取消移动。',
  sorted: '看板已排序：卡片在单元格内保持排序顺序。',
  history,
  selection: (selected, count) => `${selected ? '已选择' : '已取消选择'}，共选择 ${count} 项。`,
  editCard: (name) => `编辑“${name}”`,
  related: (count) => `${count} 张相关卡片`,
  relatedCard: (index, of) => `第 ${index} 张相关卡片，共 ${of} 张。`,
  noRelated: '没有显示的相关卡片。',
  addRelation: '添加相关卡片',
  relation: (name, kind) => (kind === undefined ? name : `${name}（${kind}）`),
  missingCard: (id) => `缺失的卡片 ${String(id)}`,
  removeRelation: (relation) => `移除“${relation}”`,
  relationChanged: (added, relation) => `${added ? '已添加' : '已移除'}“${relation}”。`,
  editDiscarded: '已放弃编辑：卡片已被移除。',
  overdue: '已逾期',
  cancel: '取消',
  save: '保存',
  columnKeys: '按 Control+Shift+向左键或向右键移动列，按 F2 键重命名。',
  columnName: (label) => `列“${label}”的名称`,
  columnMoved: (label, position, count) => `已移动列“${label}”，第 ${position} 列，共 ${count} 列`,
  columnNotMoved: (label, position, count) => `列“${label}”未移动，第 ${position} 列，共 ${count} 列`,
  columnRenamed: (from, to) => `已将列“${from}”重命名为“${to}”`,
  columnRefused: (label, why) => why || `列“${label}”不能这样更改`,
};

const PRESETS = { day: '日', week: '周', month: '月', quarter: '季度' } as const;
const STEPS = { day: '一天', week: '一周', month: '个月', quarter: '个季度' } as const;
const hours = (minutes: number): string => `${Math.round((minutes / 60) * 10) / 10} 小时`;

const timelineView: LanguagePack['timelineView'] = {
  timeline: '时间线',
  lane: '泳道',
  none: '无',
  today: '今天',
  previous: (preset) => `上${STEPS[preset]}`,
  next: (preset) => `下${STEPS[preset]}`,
  preset: (preset) => PRESETS[preset],
  presets: '时间单位',
  item: (title, when, lane) => `${title}，${when}，${lane}`,
  selected: '已选择',
  predecessors: (titles) => `前置项目：${titles.join('、')}`,
  untitled: '无标题',
  more: (count, lane, when) => `另外 ${count} 项，${lane}，${when}`,
  periods: '时段',
  period: (name, when) => `${name}，${when}`,
  keys: '按方向键在各项之间移动，按 Home 键和 End 键转到泳道或列表的第一项和最后一项，按 Page Up 键和 Page Down 键翻页。按空格键选择一项，按 Enter 键开始移动，按 F2 键编辑日期和泳道。',
  moving: (title, periods) =>
    `正在移动“${title}”。按向左键和向右键移动，同时按住 Shift 键更改结束，同时按住 Alt 键更改开始。按向上键和向下键更改泳道${periods ? '，在最上方的泳道按向上键转到时段' : ''}。按 Enter 键放下，按 Escape 键取消。`,
  edge: (side, preset, title, when) => `已到${PRESETS[preset]}视图的${side === 'start' ? '开头' : '末尾'}。${title}，${when}`,
  endUnchanged: (title, when) => `结束未更改：${title}，${when}`,
  startUnchanged: (title, when) => `开始未更改：${title}，${when}`,
  undated: '无日期',
  moveCancelled: '已取消移动',
  moved: (title, when, to) => `已移动：${title}，${when}，${to}`,
  notMoved: (title, to) => `未移动：“${title}”不能移到“${to}”`,
  readOnly: (title) => `“${title}”为只读`,
  cannotDrop: (title) => `“${title}”不能放在此处`,
  unschedule: '移除日期',
  unscheduled: (title) => `已移动：“${title}”已无日期`,
  cannotClear: (title) => `未移动：“${title}”的日期无法清除`,
  refused: (title, to) => `未移动：将“${title}”移到“${to}”被拒绝`,
  ambiguousTime,
  overlap: (title, lane, when) => `未移动：“${title}”在“${lane}”上会发生重叠，${when}`,
  load: (lane, when, load, available, over) => `${lane}，${when}，已分配 ${hours(load)}，可用 ${hours(available)}${over ? '，过度分配' : ''}`,
  sum: (lane, when, sum) => `${lane}，${when}，总计 ${sum}`,
  overCount: (lane, count) => `“${lane}”有 ${count} 个过度分配的单元格`,
  assigned: (when) => `分配时间 ${when}`,
  editItem: (title) => `编辑“${title}”`,
  dateField: '日期',
  timeField: '时间',
  save: '保存',
  cancel: '取消',
  loading: '正在加载项目…',
  loadError: (message) => `无法加载项目：${message}`,
  retry: '重试',
};

const workCalendar: LanguagePack['workCalendar'] = {
  week: '每周工作时间',
  exceptions: '节假日和例外',
  ranges: '日期范围的工作时间',
  dayOff: '休息',
  add: '添加时间段',
  remove: '移除',
  edit: '编辑',
  set: '应用',
  cancel: '取消',
  start: '开始',
  end: '结束',
  from: '第一天',
  to: '最后一天',
  name: '名称',
  also: '同时应用于',
  addException: '添加例外',
  addRange: '添加日期范围',
  working: '工作日',
  year: '年份',
  total: (count) => `${count} 小时`,
  action: (verb, what) => `${verb}“${what}”`,
  incomplete: '请输入开始和结束时间。',
  incompleteDate: '请输入第一天和最后一天。',
  emptyHours: '开始和结束相同。',
  overnight: (start, midnight, end) => `时间跨越午夜。请在当天输入 ${range(start, midnight)}，在第二天输入 ${range(midnight, end)}。`,
  overlapHours: '与当天的其他时间段重叠。',
  overlap: (what) => `与“${what}”重叠。`,
  backwards: '最后一天早于第一天。',
  tooLong: '超过一年。请使用日期范围的工作时间。',
  tooLongRange: '超过一百年。',
  pending: '请先应用或取消此项。',
  noWork: '此日历没有工作时间，因此无法安排任务。',
  yearly: '每年',
  untilYear: '截止年份',
  writes: (years, days) => `将在 ${years} 年中每年写入一次，共 ${days} 天。`,
  removeYearly: '从所有年份中移除',
  badYear: '请输入从第一天所在年份到 9999 之间的年份。',
};

/** The one mark a view of the kit sets itself. Any other, and every kind, is the app's own text. */
const mark = (name: string): string => (name === 'critical' ? '关键' : name);

/** What the graph waits for a press on. */
const PRESS = {
  connect: '请点按要连接到的节点',
  parent: '请点按新的父节点，点按空白处则没有父节点',
  end: '请点按此端要连接的节点',
  move: '请点按节点要移到的位置',
  resize: '请点按此边要移到的位置',
} as const;
/** The sides nodes line up at. */
const SIDE = { left: '左边缘', center: '水平中心', right: '右边缘', top: '上边缘', middle: '垂直中心', bottom: '下边缘' } as const;

/** The edges that went along with the nodes of an edit. */
const links = (edges: number): string => (edges ? `，${edges} 个链接` : '');
const graph: LanguagePack['graph'] = {
  graph: '关系图',
  help: '按方向键转到该方向上最近的节点，按 Home 键和 End 键转到第一个和最后一个节点。按 ] 键和 [ 键转到传出链接和传入链接；在链接上，按 Enter 键转到另一端，按 Escape 键返回。按加号键和减号键缩放。在节点上按 L 键开始连接：按方向键选择目标，按 K 键选择类型，按 Enter 键连接，按 Escape 键取消。在链接上，按 K 键更改类型，按 Delete 键删除，如有编辑器，按 F2 键打开。在可移动的节点上按 Enter 键开始移动：按方向键移动，按 Enter 键保存，按 Escape 键取消。在可调整大小的节点上按 R 键，以同样方式调整大小。在节点上，如有编辑器，按 F2 键打开；如可添加节点，按 N 键添加。按空格键选择或取消选择节点，按 Shift+空格键选择从上一个节点开始的连续节点；在分组节点上，按空格键折叠或展开，按 Control+空格键选择。如可框选节点，按 Control+A 键选择所有节点，按 Escape 键清除选择。移动一个已选择的节点时，所有已选择的节点会一起移动。在节点上按 Control+Enter 键在应用中打开。在节点上按 P 键选择其父节点：按方向键选择，按 Enter 键保存，按 Delete 键移除父节点，按 Escape 键取消。',
  zoom: (level) => `缩放 ${level}`,
  edge: (source, target, kind, marks = []) => `从“${source}”到“${target}”${[...(kind === undefined ? [] : [kind]), ...marks.map(mark)].map((m) => `，${m}`).join('')}`,
  portHelp: '连接过程中，按 O 键选择所到达节点或起始节点的端口。',
  port: (node, port) => `${node}，${port}`,
  connectFrom: (source) => `正在从“${source}”连接`,
  connectCancelled: '已取消连接',
  saved: (edge) => `已保存：${edge}`,
  deleted: (edge) => `已删除：${edge}`,
  deletedMerged: (edge, more, drawn) => `已删除：${edge}，另有 ${more} 个仍显示为：${drawn}`,
  refused: (refusal, edge) =>
    `未保存，${refusal ? { self: '节点不能链接到自身', duplicate: '该链接已存在', cycle: '链接会形成循环', 'read-only': '链接为只读' }[refusal.kind] : '更改被拒绝'}：${edge}`,
  save: '保存',
  remove: '删除',
  cancel: '取消',
  moving: (node, x, y) => `正在移动 ${node}，${x}，${y}`,
  moved: (node, x, y) => `已将 ${node} 移到 ${x}，${y}`,
  nodes: (count) => `${count} 个节点`,
  moveCancelled: '已取消移动',
  collapsed: (group, hidden) => `已折叠“${group}”，内有 ${hidden} 个节点`,
  expanded: (group) => `已展开“${group}”`,
  grouping: (node) => `正在为“${node}”选择父节点`,
  inGroup: (node, group) => (group === undefined ? `“${node}”无父节点` : `“${node}”位于“${group}”内`),
  groupCancelled: '已取消更改父节点',
  parentReadOnly: (group) => `未保存，此处的分组为只读：${group}`,
  resizing: (node, width, height) => `正在调整“${node}”的大小，宽 ${width}，高 ${height}`,
  resized: (node, width, height) => `已将“${node}”的大小调整为宽 ${width}，高 ${height}`,
  resizeCancelled: '已取消调整大小',
  edited: (node) => `已保存“${node}”`,
  add: '添加节点',
  added: (label) => `已添加“${label}”`,
  table: '数据表',
  node: '节点',
  values: '值',
  incoming: '传入链接',
  outgoing: '传出链接',
  end: (e) => {
    const more = [e.port, e.kind, ...e.marks.map(mark), e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name}（${more.join('，')}）` : e.name;
  },
  links: (incoming, outgoing) => [incoming.length ? `传入链接：${incoming.join('、')}。` : '', outgoing.length ? `传出链接：${outgoing.join('、')}。` : ''].filter(Boolean).join(''),
  readOnly: (node) => `“${node}”为只读`,
  selected: '已选择',
  selection: (selected, count) => `${selected ? '已选择' : '已取消选择'}，共选择 ${count} 项。`,
  historyHelp: '按 Control+Z 键撤销，再加 Shift 键重做。',
  removalHelp: '在节点上按 Delete 键删除该节点及其链接；如果该节点已选择，则删除所有已选择的节点。',
  clipboardHelp: '按 Control+C 键复制节点或已选择的节点，按 Control+V 键粘贴，按 Control+D 键创建副本。在可删除节点时，按 Control+X 键剪切。',
  history,
  removed: (node, edges) => `已删除：${node}${links(edges)}`,
  copied: (node) => `已复制：${node}`,
  pasted: (node, edges) => `已粘贴：${node}${links(edges)}`,
  pasteNothing: '没有可粘贴的节点',
  reconnectHelp: '在链接上，按 S 键移动起点，按 T 键移动终点：按方向键选择节点，按 Enter 键保存，按 Escape 键取消。',
  reconnecting: (edge, end) => `正在移动${end === 'source' ? '起点' : '终点'}：${edge}`,
  cannotConnect: (edge) => `无法连接：${edge}`,
  snapHelp: '移动节点时，按 Alt 键加方向键每次移动一个像素。按 A 键对齐或均匀分布所选节点。',
  lined: (side, node) => `${SIDE[side]}与 ${node} 对齐`,
  align: '对齐节点',
  alignTo: (side) => `按${SIDE[side]}对齐`,
  distribute: (axis) => `${axis === 'x' ? '水平' : '垂直'}均匀分布`,
  aligned: (nodes, side) => `已按${SIDE[side]}对齐：${nodes}`,
  distributed: (nodes, axis) => `已${axis === 'x' ? '水平' : '垂直'}均匀分布：${nodes}`,
  alignFew: '请选择两个或更多可移动的节点',
  nodeToolbarHelp: '在所选节点上按 Tab 键转到其操作。选择“连接”或“移动”后，点按目标或按 Enter 键完成，按 Escape 键取消。',
  nodeToolbar: (node) => `${node} 的操作`,
  connectNode: '连接',
  moveNode: '移动',
  parentNode: '更改父节点',
  duplicateNode: '复制一份',
  selectMore: '选择更多',
  pressTarget: (kind) => PRESS[kind],
  insertHelp: '在连接上按 N 键可在其中插入节点。',
  insertNode: (edge) => `在 ${edge} 中插入节点`,
  insertKind: '到下一个节点的连接类型',
  inserted: (node, source, target) => `已在 ${source} 和 ${target} 之间插入 ${node}`,
  arranging: '正在排列关系图…',
  arranged: '关系图已排列完成',
  arrangeFailed: (error) => `无法排列关系图：${reason(error)}`,
  retry: '重试',
};

const pert: LanguagePack['pert'] = {
  duration: (work, day = 480, units = shared.units) => formatWorkDuration(work, day, units),
  values: (t) => {
    const kind = t.kind === 'summary' ? '摘要任务，' : t.kind === 'milestone' ? '里程碑，' : '';
    if (t.start === undefined && t.end === undefined) return `${kind}未排期`;
    if (t.end === undefined) return `${kind}开始 ${t.start}，无结束日期`;
    if (t.start === undefined) return `${kind}结束 ${t.end}，无开始日期`;
    const dates = t.kind === 'milestone' ? t.start : `开始 ${t.start}，结束 ${t.end}，工期 ${t.duration}`;
    return `${kind}${dates}，${t.scheduled ? `总浮动时间 ${t.totalSlack}，自由浮动时间 ${t.freeSlack}${t.critical ? '，关键' : ''}` : '未排期'}`;
  },
  type: '类型',
  lag: '延隔时间',
  notLag: '请输入工作时长，例如“1天 4小时”；如需提前，请输入“-2小时”',
  units: shared.units,
  elapsed: gantt.elapsed,
};

const values = (count: number, first: string, last: string, low: string, high: string): string => `${count} 个值，首个 ${first}，末个 ${last}，最低 ${low}，最高 ${high}`;
const all = (counts: readonly { readonly series: string; readonly count: number }[]): string => counts.map(({ series, count }) => `${series} ${count}`).join('、');
const brushed = (point: string, from: string, to: string): string => `${point}。已选择 ${range(from, to)}`;

const chart: LanguagePack['chart'] = {
  chart: '图表',
  summary: (name, count, from, to) => `${name}，${count} 个值，${range(from, to)}`,
  empty: (name) => `${name}，无值`,
  changes: (name, from, to, counts) => `${name}，${range(from, to)}，期末 ${all(counts)}`,
  totals: (name, from, to, counts) => `${name}，${range(from, to)}，总计 ${all(counts)}`,
  durations: (name, count, bin, to) => `${name}，${count} 个值，区间宽度 ${bin}，最大 ${to}`,
  series: (key) => key,
  today: (when) => `今天：${when}`,
  area: (label, from, to) => `${label}：${range(from, to)}`,
  marked: (summary, parts) => [summary, ...parts].join('。'),
  ranges: '坐标轴范围',
  cell: (date, value) => `${date}：${value ?? '无值'}`,
  noValue: '无值',
  level: range,
  zoom: '显示范围',
  shown: range,
  table: '数据表',
  time: '时间',
  duration: '时长',
  value: '值',
  span: range,
  point: (when, points) => [when, points.map(({ series, value }) => `${series} ${value}`).join('，')].filter(Boolean).join('：'),
  brushed,
  trend: values,
};

const plot: LanguagePack['plot'] = {
  plot: '图表',
  summary: (name, parts) => [name, ...parts].join('。'),
  empty: (name) => `${name}，无值`,
  emptyText: '暂无数据',
  loading: (name) => `${name}，正在加载`,
  loadingText: '正在加载…',
  table: '数据表',
  category: '类别',
  series: (n) => `系列 ${n}`,
  part: (series, head) => `${series}：${head}`,
  point: (series, label, points) => `${label}，${series}：${points.join('，')}`,
  noValue: '无值',
  zoom: (axis) => (axis === undefined ? '显示范围' : `“${axis}”的显示范围`),
  shown: range,
  brushed,
};

/** A series' part of the image's name: what it has, or that it has nothing. */
const described = (series: string, count: number, text: string): string => `${series}：${count === 0 ? '无值' : text}`;
const describeLine = (series: string, count: number, first: string, last: string, low: string, high: string): string => described(series, count, values(count, first, last, low, high));
/** The texts of a color map's legend. */
const steps = { step: range, below: (high: string) => `低于 ${high}`, above: (low: string) => `${low} 及以上` };

const plotParts: LanguagePack['plotParts'] = {
  bar: { ...steps, describe: describeLine, start: '开始', end: '结束', range },
  boxPlot: {
    describe: (series, count, lowest, highest) => described(series, count, `${count} 个箱体，中位数 ${count === 1 ? lowest : range(lowest, highest)}`),
    low: '下限',
    q1: '第一四分位数',
    median: '中位数',
    q3: '第三四分位数',
    high: '上限',
    outliers: '离群值',
    outliersOf: (series) => `${series}：离群值`,
    say: ({ low, q1, median, q3, high, outliers }) =>
      `中位数 ${median}，箱体 ${range(q1, q3)}，须线 ${range(low, high)}${outliers.length === 0 ? '' : outliers.length > 5 ? `，${outliers.length} 个离群值` : `，离群值 ${outliers.join('、')}`}`,
  },
  bullet: {
    describe: (series, count, reached) => described(series, count, `${count} 个值，${reached} 个达到目标`),
    value: '值',
    target: '目标',
    say: (value, target) => (target === null ? value : `${value}，目标 ${target}`),
  },
  candlestick: {
    start: '开始',
    max: '最高',
    min: '最低',
    end: '结束',
    value: (head, text) => `${head} ${text}`,
    rise: (series) => `${series}，上涨`,
    fall: (series) => `${series}，下跌`,
    describe: (series, count, first, last, low, high) => described(series, count, `${count} 根蜡烛线，首个开始 ${first}，末个结束 ${last}，最低 ${low}，最高 ${high}`),
  },
  drill: {
    path: '层级',
    name: (plot, labels) => [plot, ...labels].join('，'),
    opened: (label, level) => `${label}，第 ${level} 层`,
    opens: (point) => `${point}。按 Enter 键打开下一层`,
    failed: (label, error) => `无法加载“${label}”：${reason(error)}`,
    retry: '重试',
  },
  errorBars: {
    value: '值',
    low: '下限',
    high: '上限',
    say: (point, low, high) => `${point}${low !== null && high !== null ? `，${range(low, high)}` : low !== null ? `，下限 ${low}` : high !== null ? `，上限 ${high}` : ''}`,
  },
  funnel: { describe: (series, count, first, last) => described(series, count, `${count} 个阶段，首个 ${first}，末个 ${last}`), share: '占首个阶段的百分比' },
  gauge: {
    measure: '项目',
    value: '值',
    min: '最小值',
    max: '最大值',
    valueText: (value, side, min, max) => (side < 0 ? `${value}，低于最小值 ${min}` : side > 0 ? `${value}，高于最大值 ${max}` : value),
    describe: (series, value, min, max) => `${series}：${value}，范围 ${range(min, max)}`,
  },
  heatmap: {
    ...steps,
    describe: (series, cells, count, low, high) => `${series}：${cells} 个单元格，${count === 0 ? '无值' : `${count} 个有值，最低 ${low}，最高 ${high}`}`,
    cell: (x, y) => `${y}，${x}`,
  },
  histogram: {
    describe: (series, all, bins, from, to, most) => described(series, all, `${range(from, to)} 的 ${bins} 个区间中共 ${all} 个值，最多的区间为 ${range(most.from, most.to)}：${most.count}`),
    range: (from, to) => `${from} 至不足 ${to}`,
    bin: '范围',
  },
  line: { describe: describeLine },
  pie: { describe: (series, count, total, largest, share) => described(series, count, `${count} 个扇区，总计 ${total}，最大扇区 ${largest}，占 ${share}`), share: '占比' },
  radar: { describe: (series, count, metric, value, max) => described(series, count, `${count} 个指标，最高指标 ${metric}，值 ${value}，满值 ${max}`) },
  radial: { describe: describeLine },
  rangeArea: { describe: (series, count, low, high) => described(series, count, `${count} 个范围，最低 ${low}，最高 ${high}`), low: '下限', high: '上限', range },
  sankey: {
    describe: (series, nodes, links, total) => `${series}：${nodes} 个节点，${links} 个链接，总流量 ${total}`,
    link: (source, target) => `从“${source}”到“${target}”`,
    flows: (incoming, outgoing) => `流入 ${incoming}，流出 ${outgoing}`,
    label: (name, value) => `${name} ${value}`,
    nodeTable: (series) => `${series}：节点`,
    linkTable: (series) => `${series}：链接`,
    node: '节点',
    incoming: '流入',
    outgoing: '流出',
    source: '来源',
    target: '目标',
  },
  scatter: {
    ...steps,
    describe: (series, count, xLow, xHigh, yLow, yHigh) => (count === 0 ? `${series}：无数据点` : `${series}：${count} 个数据点，x ${range(xLow, xHigh)}，y ${range(yLow, yHigh)}`),
    x: 'X',
    y: 'Y',
    z: '大小',
    color: '颜色值',
    point: (series, parts) => `${series}：${parts.map(([head, value]) => `${head} ${value}`).join('，')}`,
  },
  overview: { zoomIn: '放大', zoomOut: '缩小' },
  toolbar: { toolbar: (name) => `“${name}”工具` },
  treemap: { ...steps, describe: (series, leaves, total, largest) => `${series}：${leaves} 个末级项，总计 ${total}，最大项 ${largest}`, trail: (names) => names.join(' / '), path: '路径' },
  waterfall: {
    describe: (series, count, start, end) => described(series, count, `${count} 个步骤，${range(start, end)}`),
    change: '变化',
    sum: '累计',
    say: (change, sum) => (change === null ? `总计 ${sum}` : `${change}，累计 ${sum}`),
    rise: '增加',
    fall: '减少',
    total: '总计',
  },
};

// The basic UI.
const close = '关闭';
const clear = '清除';
const loading = '正在加载';
const previous = '上一步';
const next = '下一步';
const resize = '调整大小';
const remove = (name: string): string => `移除“${name}”`;
const removed = (name: string): string => `已移除“${name}”`;
const results = (count: number): string => `${count} 个结果`;
const empty = '无结果';
const unavailable = (what: string): string => `此${what}不可选`;
/** A bare form field has no zone to name. */
const unzoned = { floating: '' };

const attachment: LanguagePack['attachment'] = { uploading: (done) => (done === undefined ? '正在上传' : `正在上传，${done}%`), processing: '正在处理', error: '失败', remove };
const avatar: LanguagePack['avatar'] = { online: '在线', away: '离开', busy: '忙碌', offline: '离线' };
const copyButton: LanguagePack['copyButton'] = { copy: '复制', copied: '已复制', failed: '复制失败' };
const treeView: LanguagePack['treeView'] = { expanded: '已展开', collapsed: '已折叠', loading: (label) => `正在加载“${label}”`, loadFailed: (label) => `无法加载“${label}”。请重试。`, failed: '无法加载' };
const datePicker: LanguagePack['datePicker'] = { ...shared, date: '日期', weekOf: (week, year) => `${year}年第 ${week} 周`, unavailable: unavailable('日期') };
const monthPicker: LanguagePack['monthPicker'] = {
  month: '月份',
  placeholder: '选择月份',
  clear: shared.clear,
  pickMonth: (label) => `选择${label}`,
  previousYear: '上一年',
  nextYear: '下一年',
  year: '年份',
  quarter: quarterOf,
  unavailable: unavailable('月份'),
};

/** Every text of the kit in Simplified Chinese. */
export const zhCN: LanguagePack = {
  locale: 'zh-CN',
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

  labels: { loading, breadcrumb: '面包屑导航', typing: '正在输入', contents: '本页内容' },
  alertDialog: { cancel: '取消', confirm: '继续' },
  attachment,
  avatar,
  avatarGroup: { ...avatar, more: (count) => `另外 ${count} 人` },
  carousel: {
    carousel: '轮播',
    slide: '幻灯片',
    position: (slide, count) => `第 ${slide} 张，共 ${count} 张`,
    previous: '上一张幻灯片',
    next: '下一张幻灯片',
    play: '开始自动播放',
    pause: '停止自动播放',
    pages: '选择页面',
    page: (page) => `第 ${page} 页`,
  },
  checkboxGroup: { selectAll: '全选' },
  close: { close },
  codeBlock: { ...copyButton, code: '代码' },
  colorMode: { label: '颜色模式', system: '跟随系统', light: '浅色', dark: '深色' },
  colorPicker: { color: '颜色', placeholder: '选择颜色', area: '饱和度和亮度', hue: '色相', alpha: '不透明度', text: '颜色值', swatches: '色板', eyeDropper: '从屏幕上取色', clear },
  combobox: {
    clear,
    open: '显示选项',
    remove,
    removed,
    loading,
    empty,
    error: '无法加载选项',
    results,
    create: (text) => `创建“${text}”`,
    createError: (text) => `无法创建“${text}”。请重试`,
    creating: '正在创建',
  },
  command: { placeholder: '输入命令或搜索', empty, loading, error: '无法加载结果', back: '返回' },
  copyButton,
  datePicker,
  dateTimePicker: { ...shared, ...datePicker, ...unzoned, dateTime: '日期和时间', unavailable: unavailable('日期和时间') },
  drawer: { close, resize },
  field: {
    valueMissing: '此字段为必填项。',
    typeMismatch: (el) => (el.type === 'email' ? '请输入有效的电子邮件地址。' : el.type === 'url' ? '请输入完整的网址，例如 https://example.com。' : '请输入有效的值。'),
    patternMismatch: '请使用要求的格式。',
    tooLong: (el) => `最多输入 ${(el as HTMLInputElement).maxLength} 个字符。`,
    tooShort: (el) => `至少输入 ${(el as HTMLInputElement).minLength} 个字符。`,
    rangeUnderflow: (el) => `必须大于或等于 ${(el as HTMLInputElement).min}。`,
    rangeOverflow: (el) => `必须小于或等于 ${(el as HTMLInputElement).max}。`,
    stepMismatch: '此值不符合允许的步长。',
    badInput: '请输入有效的值。',
    count: (length, max) => (max === undefined ? String(length) : `${length} / ${max}`),
  },
  fileUpload: {
    drop: '将文件拖放到此处，或',
    browse: '选择文件',
    files: '文件',
    remove,
    progress: (name) => `正在上传“${name}”`,
    processing: '正在处理',
    done: '已上传',
    error: '失败',
    size: (bytes) => fileDetail({ name: '', size: bytes }),
    wrongType: (accept) => `不支持此类型。请使用 ${accept}。`,
    tooLarge: (max) => `大于 ${max}。`,
    tooSmall: (min) => `小于 ${min}。`,
    tooMany: (max) => `最多 ${max} 个文件。`,
    duplicate: '此文件已添加。',
    added: (count) => `已添加 ${count} 个文件。`,
    removed: (name) => `${removed(name)}。`,
  },
  floatingPanel: {
    close,
    move: '移动',
    resize,
    hint: '按方向键调整，同时按住 Shift 键可加大步幅。',
    placed: ({ x, y, width, height }) => `宽 ${width}，高 ${height} 像素，距侧边 ${x}，距顶部 ${y}`,
  },
  inputClear: { clear },
  mention: { list: '建议', none: '无匹配项', loading, count: (count) => `${count} 条建议` },
  messageScroller: { label: '消息', toEnd: '跳转到最新消息', unread: (count) => `${count} 条新消息` },
  monthPicker,
  quarterPicker: { ...monthPicker, month: '季度', placeholder: '选择季度', unavailable: unavailable('季度') },
  navigationMenu: { more: (label) => `“${label}”的子菜单` },
  numberInput: { increase: '增加', decrease: '减少' },
  pagination: {
    label: '分页',
    page: (page) => `第 ${page} 页`,
    first: '第一页',
    previous: '上一页',
    previousText: '上一页',
    next: '下一页',
    nextText: '下一页',
    last: '最后一页',
    status: (page, count) => `第 ${page} 页，共 ${count} 页`,
  },
  passwordInput: { show: '显示密码' },
  promptInput: {
    ...attachment,
    send: '发送',
    stop: '停止',
    attach: '添加附件',
    files: '附件',
    detail: fileDetail,
    changed: ({ added, removed: gone, rejected }) => {
      const names = (files: readonly File[]): string => files.map((file) => file.name).join('、');
      return [added.length && `已添加：${names(added)}。`, gone.length && `已移除：${names(gone)}。`, rejected.length && `不支持：${names(rejected.map((one) => one.file))}。`].filter(Boolean).join('');
    },
  },
  questionnaire: { back: '上一题', next: '下一题', skip: '跳过', submit: '提交', progress: (current, total) => `第 ${current} 题，共 ${total} 题`, required: '请回答此问题。', other: '其他' },
  rating: { score: (value, max, readOnly) => (readOnly ? `${value} 星，满分 ${max} 星` : `${value} 星`) },
  search: { search: '搜索', clear: '清除搜索', loading: '正在搜索' },
  select: { placeholder: '请选择', clear, more: (count) => `另外 ${count} 项` },
  sidebar: { toggle: '显示或隐藏侧边栏', resize: '调整侧边栏大小', expand: (label) => `“${label}”中的页面`, loading, close },
  skipLink: { skip: '跳转到主要内容' },
  slider: { start: '最小值', end: '最大值' },
  sortableList: {
    move: (label) => `移动“${label}”`,
    hint: '按空格键拿起，按方向键移动，按空格键放下，按 Escape 键取消。',
    lifted: (label, position, count) => `已拿起“${label}”，${at(position, count)}`,
    moved: (label, position, count) => `${label}，${at(position, count)}`,
    dropped: (label, position, count) => `已放下“${label}”，${at(position, count)}`,
    canceled: (label) => `“${label}”已回到原位`,
  },
  splitButton: { more: '更多操作' },
  stepper: { completed: '已完成', invalid: '错误', optional: '可选', loading, previous, next },
  tag: { remove },
  tagsInput: { tags: '标签', remove, clear: '全部清除', added: (tag) => `已添加“${tag}”`, removed, duplicate: (tag) => `“${tag}”已存在`, full: (max) => `最多 ${max} 个`, refused: (tag) => `不允许使用“${tag}”` },
  tileLayout: {
    move: (label) => `移动“${label}”`,
    hint: '按 Enter 键拿起，按方向键移动，按住 Shift 键并按方向键调整大小，按 Enter 键放下，按 Escape 键取消。',
    arrange: (label) => `排列“${label}”`,
    moveLeft: '左移',
    moveRight: '右移',
    moveUp: '上移',
    moveDown: '下移',
    wider: '加宽',
    narrower: '收窄',
    taller: '加高',
    shorter: '降低',
    lifted: (label, { row, column, columns }) => `已拿起“${label}”，第 ${row} 行，第 ${column} 列，共 ${columns} 列`,
    moved: (label, { row, column, columns }) => `${label}，第 ${row} 行，第 ${column} 列，共 ${columns} 列`,
    resized: (label, { width, height }) => `${label}，宽 ${width} 列，高 ${height} 行`,
    dropped: (label, { row, column, columns }) => `已放下“${label}”，第 ${row} 行，第 ${column} 列，共 ${columns} 列`,
    canceled: (label) => `“${label}”已回到原位`,
    blocked: (label) => `“${label}”无法再调整`,
  },
  timePicker: { ...shared, ...unzoned, pickTime: (label) => `选择${label}`, time: '时间', unavailable: unavailable('时间') },
  toast: { region: '通知', close, pending: '仍在处理' },
  tour: { previous, next, done: '完成', close, progress: (step, count) => `${step} / ${count}` },
  trace: { pending: '未开始', running: '正在运行', done: '已完成', error: '失败' },
  treeSelect: { ...treeView, placeholder: '请选择', options: '选项', clear, search: '搜索', results, empty },
  treeView,
};
