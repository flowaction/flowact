import { formatMinute, formatWorkDuration, type BarInfo, type LinkInfo } from '@flowact/gantt';
import { fileDetail } from '@flowact/ui';
import type { CalculatedMessages, FormulaError } from '@flowact/grid';
import type { LanguagePack } from './en.ts';
import { relativeText } from './internal.ts';

type Minute = BarInfo['start'];

/** Whether a word ends in a consonant, as it is read: a Hangul syllable, a digit, or a Latin letter; 2 for the consonant ㄹ. */
function closing(word: string): 0 | 1 | 2 {
  const last = word.normalize('NFC').match(/[\p{L}\p{N}](?=[^\p{L}\p{N}]*$)/u)?.[0]?.toLowerCase() ?? '';
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 === 8 ? 2 : (code - 0xac00) % 28 ? 1 : 0;
  return 'l178r'.includes(last) && last ? 2 : '036mn'.includes(last) && last ? 1 : 0;
}
const object = (word: string): string => `${word}${closing(word) ? '을' : '를'}`;
const subject = (word: string): string => `${word}${closing(word) ? '이' : '가'}`;
const topic = (word: string): string => `${word}${closing(word) ? '은' : '는'}`;
const toward = (word: string): string => `${word}${closing(word) === 1 ? '으로' : '로'}`;
const joined = (word: string): string => `${word}${closing(word) ? '과' : '와'}`;

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const range = (from: string, to: string): string => `${from} ~ ${to}`;
const refused = (cells: readonly { readonly message: string }[]): string => (cells.length ? `, ${cells.length}개 거부됨: ${cells[0]?.message}` : '');
const history = (kind: 'undo' | 'redo'): string => (kind === 'undo' ? '실행 취소됨' : '다시 실행됨');
const percent = (p: number): string => `${Math.round(p * 100)}%`;
const time = (hours: number, minutes: number): string => `${hours}시간${minutes ? ` ${minutes}분` : ''}`;

const UNITS = { day: '일', week: '주', month: '월', quarter: '분기', year: '연도' } as const;
const SHARES = { 'percent-of-total': '전체 대비 %', 'percent-of-row': '행 대비 %', 'percent-of-column': '열 대비 %', 'running-total-down': '아래로 누계', 'running-total-across': '옆으로 누계' } as const;
const AGGREGATES = { sum: '합계', avg: '평균', min: '최소', max: '최대', count: '개수', countUnique: '고유 개수' } as const;

const SPANS = { day: '일', week: '주', month: '개월', quarter: '분기', year: '년' } as const;
const relativeDates = relativeText({
  near: {
    day: ['어제', '오늘', '내일'],
    week: ['지난주', '이번 주', '다음 주'],
    month: ['지난달', '이번 달', '다음 달'],
    quarter: ['지난 분기', '이번 분기', '다음 분기'],
    year: ['작년', '올해', '내년'],
  },
  last: (count, unit) => `지난 ${count}${SPANS[unit]}`,
  next: (count, unit) => `앞으로 ${count}${SPANS[unit]}`,
  ago: (count, unit) => `${count}${SPANS[unit]} 전`,
  ahead: (count, unit) => `${count}${SPANS[unit]} 후`,
  span: (from, to) => `${from}부터 ${to}까지`,
});

const FORMULA_ERRORS: Readonly<Record<FormulaError['kind'], (text: string) => string>> = {
  empty: () => '수식을 입력하세요. 예: [가격] * 2',
  syntax: (text) => text ? `여기에 쓸 수 없음: ${text}` : '수식이 끝나지 않았습니다',
  column: (text) => `없는 열: ${text}`,
  function: (text) => `없는 함수: ${text}`,
  arguments: (text) => `값의 개수가 맞지 않음: ${text}`,
  cycle: (text) => `이 열로 계산하는 열: ${text}`,
  total: (text) => `피벗에서만 쓸 수 있음: ${text}`,
  single: (text) => `집계가 필요함: ${text}. 예: sum(${text})`,
  size: () => '수식이 너무 깁니다',
};
const calculated: CalculatedMessages = {
  addCalculated: '계산 열 추가',
  editCalculated: '수식 편집',
  removeCalculated: '계산 열 삭제',
  addCalculatedValue: '계산 값 추가',
  calculatedValues: '계산 값',
  calculatedColumn: (formula) => `계산식: ${formula}`,
  formulaName: '이름',
  formula: '수식',
  formulaTotal: '합계 행의 값',
  noTotal: '없음',
  fromTotals: '합계로 수식 계산',
  suggestions: '열과 함수',
  saveFormula: '저장',
  cancelFormula: '취소',
  deleteFormula: '삭제',
  firstRow: (value) => `첫 행: ${value}`,
  formulaComplete: '수식이 완성되었습니다',
  formulaError: ({ kind, from, text }) => `${FORMULA_ERRORS[kind](text)} (${from + 1}번째 글자)`,
  formulaFault: (fault, column) => (fault === 'column' ? `없는 열: ${column}` : fault === 'cycle' ? '자기 자신으로 계산하는 열' : '값의 종류가 맞지 않음'),
  calculatedSaved: (name) => `저장됨: ${name}`,
  calculatedRemoved: (name) => `삭제됨: ${name}`,
};

