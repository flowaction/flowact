// A set of questions, free of any framework: which one shows, what was answered, what is missing, and the keys. The
// answers are native radios, checkboxes and text fields, so arrow keys, labels and Enter are the browser's.
import { CHOICE_CSS } from '@flowact/ui-css';
import { BUTTON_CSS, buttonAttrs } from './button.ts';
import { INPUT_CSS } from './input.ts';
import { KbdPart } from './parts.ts';
import { PROGRESS_CSS } from './progress.ts';
import type { Attrs, Loose } from './types.ts';

export interface QuestionChoice {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly disabled?: boolean;
}

export interface QuestionText {
  /** The name of the text field. The title of the question names a field that stands alone. */
  readonly label?: string;
  readonly placeholder?: string;
  /** Several lines. Enter then starts a new one. */
  readonly multiline?: boolean;
}

export interface Question {
  /** The key of its answer. */
  readonly name: string;
  readonly title: string;
  readonly description?: string;
  /** Fixed answers: one of them, or any with `multiple`. */
  readonly choices?: readonly QuestionChoice[];
  readonly multiple?: boolean;
  /** An answer in the reader's own words, alone or below the choices. */
  readonly text?: boolean | QuestionText;
  readonly required?: boolean;
}

export interface QuestionAnswer {
  readonly choices: readonly string[];
  readonly text: string;
}
/** Answers by the name of their question. One that was left out has no entry. */
export type QuestionnaireAnswers = Readonly<Record<string, QuestionAnswer>>;

/** Every word a questionnaire puts on screen or into the accessibility tree by itself. */
export interface QuestionnaireMessages {
  back: string;
  next: string;
  /** The same button while an optional question has no answer. */
  skip: string;
  submit: string;
  progress: (current: number, total: number) => string;
  required: string;
  /** Names the text field below choices. */
  other: string;
}
export const QUESTIONNAIRE_MESSAGES: QuestionnaireMessages = {
  back: 'Back',
  next: 'Next',
  skip: 'Skip',
  submit: 'Submit',
  progress: (current, total) => `Question ${current} of ${total}`,
  required: 'Answer this question.',
  other: 'Other',
};

/** It is a form of its own, so it does not go inside another one. */
export interface QuestionnaireProps {
  /** Leave out the ones earlier answers make pointless: the list may change at any time. */
  questions: readonly Question[];
  /** `steps` shows one at a time, `all` shows them together. `steps` unless said. */
  layout?: 'steps' | 'all';
  value?: QuestionnaireAnswers;
  defaultValue?: QuestionnaireAnswers;
  onChange?: (answers: QuestionnaireAnswers) => void;
  /** The name of the question that shows. */
  step?: string;
  defaultStep?: string;
  onStepChange?: (name: string) => void;
  /** What the app found wrong, by the name of the question. */
  errors?: Readonly<Record<string, string | undefined>>;
  /** A key for each choice, shown beside it. */
  shortcuts?: 'letters' | 'numbers';
  disabled?: boolean;
  /** The answers are on their way. */
  loading?: boolean;
  /** Every required question has an answer. */
  onSubmit?: (answers: QuestionnaireAnswers) => void;
  messages?: Partial<QuestionnaireMessages>;
}

