import type { BlockGroup } from './blocks.ts';

/**
 * The blocks of each group by their kind, in the order the site shows them. `mini` is a small model of the kind on a
 * ground of 160 by 100: a letter for the paint, then x, y, width, height, and a radius. p is paper, t is text, s is
 * soft, a is the part the kind is about. A capital letter takes a path and draws a line.
 */
export interface Kind { readonly id: string; readonly in: BlockGroup; readonly title: string; readonly blocks: readonly string[]; readonly mini: string }
const list = (names: string) => names.split(' ');
const kind = (group: BlockGroup, id: string, title: string, names: string, mini: string): Kind => ({ id, in: group, title, blocks: list(names), mini });

export const KINDS: readonly Kind[] = [
  kind('schedule', 'plans', 'Gantt and plans', 'schedule-toolbar plan-views plan-load portfolio-plan board-toolbar unscheduled-list zoom-controls milestone-list',
    'p 12 12 136 76 4;t 20 24 24 4;t 20 40 18 4;t 20 56 26 4;t 20 72 20 4;S M54 12V88;s 60 21 34 9 2;a 76 37 42 9 2;s 100 53 26 9 2;s 114 69 26 9 2'),
  kind('schedule', 'analysis', 'Plan analysis', 'baseline-comparison critical-path what-if plan-versions auto-level progress-curve deadline-list late-work',
    'p 12 12 136 76 4;s 22 22 52 4 2;t 22 29 58 8 2;s 58 46 40 4 2;a 72 53 46 8 2;s 88 70 34 4 2;t 104 77 34 6 2;A M80 33H86V57H72'),
  kind('schedule', 'task-tools', 'Task editing', 'task-detail dependency-editor task-context-menu undo-history plan-export',
    's 12 12 76 76 4;t 20 24 40 5;t 20 40 54 5;t 20 56 46 5;p 76 18 72 70 4;t 84 27 34 5;p 84 40 56 10 2;p 84 55 56 10 2;a 112 72 28 9 2'),
  kind('schedule', 'calendars', 'Calendars and events', 'team-calendar calendar-sidebar date-navigator day-agenda event-card recurrence-rule recurrence-scope room-booking',
    'p 24 12 112 76 4;t 32 20 30 5;S M24 32H136M24 50H136M24 69H136M46 32V88M68 32V88M91 32V88M114 32V88;s 49 36 16 5 2;a 71 54 40 6 2;s 94 73 17 5 2'),
  kind('schedule', 'people', 'Assigning people', 'assignment-picker skill-match candidate-comparison dispatch-desk load-grid waiting-list conflict-dialog',
    'p 12 14 80 72 4;s 20 22 14 14 7;t 40 26 40 5;s 20 43 14 14 7;t 40 47 30 5;s 20 64 14 14 7;t 40 68 36 5;p 104 36 44 28 4;a 119 41 14 14 7;t 112 58 28 3;A M76 50H100'),
  kind('schedule', 'time-off', 'Shifts and time off', 'working-hours leave-request leave-approvals time-entry shift-coverage',
    'p 12 14 136 72 4;t 20 24 18 4;t 20 42 18 4;t 20 60 18 4;t 20 76 18 4;s 46 20 44 11 2;s 96 20 44 11 2;s 46 38 60 11 2;a 46 56 94 11 2;s 80 73 60 9 2'),

  kind('tables', 'table-tools', 'Filters and toolbars', 'table-toolbar faceted-filters filter-builder column-chooser saved-views find-in-table',
    'p 12 12 52 12 3;a 70 12 26 12 6;s 101 12 26 12 6;p 12 31 136 57 4;S M12 45H148M12 60H148M12 74H148;t 20 36 24 4;t 66 36 20 4;t 112 36 24 4;t 20 50 30 4;t 66 50 26 4;t 20 65 22 4;t 66 65 18 4;t 20 79 28 4;t 66 79 24 4'),
  kind('tables', 'table-rows', 'Row actions and editing', 'bulk-actions inline-edit unsaved-rows reorder-rows row-detail tree-table',
    'p 12 12 136 76 4;S M12 31H148M12 50H148M12 69H148;s 20 17 9 9 2;t 38 20 44 4;a 20 36 9 9 2;t 38 39 60 4;a 20 55 9 9 2;t 38 58 36 4;s 20 74 9 9 2;t 38 77 50 4;s 116 36 24 9 2;s 116 55 24 9 2'),
  kind('tables', 'table-layouts', 'Table layouts', 'pager-table totals-table pivot-table compare-table table-chart phone-table table-states',
    'p 12 12 136 60 4;s 12 12 136 14 4;S M12 41H148M12 56H148M46 12V72M80 12V72M114 12V72;t 18 32 20 4;t 52 32 14 4;t 86 32 18 4;t 120 32 14 4;t 18 47 24 4;t 52 47 18 4;a 12 76 136 12 3'),
  kind('tables', 'admin-tables', 'Admin tables', 'stock-table role-table permission-matrix audit-log job-table duplicate-merge import-mapping',
    'p 12 12 136 76 4;S M12 30H148M12 49H148M12 68H148;s 20 34 11 11 6;t 37 37 34 4;s 20 53 11 11 6;t 37 56 26 4;s 20 72 11 11 6;t 37 75 38 4;t 37 19 26 4;s 104 36 30 8 4;a 104 55 24 8 4;s 104 74 34 8 4'),

  kind('numbers', 'stats', 'Stats', 'kpi-row kpi-spark goal-rings live-metric budget-meter score-card balance-card status-monitor',
    'p 12 24 42 52 4;p 59 24 42 52 4;p 106 24 42 52 4;t 18 32 18 4;t 65 32 22 4;t 112 32 16 4;t 18 42 28 9;a 65 42 28 9;t 112 42 28 9;S M18 68L26 63L34 66L46 60M112 62L122 66L130 62L142 67;A M65 69L74 64L82 66L94 58'),
  kind('numbers', 'charts', 'Chart cards', 'chart-range comparison-chart annotated-chart forecast-card burndown-card quality-chart small-multiples heatmap-card donut-total',
    'p 12 12 136 76 4;t 20 20 36 5;S M20 78H140M20 60H140M20 42H140;s 28 56 12 22 1;s 48 48 12 30 1;s 68 62 12 16 1;s 88 44 12 34 1;a 108 34 12 44 1;s 128 52 8 26 1'),
  kind('numbers', 'rankings', 'Rankings and funnels', 'ranking-list funnel-card cohort-table target-table',
    'p 12 12 136 76 4;a 20 22 120 11 2;s 20 38 92 11 2;s 20 54 64 11 2;s 20 70 38 11 2'),
  kind('numbers', 'dashboards', 'Dashboards', 'dashboard-filters dashboard-editor metric-tabs chart-records alert-rule',
    'p 12 12 64 26 4;p 82 12 66 26 4;p 12 44 88 44 4;p 106 44 42 44 4;t 20 20 20 4;t 20 28 30 5;t 90 20 24 4;t 90 28 34 5;A M20 78L38 64L54 70L72 54L92 60;s 114 56 26 5 2;s 114 66 18 5 2;s 114 76 22 5 2'),

  kind('forms', 'form-layouts', 'Form layouts', 'form-sections form-steps create-dialog conditional-fields review-send address-form',
    'p 34 10 92 80 4;t 42 18 24 4;p 42 25 76 11 2;t 42 42 30 4;p 42 49 35 11 2;p 83 49 35 11 2;a 90 72 28 11 2;s 60 72 26 11 2'),
  kind('forms', 'form-help', 'Validation and saving', 'error-summary autosave-note password-strength consent-form',
    'p 24 14 112 72 4;t 32 23 30 4;p 32 31 96 13 2;a 32 49 60 4;t 32 61 26 4;s 32 70 9 9 2;t 46 73 54 4;A M32 31H128V44H32Z'),
  kind('forms', 'inputs', 'Inputs', 'money-input tag-picker inline-edit-field quick-add repeating-rows range-filter search-suggest',
    'p 24 18 112 17 3;t 32 25 46 4;p 24 42 112 17 3;s 30 46 24 9 4;s 58 46 30 9 4;a 93 46 1.5 9 0;S M28 76H132;s 24 74 60 4 2;a 78 69 14 14 7'),
  kind('forms', 'pickers', 'Pickers', 'people-picker choice-cards transfer-list invite-people',
    'p 14 20 40 60 4;p 60 20 40 60 4;p 106 20 40 60 4;s 26 30 16 16 8;a 72 30 16 16 8;s 118 30 16 16 8;t 22 54 24 4;t 68 54 24 4;t 114 54 24 4;t 26 63 16 3;t 72 63 16 3;t 118 63 16 3;A M64 20H96A4 4 0 0 1 100 24V76A4 4 0 0 1 96 80H64A4 4 0 0 1 60 76V24A4 4 0 0 1 64 20Z'),
  kind('forms', 'date-inputs', 'Date and time inputs', 'date-range time-slots availability-week schedule-message',
    'p 36 10 88 80 4;t 44 18 26 5;s 44 32 9 9 2;s 57 32 9 9 2;s 70 32 9 9 2;s 83 32 9 9 2;s 96 32 9 9 2;s 44 47 9 9 2;a 57 47 48 9 2;s 109 47 7 9 2;s 44 62 9 9 2;s 57 62 9 9 2;s 70 62 9 9 2;s 83 62 9 9 2;s 44 77 9 7 2;s 57 77 9 7 2'),
  kind('forms', 'uploads', 'Uploads and imports', 'upload-list image-crop paste-import',
    'p 24 12 112 44 4;A M80 42V24M72 32L80 24L88 32;p 24 62 112 11 3;p 24 77 112 11 3;t 30 65 40 4;t 30 80 28 4;s 92 65 38 4 2;a 92 65 24 4 2;s 92 80 38 4 2'),

  kind('frame', 'navbars', 'Navbars and tabs', 'top-bar breadcrumb-menus menu-bar open-tabs',
    'p 12 14 136 20 4;s 18 19 10 10 5;a 38 22 20 4;t 66 22 16 4;t 90 22 18 4;s 128 19 12 10 5;s 12 42 136 44 4;p 20 50 58 28 3;p 84 50 56 28 3'),
  kind('frame', 'headers', 'Page headers', 'page-header step-header bottom-actions',
    'p 12 12 136 76 4;t 20 20 18 3;t 42 20 14 3;t 20 30 52 8;t 20 44 70 4;a 114 29 26 11 3;s 84 29 26 11 3;S M12 56H148;s 20 64 34 16 3;s 60 64 34 16 3;s 100 64 40 16 3'),
  kind('frame', 'layouts', 'App layouts', 'app-shell settings-layout list-detail three-panes phone-frame',
    'p 12 12 136 76 4;a 12 12 32 76 4;S M44 24H148;t 52 16 24 4;s 52 32 42 22 3;s 100 32 40 22 3;s 52 60 88 20 3'),
  kind('frame', 'menus', 'Menus and search', 'workspace-switcher user-menu notification-menu help-menu command-search shortcut-help',
    'p 28 10 104 16 4;t 36 16 34 4;p 28 30 104 58 4;t 36 38 44 4;a 32 47 96 11 2;t 36 65 50 4;t 36 77 36 4;s 110 37 14 6 2;s 110 64 14 6 2;s 110 76 14 6 2'),

  kind('records', 'details', 'Record details', 'record-header properties-panel related-records contact-detail approval-trail task-checklist',
    'p 12 12 136 76 4;a 20 20 18 18 9;t 44 22 48 6;t 44 32 32 4;S M12 46H148;t 20 54 18 4;t 48 54 40 4;t 20 65 22 4;t 48 65 52 4;t 20 76 16 4;t 48 76 34 4'),
  kind('records', 'cards', 'Cards and lists', 'project-cards grouped-list org-chart person-hover',
    'p 12 14 42 72 4;p 59 14 42 72 4;p 106 14 42 72 4;s 12 14 42 28 4;a 59 14 42 28 4;s 106 14 42 28 4;t 18 50 26 5;t 65 50 22 5;t 112 50 28 5;t 18 60 30 3;t 65 60 30 3;t 112 60 24 3;s 18 72 12 8 4;s 65 72 16 8 4;s 112 72 12 8 4'),
  kind('records', 'files', 'Files', 'folder-tree file-grid file-preview version-history',
    'a 16 26 38 28 3;a 16 21 17 9 2;p 63 18 30 38 3;p 109 18 30 38 3;t 69 26 18 3;t 69 33 14 3;t 69 40 17 3;t 115 26 18 3;t 115 33 12 3;t 20 64 28 4;t 64 64 28 4;t 110 64 28 4;s 20 73 18 3;s 64 73 18 3;s 110 73 18 3'),
  kind('records', 'comments', 'Comments and activity', 'comment-thread activity-feed share-dialog',
    's 16 14 16 16 8;p 38 12 100 24 4;t 45 18 30 4;t 45 26 70 4;S M24 32V80;a 32 42 16 16 8;p 54 41 84 22 4;t 61 47 24 4;t 61 54 54 4;s 16 70 16 16 8;t 38 73 60 4;t 38 81 38 3'),

  kind('account', 'authentication', 'Authentication', 'sign-in sign-up sso-choice reset-password verification-code',
    'p 46 8 68 84 4;s 72 15 16 16 8;t 62 36 36 4;p 54 46 52 10 2;p 54 60 52 10 2;a 54 75 52 10 2'),
  kind('account', 'settings', 'Settings', 'profile-settings notification-settings appearance-settings language-region security-settings connected-apps api-keys team-setup',
    'p 12 12 136 76 4;S M12 37H148M12 62H148;t 20 20 40 5;t 20 29 62 3;t 20 45 34 5;t 20 54 70 3;t 20 70 46 5;t 20 79 54 3;a 120 20 20 11 6;p 131 22 7 7 4;s 120 45 20 11 6;p 122 47 7 7 4;s 120 70 20 11 6;p 122 72 7 7 4'),
  kind('account', 'billing', 'Billing', 'plan-choice usage-limits order-summary payment-methods billing-history invoice-sheet',
    'p 14 18 40 64 4;p 58 10 44 80 4;p 106 18 40 64 4;t 21 26 20 4;t 21 35 24 8;t 66 19 22 4;t 66 28 28 9;t 113 26 20 4;t 113 35 24 8;s 21 50 24 3;s 21 57 20 3;s 66 45 28 3;s 66 52 24 3;s 66 59 26 3;s 113 50 24 3;s 113 57 18 3;s 21 69 26 7 2;a 66 74 28 9 2;s 113 69 26 7 2'),

  kind('assistant', 'chats', 'Chats', 'assistant-panel team-chat conversation-list support-widget',
    's 16 12 78 20 8;t 24 18 54 3;t 24 24 38 3;a 74 38 70 16 8;s 16 60 60 14 8;t 24 66 40 3;p 16 79 128 11 5;t 24 83 40 3'),
  kind('assistant', 'prompts', 'Prompts', 'prompt-tools starter-prompts assistant-question',
    't 46 14 68 6;p 20 28 120 34 5;t 28 36 58 4;s 28 50 18 7 4;s 50 50 18 7 4;a 124 47 11 11 6;p 20 69 36 14 7;p 62 69 36 14 7;p 104 69 36 14 7;t 28 74 20 4;t 70 74 20 4;t 112 74 20 4'),
  kind('assistant', 'answers', 'Answers and approval', 'answer-sources answer-feedback approval plan-proposal',
    'p 18 12 124 76 5;t 28 22 92 4;t 28 31 102 4;t 28 40 64 4;s 28 50 24 8 4;s 56 50 24 8 4;S M18 66H142;s 76 72 26 10 2;a 106 72 28 10 2'),

  kind('states', 'empty-states', 'Empty states', 'empty-page no-result first-run',
    'S M20 12H140A4 4 0 0 1 144 16V84A4 4 0 0 1 140 88H20A4 4 0 0 1 16 84V16A4 4 0 0 1 20 12Z;s 68 20 24 24 12;t 54 51 52 5;t 44 60 72 3;a 64 70 32 11 3'),
  kind('states', 'status-pages', 'Error and status pages', 'page-error maintenance-page success-page',
    'p 12 12 136 76 4;S M12 24H148;s 18 16 4 4 2;s 25 16 4 4 2;s 32 16 4 4 2;A M80 34L96 60H64ZM80 43V50M80 54V55;t 56 68 48 5;t 48 77 64 3'),
  kind('states', 'notices', 'Banners and notices', 'offline-bar page-banner notification-center permission-request',
    'p 12 12 136 76 4;a 12 12 136 16 4;p 20 18 60 4;p 128 18 12 4;t 20 38 50 6;t 20 50 110 3;t 20 57 96 3;s 20 67 54 14 3;s 80 67 60 14 3'),
  kind('states', 'loading', 'Loading and progress', 'page-skeleton long-job',
    's 20 16 22 22 11;s 50 18 66 6 3;s 50 30 44 6 3;s 20 48 120 6 3;s 20 59 96 6 3;s 20 78 120 6 3;a 20 78 74 6 3'),
  kind('states', 'confirmations', 'Confirmations', 'delete-confirm session-ending',
    's 12 10 136 80 4;p 34 24 92 52 5;t 42 33 44 6;t 42 44 74 3;t 42 50 58 3;s 66 60 24 10 2;a 94 60 24 10 2'),
];