const grid: LanguagePack['grid'] = {
  ...calculated,
  bandMenu: (name) => `${name} 열 묶음 메뉴`,
  bandToggled: (name, collapsed, columns) => `${name} ${collapsed ? '접힘' : '펼쳐짐'}, 열 ${columns}개 표시`,
  bandMoved: (name, place, target) => `${name} 이동: ${target} ${place === 'before' ? '앞' : '뒤'}`,
  bandNotMoved: (name, why, parent) => (why === 'parent' ? `${name}: ${parent} 밖으로 옮길 수 없음` : why === 'pinned' ? `${name}: 고정된 쪽 밖으로 옮길 수 없음` : `${name}: 그쪽에 더 지나갈 열이 없음`),
  selectColumn: '선택',
  selectAll: '모든 행 선택',
  selectRow: '행 선택',
  toggleRow: (collapsed) => (collapsed ? '펼치기' : '접기'),
  total: '합계',
  sheet: '시트1',
  aggregate: (fn) => AGGREGATES[fn],
  groupRow: (label) => label,
  groupTotal: (group) => `${group} 합계`,
  staleAggregates: '저장하지 않은 편집은 아직 반영 안 됨',
  loading: '불러오는 중…',
  loadError: (message) => `행을 불러오지 못함: ${message}`,
  retry: '다시 시도',
  checking: '확인 중…',
  notNumber: (text) => `"${text}": 숫자가 아님`,
  notDate: (text) => `"${text}": YYYY-MM-DD 형식의 날짜가 아님`,
  notDateTime: (text) => `"${text}": 날짜 또는 날짜와 시각이 아님`,
  notDuration: (text) => `"${text}": 기간이 아님`,
  notOption: (text) => `"${text}": 선택 항목에 없음`,
  writeFailed: reason,
  incomplete: '값을 끝까지 입력',
  editDiscarded: (header) => `${header} 편집 취소됨: 셀이 더 이상 표시되지 않음`,
  editRefused: (header) => `${header} 편집 취소됨: 셀을 더 이상 변경할 수 없음`,
  cellChanged: (header, value) => `${header} 변경됨: ${value || '비어 있음'}`,
  changedElsewhere: (header, value) => `${header} 값이 다른 곳에서 변경됨: ${value || '비어 있음'}. 저장하면 지금 편집한 값으로 바뀜`,
  changedWhileChecking: (header, value) => `확인하는 동안 ${header} 값이 다른 곳에서 변경됨: ${value || '비어 있음'}. 그 값을 그대로 둠`,
  rowEditing: (name, cells) => `${name} 편집 중, 셀 ${cells}개. Tab으로 이동, Enter로 저장, Escape로 취소.`,
  rowInvalid: (cells) => `행 저장 안 됨. ${cells.map((c) => `${c.header}: ${c.message}`).join('. ')}`,
  rowSaved: (cells) => (cells ? `셀 ${cells}개 저장됨` : '변경 사항 없음'),
  rowCancelled: '행 편집 취소됨',
  saveRow: '행 저장',
  cancelRow: '행 편집 취소',
  noneSelected: '선택한 셀 없음',
  rangeSelected: (rows, cols) => `${rows}행 ${cols}열 선택됨`,
  rangesSelected: (ranges, cells) => `범위 ${ranges}개, 셀 ${cells}개 선택됨`,
  rowsSelected: (rows) => `행 ${rows}개 선택됨`,
  selectionSummary: ({ cells, numbers, sum, average, min, max }, show) =>
    numbers ? `개수 ${numbers}${numbers < cells ? ` / 셀 ${cells}개` : ''} · 합계 ${show(sum)} · 평균 ${show(average!)} · 최소 ${show(min!)} · 최대 ${show(max!)}` : `셀 ${cells}개, 숫자 없음`,
  allSelected: (except) => (except ? `행 ${except}개를 제외하고 모두 선택됨` : '모든 행 선택됨'),
  filled: (cells, rejected = []) => `셀 ${cells}개 채움${refused(rejected)}`,
  cleared: (cells, rejected = []) => `셀 ${cells}개 지움${refused(rejected)}`,
  fillMode: (rows, cols, rtl) =>
    `채우기 모드, 원본 ${rows}행 ${cols}열. Shift+아래쪽 또는 ${rtl ? '왼쪽' : '오른쪽'} 화살표로 늘리기, Shift+위쪽 또는 ${rtl ? '오른쪽' : '왼쪽'} 화살표로 줄이기, Enter로 채우기, Escape로 취소.`,
  fillTarget: (count, down, rtl) => (count ? `${down ? '아래쪽' : rtl ? '왼쪽' : '오른쪽'}으로 ${count}${down ? '행' : '열'} 채우기` : '채울 셀 없음'),
  fillCancelled: '채우기 취소됨',
  pasteNeedsRange: '붙여 넣으려면 직사각형 범위 하나가 필요함',
  pasted: (written, rejected, cutRows, cutCols) => {
    const cut = [...(cutRows ? [`${cutRows}행`] : []), ...(cutCols ? [`${cutCols}열`] : [])];
    return `셀 ${written}개 붙여 넣음${refused(rejected)}${cut.length ? `. ${cut.join(', ')}은 자리가 없어 제외됨` : ''}`;
  },
  copyNeedsShape: '이 범위는 함께 복사할 수 없음: 행이나 열이 서로 같아야 함',
  copied: (rows, cols) => `${rows}행 ${cols}열 복사됨`,
  cut: (cells, rejected = []) => `셀 ${cells}개 잘라냄${refused(rejected)}`,
  history,
  cannotSort: (header) => `서버에서 ${header} 정렬을 지원하지 않음`,
  maxSort: (max) => `서버에서 최대 ${max}개 열까지 정렬 가능`,
  noServerFilter: '서버 필터 없음',
  cannotFilter: (header) => `서버에서 ${header} 필터를 지원하지 않음`,
  whereRefused: '필터를 적용할 수 없어 행을 거르지 않음',
  rowsFound: (rows) => `행 ${rows}개 찾음`,
  found: (found, header, text) => (found ? `${found.count}개 중 ${found.at}번째, ${header}, ${text || '비어 있음'}` : '검색 결과 없음'),
  cannotSearch: '이 그리드에서는 검색할 수 없음',
  numberColumn: '행',
  moveColumn: '이동',
  moveRow: (name) => `${name} 이동`,
  moveUp: '위로 이동',
  moveDown: '아래로 이동',
  moveOut: '한 수준 위로 이동',
  moveIn: '위 행의 하위로 이동',
  rowsMoved: (rows, place, target) => `행 ${rows}개 이동됨: ${target} ${place === 'before' ? '앞' : place === 'after' ? '뒤' : '안'}`,
  moveSorted: '그리드가 정렬된 동안에는 행을 이동할 수 없음. 먼저 정렬을 해제하세요.',
  moveGrouped: '그리드가 그룹화된 동안에는 행을 이동할 수 없음. 먼저 그룹을 해제하세요.',
  moveRefused: '행을 그 위치로 이동할 수 없음',
  detailColumn: '상세',
  editValue: (header) => `${header} 편집`,
  toggleDetail: (open, name) => `${name} 상세 ${open ? '표시' : '숨기기'}`,
  detailOf: (name) => `${name} 상세`,
  openNote: '메모 열기',
  noteOn: (header) => `${header} 메모`,
  editNote: '편집',
  deleteNote: '삭제',
  saveNote: '저장',
  cancelNote: '취소',
  sortPriority: (header, priority) => `${header}, 정렬 순서 ${priority}`,
  columnMenu: (header) => `${header} 열 메뉴`,
  groupByColumn: '이 열로 그룹화',
  groupByUnit: (unit) => `${UNITS[unit]} 단위로 그룹화`,
  ungroup: '그룹 해제',
  rowsGrouped: (headers) => (headers.length ? `그룹화됨: ${headers.join(', ')}` : '그룹화 안 됨'),
  sortAscending: '오름차순 정렬',
  sortDescending: '내림차순 정렬',
  unsort: '정렬 해제',
  pinLeft: '왼쪽 고정',
  pinRight: '오른쪽 고정',
  unpin: '고정 해제',
  moveLeft: '왼쪽으로 이동',
  moveRight: '오른쪽으로 이동',
  autosize: '너비 자동 맞춤',
  resizeWithKeyboard: '키보드로 너비 조절',
  hideColumn: '열 숨기기',
  manageColumns: '열 관리',
  columns: '열',
  filterValues: (header) => `${header} 필터 값`,
  findValues: (header) => `${header} 값 검색`,
  findPlaceholder: '검색',
  selectValues: (found) => (found ? '검색 결과 모두 선택' : '모두 선택'),
  valuesFound: (count) => (count ? `값 ${count}개 찾음` : '찾은 값 없음'),
  empty: '(비어 있음)',
  filterOperator: (header) => `${header} 필터 조건`,
  operator: (op) => ({ contains: '포함', notContains: '포함하지 않음', equals: '같음', notEquals: '같지 않음', startsWith: '시작 문자', endsWith: '끝 문자' })[op],
  compareNumber: (op) => ({ equals: '같음', notEquals: '같지 않음', greaterThan: '초과', lessThan: '미만' })[op],
  numberRange: '범위',
  isBlank: '비어 있음',
  isNotBlank: '비어 있지 않음',
  relativeDates,
  filterCondition: '조건으로 필터',
  filter: (header) => `${header} 필터`,
  filterPlaceholder: '필터',
  minimum: (header) => `${header} 최솟값`,
  maximum: (header) => `${header} 최댓값`,
  from: (header) => `${header} 시작`,
  to: (header) => `${header} 종료`,
  dateRange: '기간',
  noDate: '날짜 없음',
  hasDate: '날짜 있음',
  clearFilter: (header) => `${header} 필터 지우기`,
  setFilter: (count) => (count === null ? '전체' : `${count}개 선택됨`),
  setFilterName: (header, summary) => `${header} 필터: ${summary}`,
  pivotWeek: (day) => `${day} 주`,
  pivotQuarter: (quarter, year) => `${year}${/^\d+$/.test(year) ? '년' : ''} ${quarter}분기`,
  pivotRange: range,
  pivotOutside: '(범위 밖)',
  pivotUnreadable: '(읽을 수 없음)',
  pivotRowHeader: (headers) => headers.join(' / '),
  pivotCountUnique: '고유 개수',
  pivotShare: (show) => SHARES[show],
  pivotTooLarge: (maxCells) => `피벗 셀이 ${maxCells}개를 넘음. 필터를 좁히거나 더 큰 날짜 단위를 선택하세요.`,
  pivotPartialData: '피벗에는 모든 레코드가 필요하지만 일부만 불러옴. 서버에서 이 피벗을 계산하지 않음.',
  pivotFailed: (error) => `피벗을 불러오지 못함: ${reason(error)}`,
  pivotStale: '서버에서 계산한 뒤의 변경 사항은 피벗에 반영되지 않음.',
  pivotOthers: '기타',
  pivotKept: (header, count, pick, by) => `${header}(${by} ${pick === 'largest' ? '큰' : '작은'} 순 ${count}개)`,
  pivotTotal: (counted) => `합계(${counted === 'all' ? '기타 포함' : counted === 'none' ? '기타 제외' : '기타 일부 제외'})`,
  formatRange: (from, to) => (from === null ? `${to} 이하` : to === null ? `${from} 이상` : `${from}부터 ${to}까지`),
  formatRank: (count, pick) => (count === 1 ? (pick === 'largest' ? '가장 큰 값' : '가장 작은 값') : `${pick === 'largest' ? '큰' : '작은'} 순 ${count}개 안`),
  formatAverage: (side) => (side === 'over' ? '평균 초과' : '평균 미만'),
  formatScale: '값에 따른 농도',
  formatBar: '값에 따른 길이',
  formatTone: (tone) => ({ danger: '심각', warning: '경고', success: '양호', info: '주목', neutral: '보통' })[tone],
  formatCell: (tone, rule) => (tone === null ? rule : `${tone}: ${rule}`),
  formatPlace: (percent) => `가장 작은 값에서 가장 큰 값까지 중 ${percent}% 위치`,
  formatShare: (percent) => `가장 큰 값의 ${percent}%`,
  formatRules: '서식 규칙',
  formatRulesOf: (header) => `${header} 서식 규칙`,
  formatNoRules: '규칙 없음',
  formatNewRule: '새 규칙',
  formatKind: '대상 셀',
  formatKindName: (kind) => ({ match: '조건', largest: '큰 숫자', smallest: '작은 숫자', over: '평균 초과', under: '평균 미만', scale: '값에 따른 농도', bar: '값에 따른 길이' })[kind],
  formatCount: '개수',
  formatMeaning: '의미',
  formatMeaningAt: (place) => ({ smallest: '가장 작은 값의 의미', middle: '중간의 의미', largest: '가장 큰 값의 의미' })[place],
  formatNoTone: '없음',
  formatNoMiddle: '중간 없음',
  formatName: '이름(선택)',
  formatAdd: '규칙 추가',
  formatDone: '완료',
  formatAct: (act, rule) => `${{ earlier: '먼저 적용', later: '나중에 적용', delete: '규칙 삭제' }[act]}: ${rule}`,
  formatSaid: (act, rule, position, count) => (act === 'deleted' ? `규칙 삭제됨: ${rule}. 남은 규칙 ${count}개.` : `규칙 ${act === 'added' ? '추가됨' : '이동됨'}: ${rule}. ${count}개 중 ${position}번째.`),
  formatRefused: (why, max) => (why === 'value' ? '찾을 값을 입력하세요.' : why === 'count' ? `1부터 ${max}까지의 숫자를 입력하세요.` : `표 하나에 규칙을 ${max}개까지 둘 수 있습니다.`),
  viewFilter: (column, filter) => (filter === null ? `${column}: 필터 없음` : `${column}: ${filter}`),
  viewConditions: (conditions) => (conditions === null ? '조건 없음' : `조건: ${conditions}`),
  viewCondition: (column, filter, not) => (not ? `${column}: ${filter} 제외` : `${column}: ${filter}`),
  viewJoined: (kind, conditions) => (conditions.length === 1 ? conditions[0]! : `(${conditions.join(kind === 'and' ? ' 그리고 ' : ' 또는 ')})`),
  viewSorted: (columns) => (columns.length ? `정렬: ${columns.map(({ column, dir }) => `${column} ${dir === 'asc' ? '오름차순' : '내림차순'}`).join(', ')}` : '정렬 없음'),
  viewGrouped: (columns) => (columns.length ? `그룹: ${columns.map(({ column, unit }) => (unit ? `${column}(${{ day: '일', week: '주', month: '월', quarter: '분기', year: '연도' }[unit]}별)` : column)).join(', ')}` : '그룹 없음'),
  viewColumns: (act, columns) => `${act === 'hidden' ? '숨긴 열' : '표시한 열'}: ${columns.join(', ')}`,
  viewRule: (act, column, rule) => `${act === 'added' ? '서식 규칙' : '삭제한 서식 규칙'}: ${column}, ${rule}`,
  viewOther: (what) => ({ rules: '서식 규칙의 순서가 바뀜', layout: '열의 순서, 고정 또는 너비가 바뀜', calculated: '계산 열이 바뀜' })[what],
  viewRefused: (part, why, column) => {
    const name = { answer: '답', sort: '정렬', filters: '필터', where: '조건', group: '그룹', columns: '열 표시', formatRules: '서식 규칙' }[part];
    if (why === 'column') return `"${column ?? ''}" 열이 없습니다`;
    if (why === 'value') return `${column ?? ''}에 없는 값입니다`;
    if (why === 'many') return `한 번에 쓸 수 있는 수를 넘음: ${name}`;
    if (why === 'shape' || column === null) return `이해하지 못함: ${name}`;
    return `${why === 'server' ? '서버가 지원하지 않음' : '이 열에 쓸 수 없음'}: ${column}, ${name}`;
  },
};

const REST = { group: '기타 하나로 묶음', hide: '숨김, 합계에는 포함', drop: '합계에서도 제외' } as const;

const pivotPanel: LanguagePack['pivotPanel'] = {
  ...calculated,
  panel: '피벗 설정',
  zone: (zone) => ({ fields: '필드', rows: '행', columns: '열', values: '값' })[zone],
  toolbar: (zone) => `${zone} 작업`,
  moveUp: '위로 이동',
  moveDown: '아래로 이동',
  settings: '설정',
  remove: '제거',
  settingsOf: (item) => `${item} 설정`,
  addTo: (zone) => `${zone}에 추가`,
  moveTo: (zone) => `${toward(zone)} 이동`,
  groupBy: '그룹 단위',
  unit: (unit) => UNITS[unit],
  summarizeBy: '집계 방식',
  aggregate: (fn) => AGGREGATES[fn],
  ownAggregate: '자체 수식',
  showAs: '표시 방식',
  share: (show) => (show === 'value' ? '값' : SHARES[show]),
  shownAs: (item, share) => `${item} 표시 방식: ${share}.`,
  dateLevel: (item, unit) => `${item} (${unit})`,
  rangesLevel: (item) => `${item} (범위)`,
  value: (item, fn) => `${item} ${fn}`,
  from: (item) => `${item} 시작`,
  to: (item) => `${item} 종료`,
  relativeDates,
  filterOperator: grid.filterOperator,
  dateRange: grid.dateRange,
  added: (item, zone, position, count) => `${zone}에 ${item} 추가됨, ${count}개 중 ${position}번째.`,
  moved: (item, zone, position, count) => `${item} 이동됨: ${zone}, ${count}개 중 ${position}번째.`,
  reordered: (item, up, position, count) => `${item} ${up ? '위로' : '아래로'} 이동됨, ${count}개 중 ${position}번째.`,
  removed: (item, zone) => `${zone}에서 ${item} 제거됨.`,
  grouped: (item, unit) => `${item} 그룹 단위: ${unit}.`,
  summarized: (item, fn) => `${item} 집계 방식: ${fn}.`,
  topMembers: '표시할 항목',
  topCount: '개수',
  topBy: '순위 기준',
  topOthers: '나머지 항목',
  topPick: (pick) => ({ all: '모두', largest: '큰 순', smallest: '작은 순' })[pick],
  topRest: (others) => REST[others],
  topLevel: (level, count, pick) => `${level}, ${pick === 'largest' ? '큰' : '작은'} 순 ${count}개`,
  topSet: (field, count, pick, by, others) => (count === null ? `${field}: 모든 항목 표시.` : `${field}: ${by} ${pick === 'largest' ? '큰' : '작은'} 순 ${count}개 표시. 나머지 항목: ${REST[others]}.`),
};

const JOINS = { and: '모두', or: '하나 이상' } as const;

const filterPanel: LanguagePack['filterPanel'] = {
  ...grid,
  panel: '필터',
  group: (join, depth) => (depth === 1 ? `${JOINS[join]} 일치` : `${JOINS[join]} 일치, ${depth}수준 그룹`),
  match: '일치',
  join: (join) => JOINS[join],
  condition: (position, count) => `조건 ${count}개 중 ${position}번째`,
  column: '열',
  compare: '비교',
  is: '이다',
  isNot: '아니다',
  values: (header) => `${header} 값`,
  addCondition: '조건 추가',
  addGroup: '그룹 추가',
  removeCondition: '조건 제거',
  removeGroup: '그룹 제거',
  added: (item, position, count) => `${item} 추가됨, ${count}개 중 ${position}번째.`,
  removed: (item) => `${item} 제거됨.`,
  joined: (join) => `${join} 일치.`,
  apply: '적용',
  applied: '필터 적용됨.',
  noColumns: '이 방식으로 필터할 수 있는 열 없음',
  notEditable: '여기서 편집할 수 없음',
};

const columnPanel: LanguagePack['columnPanel'] = {
  ...grid,
  findColumn: '열 찾기',
  columnsFound: (count) => (count === 0 ? '찾은 열 없음' : `열 ${count}개 찾음`),
  placeOf: (column) => `${column} 위치`,
  pinnedSide: (side) => (side === 'left' ? '왼쪽 고정됨' : '오른쪽 고정됨'),
  showAllColumns: '모두 표시',
  resetColumns: '처음 상태로',
  columnShown: (column) => `${column} 표시됨.`,
  columnHidden: (column) => `${column} 숨김.`,
  columnMoved: (column, up, position, count) => `${column} ${up ? '위로' : '아래로'} 이동됨, ${count}개 중 ${position}번째.`,
  columnPinned: (column, side) => (side ? `${column} ${side === 'left' ? '왼쪽' : '오른쪽'}에 고정됨.` : `${column} 고정 해제됨.`),
  allColumnsShown: '모든 열 표시됨.',
  columnsReset: '열을 처음 상태로 되돌림.',
  lastColumn: (column) => `${column} 숨길 수 없음. 열 하나는 표시되어야 함.`,
};

