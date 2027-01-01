'use client';

import { useMessages } from '@flowact/react/language';
import type { RatingProps } from '@flowact/ui';
import { inputAttrs, RATING_CSS, ratingNames, STAR } from '@flowact/ui/internal';
import { Rating as LibRating, RatingItem } from '@ui-sdk/react/rating';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { given } from './given.ts';
import { ItemIcon } from './item-icon.tsx';
import { useAdopt } from './part.tsx';

interface Changes {
  onChange?: (value: number | null) => void;
  /** SVG path data, trusted markup, or an element, instead of the star. */
  icon?: ReactNode;
}
type Native = Omit<ComponentPropsWithRef<'div'>, keyof RatingProps | keyof Changes | 'children'>;
const CSS = [RATING_CSS];

export const Rating = /* @__PURE__ */ takesRef(function Rating({ value, defaultValue, onChange, icon = STAR, max, step, clearable, size, name, form, required, disabled, readOnly, messages: said, className, ref, ...rest }: RatingProps & Changes & Native) {
  const messages = useMessages('rating', said);
  const names = ratingNames({ messages, readOnly }, rest);
  return (
    <LibRating
      {...(names.rest as object)}
      {...inputAttrs({ size })}
      {...given({ value, defaultValue, max, step, name, form, required, disabled, readOnly, deselectable: clearable })}
      getValueLabel={names.score}
      onValueChange={(next) => onChange?.(next)}
      className={className ? `fs-rating ${className}` : 'fs-rating'}
      ref={useAdopt(CSS, ref as never, true)}
    >
      <RatingItem className="fs-rating-star">
        <span className="fs-icon fs-rating-off">
          <ItemIcon icon={icon} />
        </span>
        <span className="fs-icon fs-rating-on">
          <ItemIcon icon={icon} />
        </span>
      </RatingItem>
    </LibRating>
  );
});
