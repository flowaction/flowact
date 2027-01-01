<script lang="ts">
  import { CLASS, type QuestionnaireProps } from '@flowact/ui';
  import { adoptWith, mountQuestionnaire, QUESTIONNAIRE_STYLE, questionnaireStart, questionnaireView, type QuestionnaireHandle } from '@flowact/ui/internal';
  import { useMessages } from '@flowact/svelte/language';
  import { onMount, untrack } from 'svelte';
  import type { HTMLFormAttributes } from 'svelte/elements';
  import { ownValue } from './given.ts';

  let { questions, layout, value = $bindable(), defaultValue, onChange, step = $bindable(), defaultStep, onStepChange, errors, shortcuts, disabled, loading, onSubmit, messages: said, class: extra, ...rest }: QuestionnaireProps & { class?: string } & Omit<HTMLFormAttributes, 'class' | 'children'> = $props();
  const messages = $derived.by(useMessages('questionnaire', () => said));
  const id = $props.id();
  const steps = ownValue(() => step);
  const answered: QuestionnaireProps['onChange'] = (next) => {
    value = next;
    onChange?.(next);
  };
  const moved = (next: string) => {
    steps.wrote(next);
    step = next;
    onStepChange?.(next);
  };
  const own = $derived({ questions, layout, value, defaultValue, onChange: answered, step: steps.now(), defaultStep, onStepChange: moved, errors, shortcuts, disabled, loading, onSubmit, messages });
  let drawn = $state.raw(untrack(() => questionnaireStart(own)));
  const view = $derived(questionnaireView(id, own, drawn));
  let form: HTMLFormElement;
  let handle: QuestionnaireHandle | undefined;
  onMount(() => {
    handle = mountQuestionnaire(form, () => own, (next) => (drawn = next));
    return () => handle?.stop();
  });
  $effect(() => {
    void view;
    handle?.update();
  });
</script>

<form {...rest} novalidate class={['fs-quiz', extra]} bind:this={form} {@attach adoptWith(...QUESTIONNAIRE_STYLE)}>
  {#if view.progress}
    <div class="fs-quiz-progress"><span>{view.progress.text}</span><progress {...view.progress.bar}></progress></div>
  {/if}
  {#each view.questions as one (one.key)}
    <fieldset class="fs-quiz-item" {...one.attrs}>
      <legend class={one.titleClass} id={one.titleId}>{one.title}</legend>
      {#if one.description}<p class="fs-quiz-desc" id={one.descriptionId}>{one.description}</p>{/if}
      {#each one.choices as choice (choice.key)}
        <label class="fs-quiz-choice">
          <input {...choice.input} checked={choice.checked} />
          <span class="fs-quiz-text">
            <span>{choice.label}</span>
            {#if choice.description}<span class="fs-quiz-hint" id={choice.descriptionId}>{choice.description}</span>{/if}
          </span>
          {#if choice.shortcut}<kbd class="fs-kbd" aria-hidden="true">{choice.shortcut}</kbd>{/if}
        </label>
      {/each}
      {#if one.text}
        <label class="fs-quiz-own">
          {#if one.text.label}<span>{one.text.label}</span>{/if}
          {#if one.text.multiline}<textarea {...one.text.attrs} value={one.text.value}></textarea>{:else}<input {...one.text.attrs} value={one.text.value} />{/if}
        </label>
      {/if}
      {#if one.error}<p class="fs-quiz-error" id={one.errorId}>{one.error}</p>{/if}
    </fieldset>
  {/each}
  <div class="fs-quiz-actions">
    {#if view.back}<button class={CLASS.button} {...view.back.attrs} onclick={() => handle?.back()}>{view.back.text}</button>{/if}
    <button class={CLASS.button} {...view.next.attrs}>{view.next.text}{#if view.next.loading}<span class="fs-spinner" aria-hidden="true"></span>{/if}</button>
  </div>
</form>
