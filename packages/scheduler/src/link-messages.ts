import type { LinkType } from '@flowact/scheduling';

/** Why a link was not made: it would join an event to itself, repeat a link, close a loop, or `canLink` refused it. */
export type SchedulerLinkRefusal = 'self' | 'duplicate' | 'cycle' | 'app';

/** The texts of the links between events (`SchedulerOptions.links`), part of `SchedulerOptions.messages`. Events come by their titles. */
export interface SchedulerLinkMessages {
  /** Added to the name of an event in the timeline views: the events it waits for and those that wait for it. Empty for none. */
  links(before: readonly string[], after: readonly string[]): string;
  /** Added to `help` in the timeline views. */
  readonly linkKeys: string;
  /** A keyboard link from `source` started. */
  linkMode(source: string): string;
  /** The target and type a keyboard link would save now. */
  linkAt(source: string, target: string, type: LinkType): string;
  /** `circle` names the events of the circle a `cycle` would close. */
  linkRefused(reason: SchedulerLinkRefusal, source: string, target: string, circle: readonly string[]): string;
  readonly linkCancelled: string;
  linked(source: string, target: string, type: LinkType): string;
  /** The link just chosen. */
  linkSelected(source: string, target: string, type: LinkType): string;
  /** `count` links deleted, the first from `source` to `target`. */
  unlinked(count: number, source: string, target: string, type: LinkType): string;
  /** The button on a chosen link that deletes it. */
  readonly unlink: string;
}

const WORDS: Record<LinkType, string> = { FS: 'finish to start', SS: 'start to start', FF: 'finish to finish', SF: 'start to finish' };

export const DEFAULT_LINK_MESSAGES: SchedulerLinkMessages = {
  links: (before, after) => [before.length ? `depends on ${before.join(', ')}` : '', after.length ? `followed by ${after.join(', ')}` : ''].filter(Boolean).join(', '),
  linkKeys: 'L on an event links it to another one, K chooses its next link.',
  linkMode: (source) => `Linking from ${source}. ArrowUp and ArrowDown choose the event it leads to, PageUp and PageDown one in another row, ArrowLeft and ArrowRight change the type, Enter saves, Escape cancels.`,
  linkAt: (a, b, t) => `${a} to ${b}, ${WORDS[t]}`,
  linkRefused: (reason, a, b, circle) =>
    `Not linked: ${reason === 'self' ? 'an event cannot link to itself' : reason === 'duplicate' ? `${a} already has this link to ${b}` : reason === 'cycle' ? `the links would close a loop: ${circle.join(', ')}` : `${a} cannot link to ${b}`}`,
  linkCancelled: 'Link cancelled',
  linked: (a, b, t) => `Linked ${a} to ${b}, ${WORDS[t]}`,
  linkSelected: (a, b, t) => `Link ${a} to ${b}, ${WORDS[t]}. Delete removes it, Escape lets it go.`,
  unlinked: (n, a, b, t) => (n > 1 ? `Deleted ${n} links` : `Deleted link ${a} to ${b}, ${WORDS[t]}`),
  unlink: 'Delete link',
};