const refusals = {
  large: '파일이 너무 커서 가져올 수 없음',
  locked: '비밀번호가 있는 파일. 비밀번호 없는 사본을 저장해서 선택',
  kind: '엑셀(.xlsx) 또는 CSV 파일이 아님',
  damaged: '파일이 손상되어 읽을 수 없음',
  empty: '파일에 행이 없음',
};

const fileImport: LanguagePack['fileImport'] = {
  required: '값이 필요함',
  number: (text) => `“${text}”: 숫자가 아님`,
  date: (text) => `“${text}”: 날짜가 아님`,
  option: (text, options, more) => `“${text}”: 다음 값 중 하나가 아님: ${options.join(', ')}${more ? ` 외 ${more}개` : ''}`,
  boolean: (text) => `“${text}”: 예도 아니요도 아님`,
  reading: (text) => `“${text}”: 두 가지로 읽을 수 있음`,
  cell: (text) => `파일의 이 셀에 ${text} 오류가 있음`,
  refused: (why) => refusals[why],
};

const ambiguousTime = (zone: string): string => `${zone} 시간대에서 이 시각은 두 번 있으며, 이 필드에는 앞의 시각만 저장할 수 있음`;
const shared: LanguagePack['timeEditor'] = {
  zone: (name, offset) => `${name} (UTC${offset})`,
  recordZone: (name, offset) => `${name} (UTC${offset}) 기준으로 저장`,
  incomplete: '값을 끝까지 입력',
  emptySegment: '비어 있음',
  floating: '모든 시간대에서 같은 시각',
  gap: (at) => `시계 변경으로 없는 시각이라 ${toward(at)} 처리`,
  start: (label) => `${label} 시작`,
  end: (label) => `${label} 종료`,
  endBeforeStart: '종료가 시작보다 빠름',
  ambiguousTime,
  ambiguousDelete: (zone) => `${zone} 시간대에서 이 시각은 두 번 있으며, 반복에서 앞의 시각만 건너뛸 수 있음`,
  rangeDays: (days) => `${days}일`,
  rangeTime: time,
  nonWorking: '근무일 아님',
  workTotal: (hours, minutes, hoursPerDay) => `= 근무 시간 ${time(hours, minutes)} (하루 ${hoursPerDay}시간)`,
  elapsed: '시간과 분으로 나타낸 실제 경과 시간',
  elapsedTotal: (hours, minutes) => `= 경과 시간 ${time(hours, minutes)}`,
  units: { w: '주', d: '일', h: '시간', m: '분' },
  invalidWork: '1일 4시간처럼 기간을 입력',
  invalidElapsed: '12시간 30분처럼 시간과 분을 입력',
  tooLarge: '저장할 수 있는 범위보다 큼',
  tooEarly: '저장할 수 있는 범위보다 빠름',
  pickTime: (label) => `${label} 시각 선택`,
  hours: '시',
  minutes: '분',
  dayPeriod: '오전/오후',
  setTime: '시각 설정',
  shortcuts: (label) => `${label} 빠른 선택`,
  pickDate: (label) => `${label} 날짜 선택`,
  pickRange: (label) => `${label} 기간 선택`,
  pickEnd: '시작 날짜 선택됨. 종료 날짜를 선택하세요',
  picked: (date) => `${date} 선택됨`,
  pickedRange: (first, last) => `${first}부터 ${last}까지 선택됨`,
  previousMonth: '이전 달',
  nextMonth: '다음 달',
  weekNumber: '주',
  week: (week) => `${week}주차`,
  loading: '불러오는 중',
  pickMonth: (month) => `${month} 전체 선택`,
  pickYear: (year) => `${year} 전체 선택`,
  showMonth: '월',
  showYear: '연도',
  clear: (label) => `${label} 지우기`,
  repeat: '반복',
  frequency: (freq) => (freq ? { YEARLY: '매년', MONTHLY: '매월', WEEKLY: '매주', DAILY: '매일', HOURLY: '매시간', MINUTELY: '매분' }[freq] : '반복 안 함'),
  interval: (freq) => `반복 간격(${{ YEARLY: '년', MONTHLY: '개월', WEEKLY: '주', DAILY: '일', HOURLY: '시간', MINUTELY: '분' }[freq]})`,
  weekdays: '요일',
  weekday: (day) => ({ MO: '월요일', TU: '화요일', WE: '수요일', TH: '목요일', FR: '금요일', SA: '토요일', SU: '일요일' })[day],
  month: '월',
  monthName: (month) => `${month}월`,
  repeatsOn: '반복 기준',
  repeatsOnKind: (kind) => (kind === 'day' ? '날짜' : '요일'),
  monthDay: '일',
  occurrence: '몇째',
  ordinal: (nth) => ({ 1: '첫째', 2: '둘째', 3: '셋째', 4: '넷째', [-1]: '마지막' })[nth]!,
  weekdayOfMonth: '요일',
  noSuchDay: '이 달에 없는 날짜',
  ends: '종료',
  ending: (kind) => ({ never: '종료 안 함', count: '횟수 지정', until: '날짜 지정' })[kind],
  count: '반복 횟수',
  until: '마지막 날짜',
  wholeNumber: '1 이상의 정수를 입력',
  noWeekday: '요일을 하나 이상 선택',
  untilBeforeStart: '마지막 날짜가 시작보다 빠름',
  keptParts: (parts) => `그 밖의 반복 조건(${parts})은 그대로 유지`,
  exceptions: '건너뛸 날짜',
  exceptionDate: '건너뛸 날짜',
  addException: '날짜 건너뛰기',
  removeException: (date) => `${date} 제거`,
  pickUntil: '마지막 날짜 선택',
  pickException: '건너뛸 날짜 선택',
};

const LINKS = { FS: '완료 후 시작', SS: '동시에 시작', FF: '동시에 완료', SF: '시작 후 완료' } as const;
/** Up to three names, and how many more. */
const someOf = (names: readonly string[]): string => `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` 외 ${names.length - 3}개` : ''}`;
type ConstraintType = Parameters<LanguagePack['gantt']['constraintName']>[0];
/** A constraint, on the date `on` names. */
const constraintText = (type: ConstraintType, on: string): string =>
  ({ ASAP: '가능한 한 빨리', ALAP: '가능한 한 늦게', SNET: `${on} 이후 시작`, SNLT: `${on}까지 시작`, FNET: `${on} 이후 완료`, FNLT: `${on}까지 완료`, MSO: `${on}에 시작`, MFO: `${on}에 완료` })[type];
const LENGTHS = { work: (m: number) => formatWorkDuration(m, 480, shared.units), clock: (m: number) => formatWorkDuration(m, 1440, shared.units) };
type Lengths = typeof LENGTHS;
const dayOf = (t: Minute): string => formatMinute(t).slice(0, 10);
const startText = (b: BarInfo): string => (b.dateOnly ? dayOf(b.start) : formatMinute(b.start));
const endText = (b: BarInfo): string => (b.dateOnly ? dayOf((b.end - 1) as Minute) : formatMinute(b.end));
const dateText = (b: BarInfo, t: Minute, end = false): string => (b.dateOnly && t % 1440 === 0 ? dayOf((end ? t - 1 : t) as Minute) : formatMinute(t));
const datesText = (b: BarInfo): string => (b.single ? (b.single === 'end' ? `종료 ${endText(b)}` : `시작 ${startText(b)}`) : b.kind === 'milestone' ? startText(b) : `시작 ${startText(b)}, 종료 ${endText(b)}`);
const lengthText = (b: Pick<BarInfo, 'duration' | 'elapsed'>, write: Lengths): string => (b.elapsed ? `경과 시간 ${write.clock(b.duration)}` : write.work(b.duration));
const planText = (word: string, b: BarInfo, start: Minute | undefined, end: Minute | undefined): string =>
  start === undefined || end === undefined ? '' : `, ${word} ${b.kind === 'milestone' ? dateText(b, start) : range(dateText(b, start), dateText(b, end, true))}`;
const workText = (b: BarInfo, write: Lengths): string =>
  b.actualStart === undefined ? '' : `, 실제 시작 ${dateText(b, b.actualStart)}${b.actualEnd !== undefined ? `, 실제 완료 ${dateText(b, b.actualEnd, true)}` : b.remaining === undefined ? '' : `, 남은 작업 ${write.work(b.remaining)}`}`;
/** All a bar says after its dates: its work, plans, deadline, constraints and state. */
const restText = (b: BarInfo, write: Lengths): string =>
  [
    workText(b, write),
    planText('기준선', b, b.baselineStart, b.baselineEnd),
    ...(b.baselines ?? []).slice(b.baselineStart === undefined ? 0 : 1).map((x) => planText(x.name === undefined ? '기준선' : `기준선 ${x.name}`, b, x.start, x.end)),
    planText('대안 일정', b, b.alternativeStart, b.alternativeEnd),
    b.deadline === undefined ? '' : `, 마감일 ${dateText(b, b.deadline, true)}${b.late ? ', 마감일 지남' : ''}`,
    ...[b.constraint, b.secondConstraint].map((c) => (c && c.type !== 'ASAP' ? `, ${constraintText(c.type, 'date' in c ? dateText(b, c.date, c.type[0] === 'F' || c.type === 'MFO') : '')}` : '')),
    b.conflict ? ', 일정 충돌' : '',
    b.inactive ? ', 비활성' : '',
    b.manual ? ', 수동 일정' : '',
    b.critical ? ', 주공정' : '',
    b.unloaded?.length ? `, 불러오지 않은 선행 작업 ${b.unloaded.map((u) => `${u.name ?? String(u.id)}${u.start === undefined || u.end === undefined ? '' : ` ${range(formatMinute(u.start), formatMinute(u.end))}`}`).join(', ')}` : '',
    b.selected ? ', 선택됨' : '',
  ].join('');
const linkText = (l: LinkInfo, write: Lengths): string =>
  `${l.name} (${LINKS[l.type]}${l.lag ? `, 지연 ${l.lagUnit === 'percent' ? `${l.lag}%` : l.lagUnit === 'elapsed' ? `경과 시간 ${write.clock(l.lag)}` : write.work(l.lag)}` : ''}${l.unscheduled ? ', 일정 없음' : ''})`;
const others = (count: number): string => (count ? `, 다른 작업 ${count}개 이동` : '');