const OWN_CSS =
  '.fs-quiz{display:grid;gap:16px;width:100%;min-width:0;margin:0;color:var(--fs-fg);font-size:14px;line-height:1.5}.fs-quiz [hidden]{display:none}.fs-quiz-progress{display:grid;gap:6px;color:var(--fs-muted-fg);font-size:12px;font-variant-numeric:tabular-nums}' +
  '.fs-quiz-item{display:grid;gap:8px;min-width:0;margin:0;padding:0;border:0;outline:none}.fs-quiz-title{padding:0;margin-block-end:4px;font-family:var(--fs-font-heading);font-size:16px;font-weight:600;line-height:1.35}.fs-quiz-title.is-required::after{content:" *";content:" *" / "";color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg))}.fs-quiz-desc{margin:-4px 0 4px;color:var(--fs-muted-fg);font-size:13px}' +
  '.fs-quiz-choice{position:relative;box-sizing:border-box;display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--fs-border);border-radius:var(--fs-radius-control);background:var(--fs-card-bg,var(--fs-bg));cursor:pointer}.fs-quiz-choice:hover{border-color:var(--fs-border-strong)}.fs-quiz-choice:has(:checked){border-color:var(--fs-primary);background:var(--fs-selected-bg)}.fs-quiz-choice:has(:focus-visible){box-shadow:var(--fs-focus-ring)}.fs-quiz-choice:has(:disabled){opacity:.5;cursor:not-allowed}' +
  '.fs-quiz-input{appearance:none;flex:none;box-sizing:border-box;display:inline-grid;place-content:center;width:var(--fs-check-size);height:var(--fs-check-size);margin:calc((1.5em - var(--fs-check-size)) / 2) 0 0;border:var(--fs-check-border-width) solid var(--fs-border-strong);border-radius:var(--fs-radius-check);background:var(--fs-input);color:var(--fs-on-primary);font:inherit;outline:none;cursor:inherit}.fs-quiz-input[type="radio"]{border-radius:50%}.fs-quiz-input:checked{border-color:var(--fs-primary);background:var(--fs-primary)}' +
  '.fs-quiz-input:checked::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}.fs-quiz-input[type="checkbox"]:checked::before{width:8px;height:4px;border:solid currentColor;border-width:0 0 2px 2px;border-radius:0;background:none;transform:translateY(-1px) rotate(-45deg)}' +
  '.fs-quiz-text{display:grid;flex:1;min-width:0}.fs-quiz-hint{color:var(--fs-muted-fg);font-size:12px}.fs-quiz-choice > .fs-kbd{align-self:center}.fs-quiz-own{display:grid;gap:4px;font-size:13px}' +
  '.fs-quiz-error{color:color-mix(in oklab,var(--fs-danger) 72%,var(--fs-fg));font-size:12px;margin:0}.fs-quiz-item[aria-invalid="true"] .fs-quiz-choice{border-color:var(--fs-danger)}.fs-quiz-actions{display:flex;gap:8px}.fs-quiz-actions > [type="submit"]{margin-inline-start:auto}' +
  '@media (forced-colors:active){.fs-quiz-input:checked{forced-color-adjust:none;background:Highlight;color:HighlightText;border-color:Highlight}.fs-quiz-choice:has(:checked){border-color:Highlight}}';

export interface ChoiceView {
  readonly key: string;
  readonly input: Attrs;
  readonly checked: boolean;
  readonly label: string;
  readonly description: string | undefined;
  readonly descriptionId: string;
  readonly shortcut: string | undefined;
}
export interface QuestionView {
  readonly key: string;
  readonly attrs: Attrs;
  readonly title: string;
  readonly titleId: string;
  readonly titleClass: string;
  readonly description: string | undefined;
  readonly descriptionId: string;
  readonly choices: readonly ChoiceView[];
  readonly text: { readonly attrs: Attrs; readonly value: string; readonly label: string | undefined; readonly multiline: boolean } | undefined;
  readonly error: string | undefined;
  readonly errorId: string;
}
export interface QuestionnaireView {
  /** The line above a single question. */
  readonly progress: { readonly text: string; readonly bar: Attrs } | undefined;
  readonly questions: readonly QuestionView[];
  readonly back: { readonly attrs: Attrs; readonly text: string } | undefined;
  readonly next: { readonly attrs: Attrs; readonly text: string; readonly loading: boolean };
}

const NONE: QuestionAnswer = { choices: [], text: '' };
const isEmpty = (answer: QuestionAnswer | undefined): boolean => !answer || (answer.choices.length === 0 && answer.text.trim() === '');
const letter = (index: number, kind: QuestionnaireProps['shortcuts']) => (kind === 'letters' && index < 26 ? String.fromCharCode(65 + index) : kind === 'numbers' && index < 9 ? String(index + 1) : undefined);

export interface QuestionnaireState {
  readonly answers: QuestionnaireAnswers;
  readonly step: string | undefined;
  readonly missing: readonly string[];
}
export const questionnaireStart = (props: Loose<QuestionnaireProps>): QuestionnaireState => ({ answers: props.defaultValue ?? {}, step: props.defaultStep, missing: [] });

const answersOf = (props: Loose<QuestionnaireProps>, state: QuestionnaireState) => props.value ?? state.answers;
const stepOf = (props: Loose<QuestionnaireProps>, state: QuestionnaireState) => {
  const name = props.step ?? state.step;
  return Math.max(0, (props.questions ?? []).findIndex((one) => one.name === name));
};

