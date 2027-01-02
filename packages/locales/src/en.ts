import {
  DEFAULT_BAR_MESSAGES,
  DEFAULT_BOX_PLOT_MESSAGES,
  DEFAULT_BULLET_MESSAGES,
  DEFAULT_CANDLESTICK_MESSAGES,
  DEFAULT_DRILL_MESSAGES,
  DEFAULT_ERROR_BAR_MESSAGES,
  DEFAULT_FUNNEL_MESSAGES,
  DEFAULT_GAUGE_MESSAGES,
  DEFAULT_HEATMAP_MESSAGES,
  DEFAULT_HISTOGRAM_MESSAGES,
  DEFAULT_LINE_MESSAGES,
  DEFAULT_MESSAGES as CHART,
  DEFAULT_OVERVIEW_MESSAGES,
  DEFAULT_PIE_MESSAGES,
  DEFAULT_PLOT_MESSAGES,
  DEFAULT_RADAR_MESSAGES,
  DEFAULT_RADIAL_MESSAGES,
  DEFAULT_RANGE_AREA_MESSAGES,
  DEFAULT_SANKEY_MESSAGES,
  DEFAULT_SCATTER_MESSAGES,
  DEFAULT_TOOLBAR_MESSAGES,
  DEFAULT_TREEMAP_MESSAGES,
  DEFAULT_WATERFALL_MESSAGES,
} from '@flowact/chart';
import { DEFAULT_IMPORT_MESSAGES } from '@flowact/export';
import { DEFAULT_JUMP_MESSAGES, DEFAULT_MESSAGES as GANTT, DEFAULT_OVERVIEW_MESSAGES as GANTT_OVERVIEW, DEFAULT_PLAN_MESSAGES, DEFAULT_TOTAL_MESSAGES } from '@flowact/gantt';
import { DEFAULT_EDIT_MESSAGES, DEFAULT_INSERT_MESSAGES, DEFAULT_LAYOUT_MESSAGES, DEFAULT_MESSAGES as GRAPH, DEFAULT_NODE_TOOLBAR_MESSAGES, DEFAULT_SNAP_MESSAGES, PERT_MESSAGES } from '@flowact/graph';
import { DEFAULT_BAND_MESSAGES, DEFAULT_CALCULATED_MESSAGES, DEFAULT_COLUMN_PANEL_MESSAGES, DEFAULT_FILTER_PANEL_MESSAGES, DEFAULT_FORMAT_DIALOG_MESSAGES, DEFAULT_FORMAT_MESSAGES, DEFAULT_MESSAGES as GRID, DEFAULT_PIVOT_PANEL_MESSAGES, DEFAULT_PIVOT_TOP_MESSAGES, DEFAULT_PIVOT_TOP_PANEL_MESSAGES, DEFAULT_VIEW_MESSAGES } from '@flowact/grid';
import { DEFAULT_COLUMN_MESSAGES, DEFAULT_MESSAGES as KANBAN } from '@flowact/kanban';
import { DEFAULT_LINK_MESSAGES, DEFAULT_MESSAGES as SCHEDULER } from '@flowact/scheduler';
import { DEFAULT_MESSAGES as TIME, RECURRENCE_MESSAGES, WORK_CALENDAR_MESSAGES } from '@flowact/time-editor';
import { DEFAULT_MESSAGES as TIMELINE_VIEW } from '@flowact/timeline-view';
import { SELECT_MESSAGES } from '@flowact/ui';
import * as ui from '@flowact/ui/internal';

/**
 * The texts the kit has without a pack, as a pack: the shape every language has, and the English one for an English
 * part of a page in another language.
 */
