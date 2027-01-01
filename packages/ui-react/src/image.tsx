'use client';

import type { ImageProps } from '@flowact/ui';
import { adoptWith, IMAGE_CSS, imageAttrs, mountImage, splitImage } from '@flowact/ui/internal';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { takesRef } from './compat.ts';
import { useMount } from './use-mount.ts';

type Native = Omit<ComponentPropsWithRef<'img'>, keyof ImageProps | 'placeholder' | 'children' | 'ref'> & { [data: `data-${string}`]: unknown };
const adopt = adoptWith(IMAGE_CSS);
const mount = (el: HTMLElement) => (adopt(el), mountImage(el));

/** `placeholder` shows while the picture loads and `fallback` when it fails, instead of a plain box and of the `alt` text. */
export const Image = /* @__PURE__ */ takesRef(function Image({ src, alt, fallbackSrc, ratio, fit, shape, placeholder, fallback, className, ref, ...rest }: ImageProps & Native & { placeholder?: ReactNode; fallback?: ReactNode; ref?: React.Ref<HTMLSpanElement> }) {
  const { img, root } = splitImage(rest);
  return (
    <span {...root} {...imageAttrs({ ...(ratio && { ratio }), ...(fit && { fit }), ...(shape && { shape }), ...(fallbackSrc !== undefined && { fallbackSrc }) })} className={className ? `fs-image ${className}` : 'fs-image'} ref={useMount(mount, ref as never)}>
      <img {...img} src={src} alt={alt} />
      <span className="fs-image-over is-loading" aria-hidden="true">
        {placeholder}
      </span>
      <span className="fs-image-over is-failed" aria-hidden="true">
        {fallback ?? alt}
      </span>
    </span>
  );
});