/** What each framework package draws. `id` begins every id. */
export function questionnaireView(id: string, props: Loose<QuestionnaireProps>, state: QuestionnaireState): QuestionnaireView {
  const words = { ...QUESTIONNAIRE_MESSAGES, ...props.messages };
  const questions = props.questions ?? [];
  const steps = props.layout !== 'all';
  const answers = answersOf(props, state);
  const at = stepOf(props, state);
  const last = !steps || at >= questions.length - 1;
  const current = questions[at];
  const off = props.disabled === true || props.loading === true;
  const progress = words.progress(at + 1, questions.length);
  return {
    progress: steps && questions.length > 1 ? { text: progress, bar: { max: String(questions.length), value: String(at + 1), class: 'fs-progress-bar', 'data-size': 'sm', 'aria-hidden': 'true' } } : undefined,
    questions: questions.map((question, index) => {
      const own = `${id}-${index}`;
      const answer = answers[question.name] ?? NONE;
      const error = props.errors?.[question.name] ?? (state.missing.includes(question.name) ? words.required : undefined);
      const text = question.text ? (question.text === true ? {} : question.text) : undefined;
      const alone = !question.choices?.length;
      const described = [question.description && `${own}-desc`, error && `${own}-error`].filter(Boolean).join(' ') || undefined;
      const wrong = error ? 'true' : undefined;
      return {
        key: question.name,
        attrs: { 'data-question': question.name, hidden: steps && index !== at ? true : undefined, tabindex: '-1', 'aria-describedby': described, 'aria-invalid': wrong, disabled: off || undefined },
        title: question.title,
        titleId: `${own}-title`,
        titleClass: question.required ? 'fs-quiz-title is-required' : 'fs-quiz-title',
        description: question.description,
        descriptionId: `${own}-desc`,
        choices: (question.choices ?? []).map((choice, n) => ({
          key: choice.value,
          input: {
            class: 'fs-quiz-input',
            type: question.multiple ? 'checkbox' : 'radio',
            name: question.name,
            value: choice.value,
            disabled: choice.disabled === true || undefined,
            'aria-describedby': choice.description && `${own}-${n}-desc`,
            'aria-invalid': wrong,
            'aria-keyshortcuts': letter(n, props.shortcuts),
          },
          checked: answer.choices.includes(choice.value),
          label: choice.label,
          description: choice.description,
          descriptionId: `${own}-${n}-desc`,
          shortcut: letter(n, props.shortcuts),
        })),
        text: text && {
          attrs: {
            class: text.multiline ? 'fs-field fs-input fs-textarea' : 'fs-field fs-input',
            name: question.name,
            placeholder: text.placeholder,
            ...(text.multiline ? { rows: '3' } : { type: 'text', autocomplete: 'off' }),
            ...(alone && !text.label && { 'aria-labelledby': `${own}-title` }),
            'aria-describedby': alone ? described : undefined,
            'aria-required': alone && question.required ? 'true' : undefined,
            'aria-invalid': wrong,
          },
          value: answer.text,
          label: text.label ?? (alone ? undefined : words.other),
          multiline: text.multiline === true,
        },
        error,
        errorId: `${own}-error`,
      };
    }),
    back: steps && at > 0 ? { attrs: buttonAttrs({ variant: 'ghost', disabled: off }), text: words.back } : undefined,
    next: {
      attrs: buttonAttrs({ variant: 'primary', type: 'submit', disabled: props.disabled === true, loading: props.loading === true }),
      text: last ? words.submit : current && !current.required && isEmpty(answers[current.name]) ? words.skip : words.next,
      loading: props.loading === true,
    },
  };
}

export const QUESTIONNAIRE_STYLE: readonly string[] = [CHOICE_CSS, ...KbdPart.css, BUTTON_CSS, INPUT_CSS, PROGRESS_CSS, OWN_CSS];

export interface QuestionnaireHandle {
  /** After every draw: the page shows what the app holds, also when it refused a change. */
  update(): void;
  back(): void;
  stop(): void;
}

