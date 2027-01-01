import { CLASS, type Question, type QuestionnaireAnswers, type QuestionnaireMessages, type QuestionnaireProps } from '@flowact/ui';
import { mountQuestionnaire, QUESTIONNAIRE_STYLE, questionnaireStart, questionnaireView, type Loose, type QuestionnaireHandle } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, type PropType, shallowRef, useId } from 'vue';
import { elementOf } from './input.ts';
import { useStyle } from './item-icon.ts';

export const Questionnaire = /* @__PURE__ */ defineComponent({
  name: 'FsQuestionnaire',
  props: {
    questions: { type: Array as PropType<readonly Question[]>, required: true },
    layout: String as PropType<'steps' | 'all'>,
    modelValue: Object as PropType<QuestionnaireAnswers>,
    defaultValue: Object as PropType<QuestionnaireAnswers>,
    step: String,
    defaultStep: String,
    errors: Object as PropType<Readonly<Record<string, string | undefined>>>,
    shortcuts: String as PropType<'letters' | 'numbers'>,
    disabled: Boolean,
    loading: Boolean,
    messages: Object as PropType<Partial<QuestionnaireMessages>>,
  },
  emits: { 'update:modelValue': (_answers: QuestionnaireAnswers) => true, 'update:step': (_name: string) => true, submit: (_answers: QuestionnaireAnswers) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('questionnaire', asked);
    const id = useId();
    const el = elementOf();
    const read = (): Loose<QuestionnaireProps> => {
      const { modelValue, ...rest } = props;
      return { ...rest, value: modelValue, onChange: (answers) => emit('update:modelValue', answers), onStepChange: (name) => emit('update:step', name), onSubmit: (answers) => emit('submit', answers) };
    };
    const state = shallowRef(questionnaireStart(read()));
    let handle: QuestionnaireHandle | undefined;
    useStyle(QUESTIONNAIRE_STYLE);
    onMounted(() => (handle = mountQuestionnaire(el() as HTMLFormElement, read, (next) => (state.value = next))));
    onUpdated(() => handle?.update());
    onBeforeUnmount(() => handle?.stop());
    return () => {
      const view = questionnaireView(id, read(), state.value);
      return h('form', { class: 'fs-quiz', novalidate: true }, [
        view.progress ? h('div', { class: 'fs-quiz-progress', key: 'progress' }, [h('span', view.progress.text), h('progress', view.progress.bar)]) : null,
        ...view.questions.map((one) =>
          h('fieldset', { class: 'fs-quiz-item', key: `q-${one.key}`, ...one.attrs }, [
            h('legend', { class: one.titleClass, id: one.titleId }, one.title),
            one.description ? h('p', { class: 'fs-quiz-desc', id: one.descriptionId }, one.description) : null,
            ...one.choices.map((choice) =>
              h('label', { class: 'fs-quiz-choice', key: choice.key }, [
                h('input', { ...choice.input, checked: choice.checked }),
                h('span', { class: 'fs-quiz-text' }, [h('span', choice.label), choice.description ? h('span', { class: 'fs-quiz-hint', id: choice.descriptionId }, choice.description) : null]),
                choice.shortcut ? h('kbd', { class: 'fs-kbd', 'aria-hidden': 'true' }, choice.shortcut) : null,
              ]),
            ),
            one.text ? h('label', { class: 'fs-quiz-own', key: 'text' }, [one.text.label ? h('span', one.text.label) : null, h(one.text.multiline ? 'textarea' : 'input', { ...one.text.attrs, value: one.text.value })]) : null,
            one.error ? h('p', { class: 'fs-quiz-error', id: one.errorId, key: 'error' }, one.error) : null,
          ]),
        ),
        h('div', { class: 'fs-quiz-actions', key: 'actions' }, [
          view.back ? h('button', { class: CLASS.button, key: 'back', ...view.back.attrs, onClick: () => handle?.back() }, view.back.text) : null,
          h('button', { class: CLASS.button, key: 'next', ...view.next.attrs }, [view.next.text, view.next.loading ? h('span', { class: 'fs-spinner', 'aria-hidden': 'true' }) : null]),
        ]),
      ]);
    };
  },
});