const gantt: LanguagePack['gantt'] = {
  timeline: '타임라인',
  splitter: '그리드와 타임라인 크기 조절',
  bar: (b, write = LENGTHS) =>
    b.single
      ? `${b.name}, ${b.kind === 'milestone' ? '마일스톤, ' : ''}${datesText(b)}, ${b.single === 'end' ? '시작' : '종료'} 없음${restText(b, write)}`
      : b.kind === 'milestone'
        ? `${b.name}, 마일스톤, ${startText(b)}${restText(b, write)}`
        : `${b.name}, ${b.kind === 'summary' ? '요약 작업, ' : ''}${datesText(b)}, 기간 ${lengthText(b, write)}${b.hidden ? `, 표시하지 않은 시간 ${write.clock(b.hidden)}` : ''}${b.segments ? `, 구간 ${b.segments}개` : ''}${restText(b, write)}${b.rollup?.length ? `, 포함된 작업 ${b.rollup.map((r) => `${r.name} ${r.start === r.end ? dateText(b, r.start) : range(dateText(b, r.start), dateText(b, r.end, true))}`).join(', ')}` : ''}`,
  segment: (s, write = LENGTHS) => `구간 ${s.count}개 중 ${s.index}번째, 시작 ${formatMinute(s.start)}, 종료 ${formatMinute(s.end)}, 기간 ${lengthText(s, write)}`,
  links: (p, s, write = LENGTHS) => [p.length ? `선행 작업 ${p.map((l) => linkText(l, write)).join(', ')}.` : '', s.length ? `후행 작업 ${s.map((l) => linkText(l, write)).join(', ')}.` : ''].filter(Boolean).join(' '),
  affected: (n) => `작업 ${n}개 이동`,
  moveMode: (b) =>
    b.single
      ? `${b.name} 이동 중, ${b.single === 'end' ? '시작' : '종료'} 없음. 화살표 키로 ${object(b.single === 'end' ? '종료' : '시작')} 한 칸 이동, Enter로 저장, Escape로 취소.`
      : `${b.name} 이동 중. 화살표 키로 한 칸 이동, Shift+화살표 키로 종료 변경, Alt+화살표 키로 시작 변경, Enter로 저장, Escape로 취소.`,
  editAt: (b, n, mode, write = LENGTHS) =>
    `${mode === 'resize-end' ? `종료 ${endText(b)}, 기간 ${lengthText(b, write)}` : mode === 'resize-start' ? `시작 ${startText(b)}, 기간 ${lengthText(b, write)}` : datesText(b)}${others(n)}`,
  saved: (b, n) => `${b.name} 저장됨, ${datesText(b)}${others(n)}`,
  finishMoved: (before, after) => `프로젝트 완료 ${before}에서 ${toward(after)} 변경`,
  linked: (a, b, t) => `${a}에서 ${toward(b)} 연결됨, ${LINKS[t]}`,
  linkSelected: (a, b, t) => `${a}에서 ${toward(b)} 가는 연결, ${LINKS[t]}. Delete로 삭제, Escape로 선택 해제.`,
  loadSelected: (tasks) => `작업 ${tasks.length}개${tasks.length ? ': ' : ''}${tasks.slice(0, 5).join(', ')}${tasks.length > 5 ? ` 외 ${tasks.length - 5}개` : ''}`,
  unlinked: (n, a, b, t) => (n > 1 ? `연결 ${n}개 삭제됨` : `${a}에서 ${toward(b)} 가는 연결 삭제됨, ${LINKS[t]}`),
  unlink: '연결 삭제',
  legend: (part) =>
    ({
      task: '작업',
      critical: '주공정 작업',
      summary: '요약 작업',
      milestone: '마일스톤',
      progress: '진행률',
      actual: '완료한 작업',
      baseline: '기준선',
      alternative: '대안 일정',
      slack: '여유 시간',
      deadline: '마감일',
      link: '연결',
      today: '오늘',
      statusDate: '상태 기준일',
      progressLine: '진행선',
    })[part],
  cancelled: (name) => `취소됨, ${name} 변경 없음`,
  linkMode: (source) => `${source}에서 연결 중. 위쪽, 아래쪽 화살표로 후행 작업 선택, 왼쪽, 오른쪽 화살표로 유형 변경, Enter로 저장, Escape로 취소.`,
  linkAt: (a, b, t) => `${a}에서 ${toward(b)}, ${LINKS[t]}`,
  statusDate: (at, project) => `${project === undefined ? '' : `${project} `}상태 기준일 ${formatMinute(at)}`,
  progressMode: (b, p) => `${b.name} 진행률 변경 중, ${percent(p)}. 화살표 키로 10%씩, Shift+화살표 키로 1%씩 변경, Enter로 저장, Escape로 취소.`,
  progressAt: percent,
  progressSaved: (name, p) => `${name} 저장됨, 진행률 ${percent(p)}`,
  moved: (name, place, target) => `${name} 이동됨: ${target} ${place === 'before' ? '앞' : place === 'after' ? '뒤' : '안'}`,
  copied: (count) => `작업 ${count}개 복사됨`,
  cut: (count) => `작업 ${count}개 잘라냄. 붙여 넣으면 이동함`,
  pasted: (count, links) => `작업 ${count}개${links ? `, 연결 ${links}개` : ''} 붙여 넣음`,
  pasteNothing: '붙여 넣을 작업 없음',
  history,
  zoom: (level) => `확대 단계 ${level}`,
  cannotSplit: (name) => `분할 안 됨: 그 시각의 한쪽에 ${name} 작업 시간이 없음`,
  alternativeShown: (n) => `대안 일정 표시됨, 작업 ${n}개`,
  alternativeCleared: '대안 일정 지움',
  recalculated: (n) => `다시 계산됨, ${n ? `작업 ${n}개 변경` : '변경된 작업 없음'}`,
  loadPanel: '자원 부하',
  load: (l, write = LENGTHS) => `${l.resource}, ${formatMinute(l.start)}, ${write.work(l.available)} 중 ${write.work(l.load)}${l.over ? ', 초과 할당' : ''}`,
  quarter: (quarter, year) => `${year}년 ${quarter}분기`,
  groupDates: (start, end, dateOnly) => range(dateOnly ? dayOf(start) : formatMinute(start), dateOnly ? dayOf((end - 1) as Minute) : formatMinute(end)),
  resourceColumn: '자원',
  wbsColumn: 'WBS',
  predecessorColumn: '선행 작업',
  durationColumn: '기간',
  notDuration: (text) => `${text}: 1일 4시간 같은 기간이 아님`,
  notElapsed: (text) => `${text}: 이 작업에는 경과 시간을 쓸 수 없음`,
  baselineColumn: (side, name) => `${name === undefined ? '' : `${name} `}${{ start: '시작', end: '종료', duration: '기간' }[side]} 차이`,
  newTask: '새 작업',
  branchLoading: '하위 작업 불러오는 중',
  branchFailed: '하위 작업을 불러오지 못함',
  notPredecessor: (item, text, problem) => `${item}번째 항목 ${text}: ${problem === 'task' ? '그 이름의 작업이 없음' : problem === 'type' ? '유형이 FS, SS, FF, SF 중 하나가 아님' : '지연이 +1일, -4시간 같은 기간이 아님'}`,
  unknownResource: (name) => `${name}: 그 이름의 자원이 없음`,
  notUnits: (text) => `${text}: 50% 같은 할당률이 아님`,
  units: shared.units,
  elapsed: '경과',
  refused(r, name) {
    const why = (): string => {
      switch (r.kind) {
        case 'duplicate':
          return '이미 있는 연결';
        case 'self':
          return '작업을 자기 자신에 연결할 수 없음';
        case 'subtree':
          return '작업을 자신의 하위로 이동할 수 없음';
        case 'cycle':
          return `연결이 순환함 ${[...(r.cycles[0]?.tasks ?? []), r.cycles[0]?.tasks[0]].filter((t) => t !== undefined).map(name).join(' > ')}`;
        case 'conflict':
          return `다음 작업과 충돌함: ${r.conflicts.map((c) => name(c.task)).join(', ')}`;
        case 'end-before-start':
          return `종료가 시작보다 빨라지는 작업: ${r.tasks.map(name).join(', ')}`;
        case 'no-working-time':
          return `작업 시간이 없어지는 작업: ${r.tasks.map(name).join(', ')}`;
        case 'actual':
          return `이미 시작했거나 완료한 작업: ${r.tasks.map(name).join(', ')}`;
      }
    };
    return `저장 안 됨: ${why()}`;
  },
  readOnly: (name) => `${name}: 읽기 전용`,
  cannotDrop: (name) => `${object(name)} 여기에 놓을 수 없음`,
  overlap: (task, resource, start, end) => `저장 안 됨: ${resource}에서 ${subject(task)} 겹침, ${range(formatMinute(start), formatMinute(end))}`,
  conflictTitle: '일정 충돌',
  conflictText: (task, c, to) => `여기에 놓으면 ${task} 작업이 제약 조건(${constraintText(c.type, formatMinute(c.date))})을 벗어나 ${toward(formatMinute(to))} 이동합니다.`,
  conflictCancel: '취소',
  conflictRemove: (n) => (n === 1 ? '제약 조건 제거' : `제약 조건 ${n}개 제거`),
  conflictMove: (n) => (n === 1 ? '제약 조건을 새 날짜로 이동' : `제약 조건 ${n}개를 새 날짜로 이동`),
  editTask: (name) => `${name} 편집`,
  save: '저장',
  nameField: '이름',
  datesField: '날짜',
  progressField: '진행률(%)',
  constraintField: '제약 조건',
  noConstraint: '없음',
  constraintDate: '제약 날짜',
  secondConstraintField: '두 번째 제약 조건',
  secondConstraintDate: '두 번째 제약 날짜',
  constraintName: (type) => constraintText(type, '지정일'),
  editSaved: (name, n) => `${name} 저장됨${others(n)}`,
  generalSection: '일반',
  assignmentSection: '할당',
  linkSection: '의존 관계',
  calendarSection: '달력과 제약 조건',
  unitsField: '할당률 (%)',
  workField: '작업량',
  totalWork: '총 작업량',
  taskField: '작업',
  linkTypeField: '유형',
  lagField: '지연',
  linkTypeName: (type) => LINKS[type],
  successorField: '후행 작업',
  addAssignment: '자원 추가',
  addPredecessor: '선행 작업 추가',
  addSuccessor: '후행 작업 추가',
  removeRow: (name) => `${name} 제거`,
  calendarField: '달력',
  ownCalendarNone: '기본 달력',
  calendarName: (key) => key,
  saveEffect: ({ dates, finish, moves, writes }) =>
    [dates && `저장 후 시작 ${dates.start}, 완료 ${dates.end}.`, moves.length > 0 && `함께 이동: ${someOf(moves)}.`, finish && `프로젝트 완료 ${finish.before}에서 ${toward(finish.after)} 변경.`, writes.length > 0 && `연결 변경: ${someOf(writes)}.`].filter(Boolean).join(' '),
  notHours: (text) => `${text}: 4, 4시간 30분 같은 시간이 아님`,
  planChange: (kind) => ({ added: '추가됨', removed: '삭제됨', moved: '이동됨', changed: '변경됨' })[kind],
  planColumn: (column) => ({ change: '변경', before: '이전', after: '이후' })[column],
  planField: (field) =>
    ({ name: '이름', kind: '종류', parent: '요약 작업', dates: '날짜', duration: '기간', segments: '분할', progress: '진행률', constraint: '제약 조건', secondConstraint: '두 번째 제약 조건', calendar: '달력', deadline: '기한', manual: '수동 일정', active: '활성', actualStart: '실제 시작', actualEnd: '실제 종료', remaining: '남은 작업량', work: '작업량', fixed: '고정 값', projectKey: '프로젝트', predecessors: '선행 작업', assignments: '자원' })[field],
  planFlag: (on) => (on ? '예' : '아니요'),
  planRestored: (count, moved, left) => `${count ? `작업 ${count}개 되살림` : '되살린 작업 없음'}${others(moved)}${left ? `, ${left}건은 되살리지 못함` : ''}`,
  planLeft: ({ kind, task, other, fields }) =>
    ({
      link: `${task}: ${other} 작업이 없어 연결을 뺌`,
      assignment: `${task}: ${other} 자원이 없어 배정을 뺌`,
      parent: `${task}: ${other} 작업이 없어 요약 작업 없음`,
      loop: `${task}: ${other} 작업이 자신의 하위 작업이라 그리로 옮기지 않음`,
      children: `${task}: 남는 하위 작업이 있어 삭제하지 않음`,
      locked: `${task}: 읽기 전용`,
      schedule: `${task}: 자동 일정으로 다른 값이 됨: ${fields?.join(', ')}`,
    })[kind],
  levelReason: (reason, task) =>
    `${task}: ${{
      started: '이미 시작함',
      pinned: '날짜가 고정됨',
      split: '나뉘어 있음',
      early: '평준화 기간보다 먼저 시작함',
      capacity: '평준화 기간 어디에서도 가용량을 넘음',
      slack: '빈자리까지 옮길 여유가 없음',
      schedule: '빈자리로 옮기면 제약을 어김',
      range: '평준화 기간에 빈자리가 없음',
      pushed: '이제 평준화 기간보다 늦게 끝남',
    }[reason]}`,
  totals: '합계',
  total: (t) => `${t.label}, ${t.from}${t.to ? ` ~ ${t.to}` : ''}${t.value && `: ${t.value}`}${t.need ? ` / 필요 ${t.need}` : ''}${t.short ? `, ${t.short} 부족` : ''}`,
  totalFrom: '시작',
  totalTo: '끝',
  totalNeed: (label) => `${label} 필요량`,
  shownRange: '표시 범위',
  shown: (from, to) => `${from} ~ ${to}`,
  zoomIn: '확대',
  zoomOut: '축소',
  jumpTo: (name, from) => `${name}(${from}) 작업으로 이동`,
  jumped: (name, from, to) => `${name}, ${from} ~ ${to}, 화면에 표시됨`,
};

type View = Parameters<LanguagePack['scheduler']['view']>[0];
const VIEWS: Readonly<Record<View, string>> = {
  day: '일',
  week: '주',
  'week-agenda': '주간 목록',
  'month-list': '월간 목록',
  'day-timeline': '일별 타임라인',
  month: '월',
  year: '연도',
  agenda: '목록',
  grid: '그리드',
  'resource-day': '자원별 일',
  'resource-week': '자원별 주',
  'resource-two-weeks': '자원별 2주',
  'resource-month': '자원별 월',
  'resource-period': '자원별 기간',
  units: '자원 열',
  'units-period': '날짜별 자원 열',
  period: '기간',
};
/** The length a step of a view goes by. */
const step = (view: View, days: number): string =>
  view === 'agenda' ? `${days}일` : view === 'units' || view.endsWith('day') ? '날' : view === 'grid' || view === 'month-list' || view.endsWith('month') ? '달' : view === 'resource-two-weeks' ? '2주' : view === 'year' ? '해' : view.endsWith('period') ? '기간' : '주';
const nth = (n: number): string => (n === -1 ? '마지막' : n < 0 ? `끝에서 ${-n}번째` : `${n}번째`);
const SHIFT = ', Shift와 함께 누르면 종료 변경';
const EVENT_KEYS = 'F2로 편집, Delete로 삭제.';
const place = (resource: string | undefined): string => (resource === undefined ? '' : `${resource}, `);

