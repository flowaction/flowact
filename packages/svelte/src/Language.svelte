<!-- Sets the language of a part of the page, popups included: the texts the views and the basic UI write, and the locale of their dates and numbers. -->
<script lang="ts">
  import { adoptStyle } from '@flowact/dom/internal';
  import { LANGUAGE_CLASS, LANGUAGE_CSS } from '@flowact/locales/internal';
  import { shareLanguage, type LanguageProps } from './language.ts';

  const { pack, locale, class: extra, children, ...rest }: LanguageProps = $props();
  shareLanguage(() => ({ pack, locale }));
</script>

<div lang={pack?.locale} {...rest} class={[LANGUAGE_CLASS, extra]} {@attach (el) => adoptStyle(el, LANGUAGE_CSS)}>{@render children?.()}</div>