/** Attaches a mounted questionnaire to its form. `draw` gets the state after a change. */
export function mountQuestionnaire(form: HTMLFormElement, read: () => Loose<QuestionnaireProps>, draw: (state: QuestionnaireState) => void): QuestionnaireHandle {
  let state = questionnaireStart(read());
  const put = (next: Partial<QuestionnaireState>) => {
    state = { ...state, ...next };
    draw(state);
    later();
  };
  const item = (name: string) => [...form.querySelectorAll<HTMLElement>('[data-question]')].find((el) => el.dataset['question'] === name);
  const FIELDS = 'input:not(:disabled),textarea:not(:disabled)';

  const update = () => {
    const answers = answersOf(read(), state);
    for (const el of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-question] :is(input,textarea)')) {
      const answer = answers[el.name] ?? NONE;
      if (el.type === 'radio' || el.type === 'checkbox') (el as HTMLInputElement).checked = answer.choices.includes(el.value);
      else if (el.value !== answer.text) el.value = answer.text;
    }
  };
  // Vue and React draw later than the event, so the check waits for them.
  const later = () => setTimeout(update);

  const go = (name: string, field: boolean) => {
    if (name !== read().questions?.[stepOf(read(), state)]?.name && read().layout !== 'all') {
      put({ step: name });
      read().onStepChange?.(name);
    }
    requestAnimationFrame(() => {
      const el = item(name);
      (field ? (el?.querySelector<HTMLElement>(FIELDS) ?? el) : el)?.focus();
    });
  };

  const answered = (event: Event) => {
    const el = event.target as HTMLInputElement;
    const question = (read().questions ?? []).find((one) => one.name === el.name);
    if (!question || !el.closest('[data-question]')) return;
    const old = answersOf(read(), state)[question.name] ?? NONE;
    let next: QuestionAnswer;
    if (el.type === 'radio') next = { choices: [el.value], text: '' };
    // In the order the choices are written, not the order they were pressed.
    else if (el.type === 'checkbox') next = { ...old, choices: (question.choices ?? []).map((one) => one.value).filter((value) => (value === el.value ? el.checked : old.choices.includes(value))) };
    // One answer only: own words take the place of the choice.
    else next = { choices: question.multiple || el.value === '' ? old.choices : [], text: el.value };
    const { [question.name]: _, ...others } = answersOf(read(), state);
    const answers = isEmpty(next) && next.text === '' ? others : { ...others, [question.name]: next };
    put({ ...(read().value === undefined && { answers }), missing: state.missing.filter((name) => name !== question.name) });
    read().onChange?.(answers);
  };

  const submit = (event: Event) => {
    event.preventDefault();
    // An `onSubmit` of the app gets the answers, not the event of the form inside.
    event.stopPropagation();
    const props = read();
    if (props.disabled || props.loading) return;
    const questions = props.questions ?? [];
    const answers = answersOf(props, state);
    const steps = props.layout !== 'all';
    const at = stepOf(props, state);
    const last = !steps || at >= questions.length - 1;
    const missing = (last ? questions : questions.slice(at, at + 1)).filter((one) => one.required && isEmpty(answers[one.name])).map((one) => one.name);
    if (missing.length > 0) {
      put({ missing });
      return go(missing[0] as string, true);
    }
    if (!last) return go((questions[at + 1] as Question).name, false);
    props.onSubmit?.(Object.fromEntries(questions.flatMap(({ name }) => (isEmpty(answers[name]) ? [] : [[name, answers[name] as QuestionAnswer]]))));
  };

  const pressed = (event: KeyboardEvent) => {
    const { shortcuts, questions = [], layout } = read();
    const target = event.target as HTMLElement;
    if (!shortcuts || event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target.matches('textarea,select,input:not([type="radio"],[type="checkbox"])')) return;
    const shown = layout === 'all' ? target.closest('[data-question]') : item(questions[stepOf(read(), state)]?.name ?? '');
    // A key of another script still sits in the place of its letter.
    const key = /^[a-z0-9]$/i.test(event.key) ? event.key.toUpperCase() : event.code.replace(/^(Key|Digit|Numpad)/, '');
    const input = shown?.querySelector<HTMLInputElement>(`input[aria-keyshortcuts="${CSS.escape(key)}"]:not(:disabled)`);
    if (!input) return;
    event.preventDefault();
    input.focus();
    input.click();
  };

  const reset = (event: Event) =>
    setTimeout(() => {
      if (event.defaultPrevented) return;
      const start = questionnaireStart(read());
      put(start);
      read().onChange?.(start.answers);
    });

  // `change` for a choice, `input` for a text: each fires once per edit.
  const typed = (event: Event) => (event.target as HTMLElement).matches('[type="radio"],[type="checkbox"]') || answered(event);
  const chosen = (event: Event) => (event.target as HTMLElement).matches('[type="radio"],[type="checkbox"]') && answered(event);
  form.addEventListener('input', typed);
  form.addEventListener('change', chosen);
  form.addEventListener('submit', submit);
  form.addEventListener('keydown', pressed);
  form.addEventListener('reset', reset);
  update();
  return {
    update,
    back() {
      const before = (read().questions ?? [])[stepOf(read(), state) - 1];
      if (before) go(before.name, false);
    },
    stop() {
      form.removeEventListener('input', typed);
      form.removeEventListener('change', chosen);
      form.removeEventListener('submit', submit);
      form.removeEventListener('keydown', pressed);
      form.removeEventListener('reset', reset);
    },
  };
}