const scheduler: LanguagePack['scheduler'] = {
  scheduler: '스케줄러',
  viewGroup: '보기',
  groups: '그룹',
  readOnlyGroup: '읽기 전용',
  readOnly: (title) => `${title}: 읽기 전용`,
  cannotDrop: (title) => `${object(title)} 여기에 놓을 수 없음`,
  repeating: (title) => `${title}: 반복 일정. 시각은 캘린더 보기에서 변경하세요`,
  today: '오늘',
  view: (view) => VIEWS[view],
  previous: (view, days) => `이전 ${step(view, days)}`,
  next: (view, days) => `다음 ${step(view, days)}`,
  weeks: (count, part) => (part === 'previous' ? `이전 ${count}주` : part === 'next' ? `다음 ${count}주` : `${count}주`),
  weeksEdge: (side, count, title, when) => `${count}주 보기의 ${side === 'start' ? '시작' : '끝'}. ${title}, ${when}`,
  viewShown: (view, title) => `${VIEWS[view]} 보기, ${title}`,
  help(layout, snap, create) {
    const slot = (arrows: string): string => `Escape를 누르면 일정의 시간 칸으로 이동하며, 칸에서는 ${arrows}${create ? ', Enter로 새 일정' : ''}, E 또는 Shift+E로 다음 또는 이전 일정으로 이동.`;
    const pick = (moves: string): string => `Space로 일정 선택, Enter로 일정 잡기: ${moves}. ${EVENT_KEYS}`;
    switch (layout) {
      case 'time':
        return `화살표 키로 다른 날과 종일 행까지 일정 사이를 이동. Space로 일정 선택, Enter로 일정을 잡아 이동. ${EVENT_KEYS} ${slot(`화살표 키로 ${snap}분 또는 하루씩 이동`)}`;
      case 'month':
        return `화살표 키로 날짜 사이 또는 일정 사이를 이동, Home과 End로 그날의 첫 일정과 마지막 일정으로 이동. Space로 일정 선택, Enter로 일정을 잡아 이동, 이동 중 Shift+화살표 키로 종료 변경. ${EVENT_KEYS} Escape를 누르면 일정의 날짜로 이동하며, 날짜에서는 E 또는 Shift+E로 다음 또는 이전 일정으로 이동${create ? ', Enter로 새 일정' : ''}.`;
      case 'year':
        return '화살표 키로 날짜 사이, Page Up과 Page Down으로 월 사이를 이동. 날짜에서 Enter 또는 Space를 누르면 그날의 일정 표시.';
      case 'timeline':
        return `왼쪽, 오른쪽 화살표로 한 자원의 일정 사이, 위쪽, 아래쪽 화살표로 다른 자원의 가까운 일정으로 이동. ${pick('왼쪽, 오른쪽 화살표로 시간 이동, Shift와 함께 누르면 종료 변경, 위쪽, 아래쪽 화살표로 다른 자원으로 이동')} ${slot('화살표 키로 한 칸 또는 한 자원씩 이동')}`;
      case 'units':
        return `위쪽, 아래쪽 화살표로 한 자원의 일정 사이와 종일 행, 왼쪽, 오른쪽 화살표로 다른 자원의 가까운 일정으로 이동. ${pick(`위쪽, 아래쪽 화살표로 ${snap}분씩 이동, Shift와 함께 누르면 종료 변경, 왼쪽, 오른쪽 화살표로 다른 자원으로 이동`)} ${slot(`위쪽, 아래쪽 화살표로 ${snap}분씩, 왼쪽, 오른쪽 화살표로 다른 자원으로 이동`)}`;
      case 'units-period':
        return `열 하나는 하루의 자원 하나임. 위쪽, 아래쪽 화살표로 한 열의 일정 사이와 종일 행, 왼쪽, 오른쪽 화살표로 다른 열의 가까운 일정으로, Ctrl이나 Cmd와 함께 누르면 다음 날짜나 자원의 같은 열로 이동. ${pick(`위쪽, 아래쪽 화살표로 ${snap}분씩 이동, Shift와 함께 누르면 종료 변경, 왼쪽, 오른쪽 화살표로 다른 열로 이동`)} ${slot(`위쪽, 아래쪽 화살표로 ${snap}분씩, 왼쪽, 오른쪽 화살표로 다른 열로 이동`)}`;
      case 'day-timeline':
        return `왼쪽, 오른쪽 화살표로 그날의 일정 사이, 위쪽, 아래쪽 화살표로 다른 날의 가까운 일정으로 이동. ${pick(`왼쪽, 오른쪽 화살표로 ${snap}분씩 이동, Shift와 함께 누르면 종료 변경, 위쪽, 아래쪽 화살표로 하루씩 이동`)} ${slot(`왼쪽, 오른쪽 화살표로 ${snap}분씩, 위쪽, 아래쪽 화살표로 하루씩 이동`)}`;
      case 'agenda':
        return '위쪽, 아래쪽 화살표로 일정 사이를 이동. Space로 일정 선택, Enter 또는 F2로 편집, Delete로 삭제.';
    }
  },
  time: '시각',
  times: '시각',
  allDay: '종일',
  period: range,
  allDayPeriod: (days) => `${days}, 종일`,
  selected: '선택됨',
  slot: (when, resource) => `시간 칸, ${place(resource)}${when}`,
  total: (when, total) => `${when}, 합계 ${total}`,
  folded: (resource, collapsed, count) => `${resource} ${collapsed ? '접힘' : '펼쳐짐'}, 자원 ${count}개`,
  foldKeys: '빼기 키로 행의 그룹 접기, 더하기 키로 펼치기.',
  more: (count) => `+${count}개`,
  moreEvents: (count, when) => `+${count}개 일정 더 보기, ${when}`,
  moreOnDay: (count, day) => `${day} 일정 ${count}개 더 보기`,
  yearDay: (day, count) => `${day}, 일정 ${count}개`,
  monthListKeys: '화살표 키로 날짜를 선택하고, Home과 End로 그 주의 첫날과 마지막 날을, Page Up과 Page Down으로 다른 달의 같은 날을 선택합니다. Enter로 그날의 일정으로 이동하고 Esc로 돌아옵니다.',
  monthScrollKeys: 'Page Up과 Page Down으로 다른 달의 같은 날로 이동합니다. 주는 끝없이 이어집니다.',
  noEvents: '일정 없음',
  until: (at) => `${at}까지`,
  continues: (day, before, after) => `${day} 부분, ${before && after ? '전날부터 다음 날까지' : before ? '전날부터' : '다음 날까지'} 이어짐`,
  ends: (day) => `${day} 종료`,
  unassigned: '미지정',
  resource: '자원',
  repeats(r) {
    if (!r) return '반복';
    const [one, many] = ({ YEARLY: ['매년', '년'], MONTHLY: ['매월', '개월'], WEEKLY: ['매주', '주'], DAILY: ['매일', '일'], HOURLY: ['매시간', '시간'], MINUTELY: ['매분', '분'] } as const)[r.freq];
    return `${[
      r.interval === 1 ? one : `${r.interval}${many}마다`,
      r.days.map((d) => (d.nth === undefined ? d.name : `${nth(d.nth)} ${d.name}`)).join(', '),
      r.monthDays.length ? `${r.monthDays.join(', ')}일` : '',
    ]
      .filter(Boolean)
      .join(' ')} 반복${r.count !== undefined ? `, ${r.count}회` : r.until !== undefined ? `, ${r.until}까지` : ''}`;
  },
  newEvent: '새 일정',
  keys(k) {
    const shift = k.resize ? SHIFT : '';
    const sideways = '왼쪽, 오른쪽 화살표로';
    const upright = '위쪽, 아래쪽 화살표로';
    if (k.units) {
      const across = k.rows ? `${sideways} ${k.columns ? '다음 열로 이동, Ctrl이나 Cmd와 함께 누르면 다음 날짜나 자원의 같은 열로 이동' : '다른 자원으로 이동'}` : '';
      if (k.layout !== 'time') return across || '화살표 키로 이동할 수 없음';
      return `${upright} ${k.snap}분씩 이동${shift}${across ? `, ${across}` : ''}`;
    }
    if (k.days) return k.layout === 'time' ? `${sideways} ${k.snap}분씩 이동${shift}, ${upright} 하루씩 이동` : `화살표 키로 하루씩 이동${shift}`;
    if (k.lane) return `${sideways} ${k.layout === 'time' ? `${k.snap}분` : '하루'}씩 이동${shift}${k.rows ? `, ${upright} 다른 자원으로 이동` : ''}`;
    if (k.layout === 'time') return `${upright} ${k.snap}분씩 이동${shift}, ${sideways} 하루씩 이동`;
    return k.layout === 'month' ? `화살표 키로 하루 또는 한 주씩 이동${shift}` : `${sideways} 하루씩 이동${shift}`;
  },
  moving: (title, keys) => `${title} 이동 중. ${keys}. Enter로 놓기, Escape로 취소.`,
  creating: (when, keys, resource) => `새 일정, ${place(resource)}${when}. ${keys}. Enter로 만들기, Escape로 취소.`,
  edge: (side, view, title, when) => `${VIEWS[view]} 보기의 ${side === 'start' ? '시작' : '끝'}. ${title}, ${when}`,
  createCancelled: '만들기 취소됨',
  moveCancelled: '이동 취소됨',
  keepsResources: (title) => `${title}: 반복 일정이라 자원을 그대로 유지`,
  created: (when, resource, denied) => `일정 만듦, ${place(resource)}${when}${denied === undefined ? '' : `, ${denied}에는 할당 안 됨`}`,
  moved: (title, when, resource) => `${title} 이동됨: ${place(resource)}${when}`,
  copied: (count) => `일정 ${count}개 복사됨`,
  pasted: (count) => `일정 ${count}개 붙여 넣음`,
  pasteNothing: '붙여 넣을 일정 없음',
  group: (title, count) => `${title} 외 ${count}개`,
  notMoved: (title, resource) => `이동 안 됨: ${object(title)} ${toward(resource)} 옮길 수 없음`,
  overlap: (title, resource, when) => `이동 안 됨: ${resource}에서 ${subject(title)} 겹침, ${when}`,
  blocked: (when) => `사용할 수 없음: ${when} 차단됨`,
  refused: (title) => `저장 안 됨: ${title} 변경이 거부됨`,
  recurring: (action) => (action === 'edit' ? '반복 일정 편집' : '반복 일정 삭제'),
  scopePrompt: (action, title) => (action === 'edit' ? `${title} 변경을 적용할 범위:` : `${title} 삭제 범위:`),
  scope: (scope) => ({ this: '이 일정만', following: '이 일정과 이후 일정', all: '모든 일정' })[scope],
  scopeRefused: (label) => `"${label}"에는 적용할 수 없음: 둘째 화요일을 하루 옮기는 경우처럼 반복 규칙으로 나타낼 수 없는 이동입니다. 다른 범위를 선택하거나 취소하세요.`,
  rdateRefused: (label) => `"${label}"에는 적용할 수 없음: 따로 추가한 날짜에도 반복되며, 이 범위로는 그 날짜를 변경할 수 없습니다. 다른 범위를 선택하거나 취소하세요.`,
  exceptionsLost: (label, n) => `"${label}"을(를) 적용하면 따로 수정한 일정 중 새 규칙에 없는 ${n}개가 삭제됩니다. 계속하려면 다시 선택하세요.`,
  editEvent: (title) => `${title} 편집`,
  saved: (title) => `${title} 저장됨`,
  deleted: (title) => `${title} 삭제됨`,
  delete: '삭제',
  cancel: '취소',
  save: '저장',
  loading: '일정 불러오는 중…',
  loadError: (message) => `일정을 불러오지 못함: ${message}`,
  retry: '다시 시도',
  titleField: '제목',
  startField: '시작',
  endField: '종료',
  dateField: '날짜',
  timeField: '시각',
  allDayField: '종일',
  resourceField: '자원',
  memberField: '캘린더',
  recurrenceField: '반복 규칙',
  buffers: (before, after) => [before && `앞 ${before}분`, after && `뒤 ${after}분`].filter(Boolean).join(', '),
  bufferBeforeField: '앞 여유(분)',
  bufferAfterField: '뒤 여유(분)',
  zoneField: '시간대',
  links: (before, after) => [before.length ? `선행 일정 ${before.join(', ')}` : '', after.length ? `후행 일정 ${after.join(', ')}` : ''].filter(Boolean).join(', '),
  linkKeys: '일정에서 L을 누르면 다른 일정에 연결, K로 다음 연결 선택.',
  linkMode: (source) => `${source}에서 연결 중. 위쪽, 아래쪽 화살표로 후행 일정 선택, Page Up과 Page Down으로 다른 행의 일정 선택, 왼쪽, 오른쪽 화살표로 유형 변경, Enter로 저장, Escape로 취소.`,
  linkAt: (a, b, t) => `${a}에서 ${toward(b)}, ${LINKS[t]}`,
  linkRefused: (why, a, b, circle) =>
    `연결 안 됨: ${why === 'self' ? '일정을 자기 자신에 연결할 수 없음' : why === 'duplicate' ? `${a}에서 ${toward(b)} 가는 연결이 이미 있음` : why === 'cycle' ? `연결이 순환함: ${circle.join(', ')}` : `${object(a)} ${b}에 연결할 수 없음`}`,
  linkCancelled: '연결 취소됨',
  linked: (a, b, t) => `${a}에서 ${toward(b)} 연결됨, ${LINKS[t]}`,
  linkSelected: (a, b, t) => `${a}에서 ${toward(b)} 가는 연결, ${LINKS[t]}. Delete로 삭제, Escape로 선택 해제.`,
  unlinked: (n, a, b, t) => (n > 1 ? `연결 ${n}개 삭제됨` : `${a}에서 ${toward(b)} 가는 연결 삭제됨, ${LINKS[t]}`),
  unlink: '연결 삭제',
};

