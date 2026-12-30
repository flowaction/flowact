/** Choices of the settings screen. */

export const TABS = [
  { value: 'profile', label: 'Profile' },
  { value: 'notifications', label: 'Notifications' },
  { value: 'workspace', label: 'Workspace' },
];
export const ZONES = ['Asia/Seoul', 'Europe/Berlin', 'America/New_York'].map((value) => ({ value, label: value.replace('_', ' ') }));
export const DIGEST = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every Monday' },
  { value: 'never', label: 'Never' },
];