export const en = {
  /** The BCP 47 tag of the language: the `lang` of what is in it, and the default `locale` of its dates and numbers. */
  locale: 'en' as string,

  // The views.
  grid: { ...GRID, ...DEFAULT_CALCULATED_MESSAGES, ...DEFAULT_BAND_MESSAGES, ...DEFAULT_PIVOT_TOP_MESSAGES, ...DEFAULT_FORMAT_MESSAGES, ...DEFAULT_FORMAT_DIALOG_MESSAGES, ...DEFAULT_VIEW_MESSAGES },
  pivotPanel: { ...DEFAULT_PIVOT_PANEL_MESSAGES, ...DEFAULT_CALCULATED_MESSAGES, ...DEFAULT_PIVOT_TOP_PANEL_MESSAGES },
  filterPanel: { ...GRID, ...DEFAULT_FILTER_PANEL_MESSAGES },
  columnPanel: { ...GRID, ...DEFAULT_COLUMN_PANEL_MESSAGES },
  fileImport: DEFAULT_IMPORT_MESSAGES,
  gantt: { ...GANTT, ...DEFAULT_PLAN_MESSAGES, ...DEFAULT_TOTAL_MESSAGES, ...GANTT_OVERVIEW, ...DEFAULT_JUMP_MESSAGES },
  scheduler: { ...SCHEDULER, ...DEFAULT_LINK_MESSAGES },
  kanban: { ...KANBAN, ...DEFAULT_COLUMN_MESSAGES },
  timelineView: TIMELINE_VIEW,
  timeEditor: { ...TIME, ...RECURRENCE_MESSAGES },
  workCalendar: WORK_CALENDAR_MESSAGES,
  graph: { ...GRAPH, ...DEFAULT_EDIT_MESSAGES, ...DEFAULT_SNAP_MESSAGES, ...DEFAULT_NODE_TOOLBAR_MESSAGES, ...DEFAULT_INSERT_MESSAGES, ...DEFAULT_LAYOUT_MESSAGES },
  pert: PERT_MESSAGES,
  chart: CHART,
  plot: DEFAULT_PLOT_MESSAGES,
  plotParts: {
    bar: DEFAULT_BAR_MESSAGES,
    boxPlot: DEFAULT_BOX_PLOT_MESSAGES,
    bullet: DEFAULT_BULLET_MESSAGES,
    candlestick: DEFAULT_CANDLESTICK_MESSAGES,
    drill: DEFAULT_DRILL_MESSAGES,
    errorBars: DEFAULT_ERROR_BAR_MESSAGES,
    funnel: DEFAULT_FUNNEL_MESSAGES,
    gauge: DEFAULT_GAUGE_MESSAGES,
    heatmap: DEFAULT_HEATMAP_MESSAGES,
    histogram: DEFAULT_HISTOGRAM_MESSAGES,
    line: DEFAULT_LINE_MESSAGES,
    pie: DEFAULT_PIE_MESSAGES,
    radar: DEFAULT_RADAR_MESSAGES,
    radial: DEFAULT_RADIAL_MESSAGES,
    rangeArea: DEFAULT_RANGE_AREA_MESSAGES,
    sankey: DEFAULT_SANKEY_MESSAGES,
    scatter: DEFAULT_SCATTER_MESSAGES,
    overview: DEFAULT_OVERVIEW_MESSAGES,
    toolbar: DEFAULT_TOOLBAR_MESSAGES,
    treemap: DEFAULT_TREEMAP_MESSAGES,
    waterfall: DEFAULT_WATERFALL_MESSAGES,
  },

  // The basic UI.
  labels: ui.LABEL_MESSAGES,
  alertDialog: ui.ALERT_DIALOG_MESSAGES,
  attachment: ui.ATTACHMENT_MESSAGES,
  avatar: ui.AVATAR_MESSAGES,
  avatarGroup: { ...ui.AVATAR_MESSAGES, ...ui.AVATAR_GROUP_MESSAGES },
  carousel: ui.CAROUSEL_MESSAGES,
  checkboxGroup: ui.CHECKBOX_GROUP_MESSAGES,
  /** The close button of Dialog, Sheet and Popover. */
  close: ui.CLOSE_MESSAGES,
  codeBlock: ui.CODE_BLOCK_MESSAGES,
  colorMode: ui.COLOR_MODE_MESSAGES,
  colorPicker: ui.COLOR_PICKER_MESSAGES,
  combobox: ui.COMBOBOX_MESSAGES,
  command: ui.COMMAND_MESSAGES,
  copyButton: ui.COPY_BUTTON_MESSAGES,
  datePicker: ui.DATE_MESSAGES,
  dateTimePicker: ui.DATE_TIME_MESSAGES,
  drawer: ui.DRAWER_MESSAGES,
  field: ui.FIELD_MESSAGES,
  fileUpload: ui.FILE_UPLOAD_MESSAGES,
  floatingPanel: ui.FLOATING_PANEL_MESSAGES,
  inputClear: ui.INPUT_CLEAR_MESSAGES,
  mention: ui.MENTION_MESSAGES,
  messageScroller: ui.MESSAGE_SCROLLER_MESSAGES,
  monthPicker: ui.MONTH_MESSAGES,
  /** MonthPicker with `unit="quarter"`. */
  quarterPicker: { ...ui.MONTH_MESSAGES, ...ui.QUARTER_MESSAGES },
  navigationMenu: ui.NAVIGATION_MESSAGES,
  numberInput: ui.NUMBER_INPUT_MESSAGES,
  pagination: ui.PAGINATION_MESSAGES,
  passwordInput: ui.PASSWORD_INPUT_MESSAGES,
  promptInput: { ...ui.ATTACHMENT_MESSAGES, ...ui.PROMPT_INPUT_MESSAGES },
  questionnaire: ui.QUESTIONNAIRE_MESSAGES,
  rating: ui.RATING_MESSAGES,
  search: ui.SEARCH_MESSAGES,
  select: SELECT_MESSAGES,
  sidebar: ui.SIDEBAR_MESSAGES,
  skipLink: ui.SKIP_LINK_MESSAGES,
  slider: ui.SLIDER_MESSAGES,
  sortableList: ui.SORTABLE_LIST_MESSAGES,
  splitButton: ui.SPLIT_BUTTON_MESSAGES,
  stepper: ui.STEPPER_MESSAGES,
  tag: ui.TAG_MESSAGES,
  tagsInput: ui.TAGS_INPUT_MESSAGES,
  tileLayout: ui.TILE_LAYOUT_MESSAGES,
  timePicker: ui.TIME_MESSAGES,
  toast: ui.TOAST_MESSAGES,
  tour: ui.TOUR_MESSAGES,
  trace: ui.TRACE_MESSAGES,
  treeSelect: { ...ui.TREE_VIEW_MESSAGES, ...ui.TREE_SELECT_MESSAGES },
  treeView: ui.TREE_VIEW_MESSAGES,
};

type Pack = typeof en;

/** One language: the message set of every view and of the basic UI, each complete. A missing or unknown text is a type error. */
export interface LanguagePack extends Pack {}

/**
 * What `Language` takes: a pack in which any set and any text may be missing, which then stays English. Type a pack of
 * your own with this one, because a minor release may add a text to `LanguagePack`.
 */
export type LanguageTexts = {
  readonly [K in keyof Pack]?: K extends 'locale' ? string : K extends 'plotParts' ? { readonly [P in keyof Pack['plotParts']]?: Partial<Pack['plotParts'][P]> } : Partial<Pack[K]>;
};