const kanban: LanguagePack['kanban'] = {
  board: '칸반 보드',
  help: (editable, related) =>
    `Space로 카드 또는 선택한 카드 잡기, 화살표 키로 이동, Space로 놓기, Escape로 취소. Control+Space로 선택.${editable ? ' Enter로 카드 편집.' : ''}${related ? ' R로 다음 관련 카드, Shift+R로 이전 관련 카드로 이동.' : ''}`,
  selected: '선택됨',
  dropPosition: '놓을 위치',
  card: '카드',
  wip: (state, inLane) => `${inLane ? '레인 ' : ''}${{ at: '한도 도달', over: '한도 초과', blocked: '차단됨' }[state]}`,
  column: (label, count, limit, state) => `${label}, 카드 ${count}개${limit === null ? '' : ` / 한도 ${limit}개`}${state && `, ${state}`}`,
  lane: (label, count) => `${label}, 카드 ${count}개`,
  toggleColumn: (collapsed, label) => `${label} 열 ${collapsed ? '펼치기' : '접기'}`,
  toggleLane: (collapsed, label) => `${label} 레인 ${collapsed ? '펼치기' : '접기'}`,
  cell: (name, shown, count, limit, state) => `${name}, 카드 ${count}개${shown < count ? ` 중 ${shown}개 표시` : ''}${limit === null ? '' : `, 한도 ${limit}개`}${state && `, ${state}`}`,
  position: (name, index, of) => `${name}, ${of}개 중 ${index}번째.`,
  refused(r, at) {
    switch (r.kind) {
      case 'wip':
        return `${at} 한도는 카드 ${r.limit}개이며, 이동하면 ${r.count}개가 됩니다.`;
      case 'unknown-column':
        return `${String(r.column)}: 카드를 옮길 수 있는 열이 아닙니다.`;
      case 'unknown-lane':
        return `${String(r.lane)}: 카드를 옮길 수 있는 레인이 아닙니다.`;
      case 'unknown-card':
        return '이동하던 카드가 더 이상 없습니다.';
      case 'stale':
        return '이동하는 동안 보드가 변경되었습니다. 다시 시도하세요.';
      case 'not-allowed':
        return '이 카드는 여기에 놓을 수 없습니다.';
    }
  },
  dropBlocked: (why) => `여기에 놓을 수 없음. ${why}`,
  readOnly: (name) => `${name}: 읽기 전용`,
  cards: (count) => `카드 ${count}개`,
  pickedUp: (name, position) => `${name} 잡음. ${position} 화살표 키로 이동, Space로 놓기, Escape로 취소.`,
  dropped: (name, position) => `${name} 놓음: ${position}`,
  notMoved: (name, position) => `${name} 이동 안 됨: 그대로 ${position}`,
  cannotMove: (name, why) => `${object(name)} 이동할 수 없음. ${why}`,
  writeFailed: reason,
  moveCancelled: '이동 취소됨.',
  sorted: '정렬된 보드: 셀 안에서는 카드의 정렬 순서가 유지됩니다.',
  history,
  selection: (selected, count) => `${selected ? '선택됨' : '선택 해제됨'}, 총 ${count}개 선택.`,
  editCard: (name) => `${name} 편집`,
  related: (count) => `관련 카드 ${count}개`,
  relatedCard: (index, of) => `관련 카드 ${of}개 중 ${index}번째.`,
  noRelated: '표시된 관련 카드 없음.',
  addRelation: '관련 카드 추가',
  relation: (name, kind) => (kind === undefined ? name : `${name} (${kind})`),
  missingCard: (id) => `없는 카드 ${String(id)}`,
  removeRelation: (relation) => `${relation} 제거`,
  relationChanged: (added, relation) => `${relation} ${added ? '추가됨' : '제거됨'}.`,
  editDiscarded: '편집 취소됨: 카드가 삭제되었습니다.',
  overdue: '기한 지남',
  cancel: '취소',
  save: '저장',
  columnKeys: 'Control+Shift+왼쪽 또는 오른쪽 화살표로 열 이동, F2로 이름 변경.',
  columnName: (label) => `${label} 열 이름`,
  columnMoved: (label, position, count) => `${label} 열 이동됨, ${count}개 중 ${position}번째`,
  columnNotMoved: (label, position, count) => `${label} 열 이동 안 됨, ${count}개 중 ${position}번째`,
  columnRenamed: (from, to) => `열 이름 변경됨: ${from}에서 ${toward(to)}`,
  columnRefused: (label, why) => why || `${label} 열을 그렇게 변경할 수 없음`,
};

const PRESETS = { day: '일', week: '주', month: '월', quarter: '분기' } as const;
const STEPS = { day: '날', week: '주', month: '달', quarter: '분기' } as const;
const hours = (minutes: number): string => `${Math.round((minutes / 60) * 10) / 10}시간`;

const timelineView: LanguagePack['timelineView'] = {
  timeline: '타임라인',
  lane: '레인',
  none: '없음',
  today: '오늘',
  previous: (preset) => `이전 ${STEPS[preset]}`,
  next: (preset) => `다음 ${STEPS[preset]}`,
  preset: (preset) => PRESETS[preset],
  presets: '시간 단위',
  item: (title, when, lane) => `${title}, ${when}, ${lane}`,
  selected: '선택됨',
  predecessors: (titles) => `선행 항목 ${titles.join(', ')}`,
  untitled: '제목 없음',
  more: (count, lane, when) => `항목 ${count}개 더 보기, ${lane}, ${when}`,
  periods: '기간',
  period: (name, when) => `${name}, ${when}`,
  keys: '화살표 키로 항목 사이를 이동, Home과 End로 레인이나 목록의 처음과 끝, Page Up과 Page Down으로 한 쪽씩 이동. Space로 항목 선택, Enter로 잡아 이동, F2로 날짜와 레인 편집.',
  moving: (title, periods) =>
    `${title} 이동 중. 왼쪽, 오른쪽 화살표로 이동, Shift와 함께 누르면 종료, Alt와 함께 누르면 시작 변경. 위쪽, 아래쪽 화살표로 레인 변경${periods ? ', 맨 위 레인에서 위쪽 화살표를 누르면 기간으로 이동' : ''}. Enter로 놓기, Escape로 취소.`,
  edge: (side, preset, title, when) => `${STEPS[preset]}의 ${side === 'start' ? '시작' : '끝'}. ${title}, ${when}`,
  endUnchanged: (title, when) => `종료 변경 안 됨: ${title}, ${when}`,
  startUnchanged: (title, when) => `시작 변경 안 됨: ${title}, ${when}`,
  undated: '날짜 없음',
  moveCancelled: '이동 취소됨',
  moved: (title, when, to) => `이동됨: ${title}, ${when}, ${to}`,
  notMoved: (title, to) => `이동 안 됨: ${object(title)} ${toward(to)} 옮길 수 없음`,
  readOnly: (title) => `${title}: 읽기 전용`,
  cannotDrop: (title) => `${object(title)} 여기에 놓을 수 없음`,
  unschedule: '날짜 제거',
  unscheduled: (title) => `이동됨: ${title}, 날짜 없음`,
  cannotClear: (title) => `이동 안 됨: ${title} 날짜를 지울 수 없음`,
  refused: (title, to) => `이동 안 됨: ${toward(to)} 가는 ${title} 이동이 거부됨`,
  ambiguousTime,
  overlap: (title, lane, when) => `이동 안 됨: ${lane}에서 ${subject(title)} 겹침, ${when}`,
  load: (lane, when, load, available, over) => `${lane}, ${when}, ${hours(available)} 중 ${hours(load)}${over ? ', 초과 할당' : ''}`,
  sum: (lane, when, sum) => `${lane}, ${when}, 합계 ${sum}`,
  overCount: (lane, count) => `${lane}에 초과 할당된 셀 ${count}개`,
  assigned: (when) => `할당 ${when}`,
  editItem: (title) => `${title} 편집`,
  dateField: '날짜',
  timeField: '시각',
  save: '저장',
  cancel: '취소',
  loading: '항목 불러오는 중…',
  loadError: (message) => `항목을 불러오지 못함: ${message}`,
  retry: '다시 시도',
};

const workCalendar: LanguagePack['workCalendar'] = {
  week: '주간 근무 시간',
  exceptions: '휴일 및 예외',
  ranges: '기간별 근무 시간',
  dayOff: '휴무',
  add: '시간 추가',
  remove: '제거',
  edit: '편집',
  set: '적용',
  cancel: '취소',
  start: '시작',
  end: '종료',
  from: '첫날',
  to: '마지막 날',
  name: '이름',
  also: '같은 시간을 적용할 요일',
  addException: '예외 추가',
  addRange: '기간 추가',
  working: '근무일',
  year: '연도',
  total: (count) => `${count}시간`,
  action: (verb, what) => `${what} ${verb}`,
  incomplete: '시작과 종료를 모두 입력하세요.',
  incompleteDate: '첫날과 마지막 날을 모두 입력하세요.',
  emptyHours: '시작과 종료가 같습니다.',
  overnight: (start, midnight, end) => `자정을 넘깁니다. 이 날에 ${range(start, midnight)}, 다음 날에 ${range(midnight, end)}로 나누어 입력하세요.`,
  overlapHours: '이 날의 다른 시간과 겹칩니다.',
  overlap: (what) => `${joined(what)} 겹칩니다.`,
  backwards: '마지막 날이 첫날보다 빠릅니다.',
  tooLong: '1년보다 깁니다. 기간별 근무 시간을 사용하세요.',
  tooLongRange: '100년보다 깁니다.',
  pending: '먼저 이 항목을 적용하거나 취소하세요.',
  noWork: '이 캘린더에는 근무 시간이 없어 작업을 배치할 수 없습니다.',
  yearly: '매년',
  untilYear: '마지막 연도',
  writes: (years, days) => `${years}년 동안 해마다 한 번씩, 모두 ${days}일을 씁니다.`,
  removeYearly: '모든 연도에서 제거',
  badYear: '첫날의 연도부터 9999까지의 연도를 입력하세요.',
};

/** The one mark a view of the kit sets itself. Any other, and every kind, is the app's own text. */
const mark = (name: string): string => (name === 'critical' ? '주공정' : name);

/** What the graph waits for a press on. */
const PRESS = {
  connect: '연결할 노드를 누르세요',
  parent: '새 상위 노드를 누르세요. 빈 곳을 누르면 상위 노드가 없어집니다',
  end: '이 끝을 연결할 노드를 누르세요',
  move: '노드를 놓을 곳을 누르세요',
  resize: '이 변을 옮길 곳을 누르세요',
} as const;
/** The sides nodes line up at. */
const SIDE = { left: '왼쪽', center: '가로 가운데', right: '오른쪽', top: '위쪽', middle: '세로 가운데', bottom: '아래쪽' } as const;

