import type { PlacementProps } from './popover.ts';
import type { OpenProps } from './types.ts';

/**
 * A preview of what a link points to. It opens on hover and on keyboard focus, and never on touch, so what it shows
 * has to be on the page behind the link too. It draws with the classes of a Popover.
 */
export interface HoverCardProps extends OpenProps, PlacementProps {
  /** Milliseconds the pointer rests on the trigger before it opens. */
  delay?: number;
  closeDelay?: number;
  arrow?: boolean;
  /** Keeps it shut. The trigger stays a link. */
  disabled?: boolean;
}