/** The edges that went along with the nodes of an edit. */
const links = (edges: number): string => (edges ? `, 연결 ${edges}개` : '');
const graph: LanguagePack['graph'] = {
  graph: '그래프',
  help: '화살표 키로 그 방향의 가장 가까운 노드, Home과 End로 첫 노드와 마지막 노드로 이동. ]와 [로 나가는 연결과 들어오는 연결로 이동하며, 연결에서 Enter로 반대쪽 끝, Escape로 원래 노드로 이동. 더하기와 빼기 키로 확대와 축소. 노드에서 L로 연결 시작: 화살표 키로 대상 선택, K로 종류 선택, Enter로 연결, Escape로 취소. 연결에서 K로 종류 변경, Delete로 삭제, 편집기가 있으면 F2로 열기. 이동할 수 있는 노드에서 Enter로 이동 시작: 화살표 키로 이동, Enter로 저장, Escape로 취소. 크기를 조절할 수 있는 노드에서 R로 같은 방식으로 크기 조절. 노드에서 편집기가 있으면 F2로 열기, 노드를 추가할 수 있으면 N으로 추가. Space로 노드 선택 또는 선택 해제, Shift+Space로 마지막 노드부터 이어서 선택, 그룹 노드에서는 Space로 접기 또는 펼치기, Control+Space로 선택. 상자로 노드를 선택할 수 있으면 Control+A로 모든 노드 선택, Escape로 선택 해제. 선택한 노드를 이동하면 선택한 모든 노드가 함께 이동. 노드에서 Control+Enter로 앱에서 열기. 노드에서 P로 상위 노드 선택: 화살표 키로 선택, Enter로 저장, Delete로 상위 노드 제거, Escape로 취소.',
  zoom: (at) => `확대 ${at}`,
  edge: (source, target, kind, marks = []) => `${source}에서 ${toward(target)}${[...(kind === undefined ? [] : [kind]), ...marks.map(mark)].map((m) => `, ${m}`).join('')}`,
  portHelp: '연결하는 동안 O로 도착한 노드 또는 시작한 노드의 포트 선택.',
  port: (node, port) => `${node}, ${port}`,
  connectFrom: (source) => `${source}에서 연결 중`,
  connectCancelled: '연결 취소됨',
  saved: (edge) => `저장됨: ${edge}`,
  deleted: (edge) => `삭제됨: ${edge}`,
  deletedMerged: (edge, more, drawn) => `삭제됨: ${edge}, ${more}개가 아직 ${drawn} 연결로 표시됨`,
  refused: (refusal, edge) =>
    `저장 안 됨, ${refusal ? { self: '노드를 자기 자신에 연결할 수 없음', duplicate: '이미 있는 연결', cycle: '연결이 순환함', 'read-only': '연결은 읽기 전용' }[refusal.kind] : '변경이 거부됨'}: ${edge}`,
  save: '저장',
  remove: '삭제',
  cancel: '취소',
  moving: (node, x, y) => `${node} 이동 중, ${x}, ${y}`,
  moved: (node, x, y) => `${node} 이동됨: ${x}, ${y}`,
  nodes: (count) => `노드 ${count}개`,
  moveCancelled: '이동 취소됨',
  collapsed: (group, hidden) => `${group} 접힘, 안에 노드 ${hidden}개`,
  expanded: (group) => `${group} 펼쳐짐`,
  grouping: (node) => `${node}의 상위 노드 선택 중`,
  inGroup: (node, group) => (group === undefined ? `${node}, 상위 노드 없음` : `${group} 안의 ${node}`),
  groupCancelled: '상위 노드 변경 취소됨',
  parentReadOnly: (group) => `저장 안 됨, 여기서는 그룹이 읽기 전용: ${group}`,
  resizing: (node, width, height) => `${node} 크기 조절 중, 너비 ${width}, 높이 ${height}`,
  resized: (node, width, height) => `${node} 크기 조절됨: 너비 ${width}, 높이 ${height}`,
  resizeCancelled: '크기 조절 취소됨',
  edited: (node) => `${node} 저장됨`,
  add: '노드 추가',
  added: (label) => `${label} 추가됨`,
  table: '데이터 표',
  node: '노드',
  values: '값',
  incoming: '들어오는 연결',
  outgoing: '나가는 연결',
  end: (e) => {
    const more = [e.port, e.kind, ...e.marks.map(mark), e.values].filter((t) => t !== undefined && t !== '');
    return more.length ? `${e.name} (${more.join(', ')})` : e.name;
  },
  links: (incoming, outgoing) => [incoming.length ? `들어오는 연결 ${incoming.join(', ')}.` : '', outgoing.length ? `나가는 연결 ${outgoing.join(', ')}.` : ''].filter(Boolean).join(' '),
  readOnly: (node) => `${node}: 읽기 전용`,
  selected: '선택됨',
  selection: (selected, count) => `${selected ? '선택됨' : '선택 해제됨'}, 총 ${count}개 선택.`,
  historyHelp: 'Control+Z로 실행 취소, Shift를 더하면 다시 실행.',
  removalHelp: '노드에서 Delete로 노드와 그 연결을 삭제. 선택된 노드라면 선택한 모든 노드를 삭제.',
  clipboardHelp: 'Control+C로 노드 또는 선택한 노드 복사, Control+V로 붙여 넣기, Control+D로 복제. 노드를 삭제할 수 있으면 Control+X로 잘라내기.',
  history,
  removed: (node, edges) => `삭제됨: ${node}${links(edges)}`,
  copied: (node) => `복사됨: ${node}`,
  pasted: (node, edges) => `붙여 넣음: ${node}${links(edges)}`,
  pasteNothing: '붙여 넣을 노드 없음',
  reconnectHelp: '연결에서 S로 시작점, T로 끝점 이동: 화살표 키로 노드 선택, Enter로 저장, Escape로 취소.',
  reconnecting: (edge, end) => `${end === 'source' ? '시작점' : '끝점'} 이동 중: ${edge}`,
  cannotConnect: (edge) => `연결할 수 없음: ${edge}`,
  snapHelp: '노드를 이동하는 동안 Alt와 화살표 키로 1픽셀씩 이동. A로 선택한 노드를 맞추거나 같은 간격으로 배치.',
  lined: (side, node) => `${SIDE[side]} 맞춤 위치: ${node}`,
  align: '노드 맞춤',
  alignTo: (side) => `${SIDE[side]} 맞춤`,
  distribute: (axis) => `${axis === 'x' ? '가로' : '세로'} 간격을 같게`,
  aligned: (nodes, side) => `${SIDE[side]} 맞춤됨: ${nodes}`,
  distributed: (nodes, axis) => `${axis === 'x' ? '가로' : '세로'} 간격을 같게 배치됨: ${nodes}`,
  alignFew: '이동할 수 있는 노드를 두 개 이상 선택하세요',
  nodeToolbarHelp: '선택한 노드에서 Tab으로 작업 버튼으로 이동. 연결 또는 이동을 고른 뒤 대상을 누르거나 Enter로 완료, Escape로 취소.',
  nodeToolbar: (node) => `${node} 작업`,
  connectNode: '연결',
  moveNode: '이동',
  parentNode: '상위 노드 변경',
  duplicateNode: '복제',
  selectMore: '더 선택',
  pressTarget: (kind) => PRESS[kind],
  insertHelp: '연결에서 N으로 그 사이에 노드 추가.',
  insertNode: (edge) => `${edge} 사이에 노드 추가`,
  insertKind: '다음 노드로 가는 연결의 종류',
  inserted: (node, source, target) => `추가됨: ${node} (${source}, ${target} 사이)`,
  arranging: '그래프 배치 중…',
  arranged: '그래프 배치 완료',
  arrangeFailed: (error) => `그래프를 배치할 수 없음: ${reason(error)}`,
  retry: '다시 시도',
};

const pert: LanguagePack['pert'] = {
  duration: (work, day = 480, units = shared.units) => formatWorkDuration(work, day, units),
  values: (t) => {
    const kind = t.kind === 'summary' ? '요약 작업, ' : t.kind === 'milestone' ? '마일스톤, ' : '';
    if (t.start === undefined && t.end === undefined) return `${kind}일정 없음`;
    if (t.end === undefined) return `${kind}시작 ${t.start}, 종료 없음`;
    if (t.start === undefined) return `${kind}종료 ${t.end}, 시작 없음`;
    const dates = t.kind === 'milestone' ? t.start : `시작 ${t.start}, 종료 ${t.end}, 기간 ${t.duration}`;
    return `${kind}${dates}, ${t.scheduled ? `총 여유 시간 ${t.totalSlack}, 자유 여유 시간 ${t.freeSlack}${t.critical ? ', 주공정' : ''}` : '일정 없음'}`;
  },
  type: '유형',
  lag: '지연',
  notLag: '1일 4시간 같은 기간을 입력, 앞당기려면 -2시간',
  units: shared.units,
  elapsed: gantt.elapsed,
};

const values = (count: number, first: string, last: string, low: string, high: string): string => `값 ${count}개, 첫 값 ${first}, 마지막 값 ${last}, 최소 ${low}, 최대 ${high}`;
const all = (counts: readonly { readonly series: string; readonly count: number }[]): string => counts.map(({ series, count }) => `${series} ${count}`).join(', ');
const brushed = (point: string, from: string, to: string): string => `${point}. 선택됨 ${range(from, to)}`;

const chart: LanguagePack['chart'] = {
  chart: '차트',
  summary: (name, count, from, to) => `${name}, 값 ${count}개, ${range(from, to)}`,
  empty: (name) => `${name}, 값 없음`,
  changes: (name, from, to, counts) => `${name}, ${range(from, to)}, 마지막 ${all(counts)}`,
  totals: (name, from, to, counts) => `${name}, ${range(from, to)}, 합계 ${all(counts)}`,
  durations: (name, count, bin, to) => `${name}, 값 ${count}개, ${bin} 간격, 최대 ${to}`,
  series: (key) => key,
  today: (at) => `오늘: ${at}`,
  area: (label, from, to) => `${label}: ${range(from, to)}`,
  marked: (summary, parts) => [summary, ...parts].join('. '),
  ranges: '축 범위',
  cell: (date, value) => `${date}: ${value ?? '값 없음'}`,
  noValue: '값 없음',
  level: range,
  zoom: '표시 범위',
  shown: range,
  table: '데이터 표',
  time: '시각',
  duration: '기간',
  value: '값',
  span: range,
  point: (at, points) => [at, points.map(({ series, value }) => `${series} ${value}`).join(', ')].filter(Boolean).join(': '),
  brushed,
  trend: values,
};

const plot: LanguagePack['plot'] = {
  plot: '차트',
  summary: (name, parts) => [name, ...parts].join('. '),
  empty: (name) => `${name}, 값 없음`,
  emptyText: '데이터 없음',
  loading: (name) => `${name}, 불러오는 중`,
  loadingText: '불러오는 중…',
  table: '데이터 표',
  category: '범주',
  series: (n) => `계열 ${n}`,
  part: (series, head) => `${series}: ${head}`,
  point: (series, label, points) => `${label}, ${series}: ${points.join(', ')}`,
  noValue: '값 없음',
  zoom: (axis) => (axis === undefined ? '표시 범위' : `${axis} 표시 범위`),
  shown: range,
  brushed,
};

/** A series' part of the image's name: what it has, or that it has nothing. */
const described = (series: string, count: number, text: string): string => `${series}: ${count === 0 ? '값 없음' : text}`;
const describeLine = (series: string, count: number, first: string, last: string, low: string, high: string): string => described(series, count, values(count, first, last, low, high));
/** The texts of a color map's legend. */
const steps = { step: range, below: (high: string) => `${high} 미만`, above: (low: string) => `${low} 이상` };

const plotParts: LanguagePack['plotParts'] = {
  bar: { ...steps, describe: describeLine, start: '시작', end: '종료', range },
  boxPlot: {
    describe: (series, count, lowest, highest) => described(series, count, `상자 ${count}개, 중앙값 ${count === 1 ? lowest : range(lowest, highest)}`),
    low: '하한',
    q1: '제1사분위수',
    median: '중앙값',
    q3: '제3사분위수',
    high: '상한',
    outliers: '이상값',
    outliersOf: (series) => `${series}: 이상값`,
    say: ({ low, q1, median, q3, high, outliers }) =>
      `중앙값 ${median}, 상자 ${range(q1, q3)}, 수염 ${range(low, high)}${outliers.length === 0 ? '' : outliers.length > 5 ? `, 이상값 ${outliers.length}개` : `, 이상값 ${outliers.join(', ')}`}`,
  },
  bullet: {
    describe: (series, count, reached) => described(series, count, `값 ${count}개, 목표 달성 ${reached}개`),
    value: '값',
    target: '목표',
    say: (value, target) => (target === null ? value : `${value}, 목표 ${target}`),
  },
  candlestick: {
    start: '시작',
    max: '최대',
    min: '최소',
    end: '종료',
    value: (head, text) => `${head} ${text}`,
    rise: (series) => `${series}, 상승`,
    fall: (series) => `${series}, 하락`,
    describe: (series, count, first, last, low, high) => described(series, count, `캔들 ${count}개, 첫 시작 ${first}, 마지막 종료 ${last}, 최소 ${low}, 최대 ${high}`),
  },
  drill: {
    path: '단계',
    name: (plot, labels) => [plot, ...labels].join(', '),
    opened: (label, level) => `${label}, ${level}단계`,
    opens: (point) => `${point}. Enter를 누르면 다음 단계가 열립니다`,
    failed: (label, error) => `${label}: 불러오지 못했습니다. ${reason(error)}`,
    retry: '다시 시도',
  },
  errorBars: {
    value: '값',
    low: '하한',
    high: '상한',
    say: (point, low, high) => `${point}${low !== null && high !== null ? `, ${range(low, high)}` : low !== null ? `, 하한 ${low}` : high !== null ? `, 상한 ${high}` : ''}`,
  },
  funnel: { describe: (series, count, first, last) => described(series, count, `단계 ${count}개, 첫 값 ${first}, 마지막 값 ${last}`), share: '첫 단계 대비 비율' },
  gauge: {
    measure: '항목',
    value: '값',
    min: '최소',
    max: '최대',
    valueText: (value, side, min, max) => (side < 0 ? `${value}, 최소 ${min} 미만` : side > 0 ? `${value}, 최대 ${max} 초과` : value),
    describe: (series, value, min, max) => `${series}: ${value}, 범위 ${range(min, max)}`,
  },
  heatmap: {
    ...steps,
    describe: (series, cells, count, low, high) => `${series}: 셀 ${cells}개, ${count === 0 ? '값 없음' : `값 있는 셀 ${count}개, 최소 ${low}, 최대 ${high}`}`,
    cell: (x, y) => `${y}, ${x}`,
  },
  histogram: {
    describe: (series, all, bins, from, to, most) => described(series, all, `${range(from, to)} 구간 ${bins}개에 값 ${all}개, 가장 많은 구간 ${range(most.from, most.to)}: ${most.count}`),
    range: (from, to) => `${from} 이상 ${to} 미만`,
    bin: '범위',
  },
  line: { describe: describeLine },
  pie: { describe: (series, count, total, largest, share) => described(series, count, `조각 ${count}개, 합계 ${total}, 가장 큰 조각 ${largest} ${share}`), share: '비율' },
  radar: { describe: (series, count, metric, value, max) => described(series, count, `지표 ${count}개, 가장 높은 지표 ${metric} ${value} / ${max}`) },
  radial: { describe: describeLine },
  rangeArea: { describe: (series, count, low, high) => described(series, count, `범위 ${count}개, 최소 ${low}, 최대 ${high}`), low: '하한', high: '상한', range },
  sankey: {
    describe: (series, nodes, links, total) => `${series}: 노드 ${nodes}개, 연결 ${links}개, 총 흐름 ${total}`,
    link: (source, target) => `${source}에서 ${toward(target)}`,
    flows: (incoming, outgoing) => `유입 ${incoming}, 유출 ${outgoing}`,
    label: (name, value) => `${name} ${value}`,
    nodeTable: (series) => `${series}: 노드`,
    linkTable: (series) => `${series}: 연결`,
    node: '노드',
    incoming: '유입',
    outgoing: '유출',
    source: '출발',
    target: '도착',
  },
  scatter: {
    ...steps,
    describe: (series, count, xLow, xHigh, yLow, yHigh) => described(series, count, `점 ${count}개, x ${range(xLow, xHigh)}, y ${range(yLow, yHigh)}`),
    x: 'X',
    y: 'Y',
    z: '크기',
    color: '색상 값',
    point: (series, parts) => `${series}: ${parts.map(([head, value]) => `${head} ${value}`).join(', ')}`,
  },
  overview: { zoomIn: '확대', zoomOut: '축소' },
  toolbar: { toolbar: (name) => `${name} 도구` },
  treemap: { ...steps, describe: (series, leaves, total, largest) => `${series}: 최하위 항목 ${leaves}개, 합계 ${total}, 가장 큰 항목 ${largest}`, trail: (names) => names.join(' / '), path: '경로' },
  waterfall: {
    describe: (series, count, start, end) => described(series, count, `단계 ${count}개, ${range(start, end)}`),
    change: '증감',
    sum: '누계',
    say: (change, sum) => (change === null ? `합계 ${sum}` : `${change}, 누계 ${sum}`),
    rise: '증가',
    fall: '감소',
    total: '합계',
  },
};

// The basic UI.
const close = '닫기';
const clear = '지우기';
const loading = '불러오는 중';
const previous = '이전';
const next = '다음';
const resize = '크기 조절';
const remove = (name: string): string => `${name} 제거`;
const removed = (name: string): string => `${name} 제거됨`;
const results = (count: number): string => `결과 ${count}개`;
const empty = '결과 없음';
const UNAVAILABLE = '선택할 수 없는';
/** A bare form field has no zone to name. */
const unzoned = { floating: '' };

const attachment: LanguagePack['attachment'] = { uploading: (at) => (at === undefined ? '업로드 중' : `업로드 중, ${at}%`), processing: '처리 중', error: '실패', remove };
const avatar: LanguagePack['avatar'] = { online: '온라인', away: '자리 비움', busy: '다른 용무 중', offline: '오프라인' };
const copyButton: LanguagePack['copyButton'] = { copy: '복사', copied: '복사됨', failed: '복사 실패' };
const treeView: LanguagePack['treeView'] = { expanded: '펼쳐짐', collapsed: '접힘', loading: (label) => `${label} 불러오는 중`, loadFailed: (label) => `${object(label)} 불러오지 못함. 다시 시도하세요.`, failed: '불러오지 못함' };
const datePicker: LanguagePack['datePicker'] = { ...shared, date: '날짜', weekOf: (week, year) => `${year}년 ${week}주차`, unavailable: `${UNAVAILABLE} 날짜` };
const monthPicker: LanguagePack['monthPicker'] = {
  month: '월',
  placeholder: '월 선택',
  clear: shared.clear,
  pickMonth: (label) => `${label} 선택`,
  previousYear: '이전 연도',
  nextYear: '다음 연도',
  year: '연도',
  quarter: grid.pivotQuarter,
  unavailable: `${UNAVAILABLE} 월`,
};

/** Every text of the kit in Korean. */
export const ko: LanguagePack = {
  locale: 'ko',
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

  labels: { loading, breadcrumb: '이동 경로', typing: '입력 중', contents: '이 페이지의 내용' },
  alertDialog: { cancel: '취소', confirm: '계속' },
  attachment,
  avatar,
  avatarGroup: { ...avatar, more: (count) => `외 ${count}명` },
  carousel: {
    carousel: '캐러셀',
    slide: '슬라이드',
    position: (slide, count) => `${count}개 중 ${slide}번째`,
    previous: '이전 슬라이드',
    next: '다음 슬라이드',
    play: '자동 넘김 시작',
    pause: '자동 넘김 중지',
    pages: '페이지 선택',
    page: (page) => `${page}페이지`,
  },
  checkboxGroup: { selectAll: '모두 선택' },
  close: { close },
  codeBlock: { ...copyButton, code: '코드' },
  colorMode: { label: '화면 모드', system: '시스템', light: '라이트', dark: '다크' },
  colorPicker: { color: '색상', placeholder: '색상 선택', area: '채도와 밝기', hue: '색조', alpha: '불투명도', text: '색상 값', swatches: '색상 견본', eyeDropper: '화면에서 색상 선택', clear },
  combobox: {
    clear,
    open: '선택 항목 표시',
    remove,
    removed,
    loading,
    empty,
    error: '선택 항목을 불러오지 못함',
    results,
    create: (text) => `"${text}" 만들기`,
    createError: (text) => `"${text}" 만들지 못함. 다시 시도하세요`,
    creating: '만드는 중',
  },
  command: { placeholder: '명령 입력 또는 검색', empty, loading, error: '결과를 불러오지 못함', back: '뒤로' },
  copyButton,
  datePicker,
  dateTimePicker: { ...shared, ...datePicker, ...unzoned, dateTime: '날짜와 시각', unavailable: `${UNAVAILABLE} 날짜와 시각` },
  drawer: { close, resize },
  field: {
    valueMissing: '필수 입력 항목입니다.',
    typeMismatch: (el) => (el.type === 'email' ? '올바른 이메일 주소를 입력하세요.' : el.type === 'url' ? 'https://example.com 같은 전체 웹 주소를 입력하세요.' : '올바른 값을 입력하세요.'),
    patternMismatch: '요청한 형식에 맞게 입력하세요.',
    tooLong: (el) => `${(el as HTMLInputElement).maxLength}자 이하로 입력하세요.`,
    tooShort: (el) => `${(el as HTMLInputElement).minLength}자 이상 입력하세요.`,
    rangeUnderflow: (el) => `${(el as HTMLInputElement).min} 이상이어야 합니다.`,
    rangeOverflow: (el) => `${(el as HTMLInputElement).max} 이하여야 합니다.`,
    stepMismatch: '허용된 단위의 값이 아닙니다.',
    badInput: '올바른 값을 입력하세요.',
    count: (length, max) => (max === undefined ? String(length) : `${length} / ${max}`),
  },
  fileUpload: {
    drop: '여기에 파일을 놓거나',
    browse: '파일 선택',
    files: '파일',
    remove,
    progress: (name) => `${name} 업로드 중`,
    processing: '처리 중',
    done: '업로드됨',
    error: '실패',
    size: (bytes) => fileDetail({ name: '', size: bytes }),
    wrongType: (accept) => `허용되지 않는 형식입니다. 허용 형식: ${accept}.`,
    tooLarge: (max) => `${max}보다 큽니다.`,
    tooSmall: (min) => `${min}보다 작습니다.`,
    tooMany: (max) => `파일은 최대 ${max}개까지 올릴 수 있습니다.`,
    duplicate: '이미 추가한 파일입니다.',
    added: (count) => `파일 ${count}개 추가됨.`,
    removed: (name) => `${removed(name)}.`,
  },
  floatingPanel: {
    close,
    move: '이동',
    resize,
    hint: '화살표 키로 조절, Shift와 함께 누르면 더 크게 조절.',
    placed: ({ x, y, width, height }) => `너비 ${width}, 높이 ${height}픽셀, 옆에서 ${x}, 위에서 ${y}`,
  },
  inputClear: { clear },
  mention: { list: '추천 목록', none: '일치하는 항목 없음', loading, count: (count) => `추천 ${count}개` },
  messageScroller: { label: '메시지', toEnd: '최신 메시지로 이동', unread: (count) => `새 메시지 ${count}개` },
  monthPicker,
  quarterPicker: { ...monthPicker, month: '분기', placeholder: '분기 선택', unavailable: `${UNAVAILABLE} 분기` },
  navigationMenu: { more: (label) => `${label} 하위 메뉴` },
  numberInput: { increase: '늘리기', decrease: '줄이기' },
  pagination: {
    label: '페이지 이동',
    page: (page) => `${page}페이지`,
    first: '첫 페이지',
    previous: '이전 페이지',
    previousText: previous,
    next: '다음 페이지',
    nextText: next,
    last: '마지막 페이지',
    status: (page, count) => `${count}페이지 중 ${page}페이지`,
  },
  passwordInput: { show: '비밀번호 표시' },
  promptInput: {
    ...attachment,
    send: '보내기',
    stop: '중지',
    attach: '파일 첨부',
    files: '첨부 파일',
    detail: fileDetail,
    changed: ({ added, removed: gone, rejected }) => {
      const names = (files: readonly File[]): string => files.map((file) => file.name).join(', ');
      return [added.length && `추가됨: ${names(added)}.`, gone.length && `제거됨: ${names(gone)}.`, rejected.length && `허용되지 않음: ${names(rejected.map((one) => one.file))}.`].filter(Boolean).join(' ');
    },
  },
  questionnaire: { back: previous, next, skip: '건너뛰기', submit: '제출', progress: (current, total) => `질문 ${total}개 중 ${current}번째`, required: '이 질문에 답하세요.', other: '기타' },
  rating: { score: (value, max, readOnly) => (readOnly ? `별점 ${max}점 중 ${value}점` : `별점 ${value}점`) },
  search: { search: '검색', clear: '검색어 지우기', loading: '검색 중' },
  select: { placeholder: '선택', clear, more: (count) => `외 ${count}개` },
  sidebar: { toggle: '사이드바 열기 또는 닫기', resize: '사이드바 크기 조절', expand: (label) => `${label} 하위 페이지`, loading, close },
  skipLink: { skip: '본문으로 건너뛰기' },
  slider: { start: '최솟값', end: '최댓값' },
  sortableList: {
    move: (label) => `${label} 이동`,
    hint: 'Space로 잡기, 화살표 키로 이동, Space로 놓기, Escape로 취소.',
    lifted: (label, position, count) => `${label} 잡음, ${count}개 중 ${position}번째`,
    moved: (label, position, count) => `${label}, ${count}개 중 ${position}번째`,
    dropped: (label, position, count) => `${label} 놓음, ${count}개 중 ${position}번째`,
    canceled: (label) => `${topic(label)} 원래 위치로 돌아감`,
  },
  splitButton: { more: '추가 작업' },
  stepper: { completed: '완료', invalid: '오류', optional: '선택 사항', loading, previous, next },
  tag: { remove },
  tagsInput: { tags: '태그', remove, clear: '모두 지우기', added: (tag) => `${tag} 추가됨`, removed, duplicate: (tag) => `${tag}: 이미 있음`, full: (max) => `최대 ${max}개`, refused: (tag) => `${tag}: 허용되지 않음` },
  tileLayout: {
    move: (label) => `${label} 이동`,
    hint: 'Enter로 잡기, 화살표 키로 이동, Shift+화살표 키로 크기 조절, Enter로 놓기, Escape로 취소.',
    arrange: (label) => `${label} 배치`,
    moveLeft: '왼쪽으로 이동',
    moveRight: '오른쪽으로 이동',
    moveUp: '위로 이동',
    moveDown: '아래로 이동',
    wider: '넓게',
    narrower: '좁게',
    taller: '높게',
    shorter: '낮게',
    lifted: (label, { row, column, columns }) => `${label} 잡음, ${row}행, ${columns}열 중 ${column}열`,
    moved: (label, { row, column, columns }) => `${label}, ${row}행, ${columns}열 중 ${column}열`,
    resized: (label, { width, height }) => `${label}, 너비 ${width}열, 높이 ${height}행`,
    dropped: (label, { row, column, columns }) => `${label} 놓음, ${row}행, ${columns}열 중 ${column}열`,
    canceled: (label) => `${topic(label)} 원래 위치로 돌아감`,
    blocked: (label) => `${topic(label)} 더 이상 바꿀 수 없음`,
  },
  timePicker: { ...shared, ...unzoned, pickTime: (label) => `${label} 선택`, time: '시각', unavailable: `${UNAVAILABLE} 시각` },
  toast: { region: '알림', close, pending: '아직 처리 중' },
  tour: { previous, next, done: '완료', close, progress: (step, count) => `${step} / ${count}` },
  trace: { pending: '시작 전', running: '실행 중', done: '완료', error: '실패' },
  treeSelect: { ...treeView, placeholder: '선택', options: '선택 항목', clear, search: '검색', results, empty },
  treeView,
};
