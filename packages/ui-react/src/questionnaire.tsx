'use client';

import { useMessages } from '@flowact/react/language';
import { CLASS, type Attrs, type QuestionnaireProps } from '@flowact/ui';
import { mountQuestionnaire, QUESTIONNAIRE_STYLE, questionnaireStart, questionnaireView, type QuestionnaireHandle } from '@flowact/ui/internal';
import { type ComponentPropsWithRef, useCallback, useEffect, useId, useRef, useState } from 'react';
import { takesRef } from './compat.ts';
import { useAdopt } from './part.tsx';

type Native = Omit<ComponentPropsWithRef<'form'>, keyof QuestionnaireProps | 'children'> & { [data: `data-${string}`]: unknown };

const NAMES: Readonly<Record<string, string>> = { class: 'className', tabindex: 'tabIndex', autocomplete: 'autoComplete' };
/** React has names of its own for three of these attributes. */
const own = (attrs: Attrs): object => Object.fromEntries(Object.entries(attrs).map(([name, value]) => [NAMES[name] ?? name, value]));

export const Questionnaire = /* @__PURE__ */ takesRef(function Questionnaire({ questions, layout, value, defaultValue, onChange, step, defaultStep, onStepChange, errors, shortcuts, disabled, loading, onSubmit, messages: said, className, ref, ...rest }: QuestionnaireProps & Native) {
  const messages = useMessages('questionnaire', said);
  const props = { questions, layout, value, defaultValue, onChange, step, defaultStep, onStepChange, errors, shortcuts, disabled, loading, onSubmit, messages };
  const id = useId();
  const [state, draw] = useState(() => questionnaireStart(props));
  const form = useRef<HTMLFormElement | null>(null);
  const handle = useRef<QuestionnaireHandle>(undefined);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
    handle.current?.update();
  });
  useEffect(() => {
    handle.current = mountQuestionnaire(form.current as HTMLFormElement, () => latest.current, draw);
    return () => handle.current?.stop();
  }, []);
  const outer = useAdopt(QUESTIONNAIRE_STYLE, ref as never);
  const hold = useCallback(
    (el: HTMLFormElement | null) => {
      form.current = el;
      return outer(el);
    },
    [outer],
  );
  const view = questionnaireView(id, props, state);
  return (
    <form {...rest} noValidate className={className ? `fs-quiz ${className}` : 'fs-quiz'} ref={hold}>
      {view.progress && (
        <div className="fs-quiz-progress">
          <span>{view.progress.text}</span>
          <progress {...own(view.progress.bar)} />
        </div>
      )}
      {view.questions.map((one) => (
        <fieldset key={one.key} className="fs-quiz-item" {...own(one.attrs)}>
          <legend className={one.titleClass} id={one.titleId}>
            {one.title}
          </legend>
          {one.description && (
            <p className="fs-quiz-desc" id={one.descriptionId}>
              {one.description}
            </p>
          )}
          {one.choices.map((choice) => (
            <label key={choice.key} className="fs-quiz-choice">
              <input {...own(choice.input)} defaultChecked={choice.checked} />
              <span className="fs-quiz-text">
                <span>{choice.label}</span>
                {choice.description && (
                  <span className="fs-quiz-hint" id={choice.descriptionId}>
                    {choice.description}
                  </span>
                )}
              </span>
              {choice.shortcut && (
                <kbd className="fs-kbd" aria-hidden="true">
                  {choice.shortcut}
                </kbd>
              )}
            </label>
          ))}
          {one.text && (
            <label className="fs-quiz-own">
              {one.text.label && <span>{one.text.label}</span>}
              {one.text.multiline ? <textarea {...own(one.text.attrs)} defaultValue={one.text.value} /> : <input {...own(one.text.attrs)} defaultValue={one.text.value} />}
            </label>
          )}
          {one.error && (
            <p className="fs-quiz-error" id={one.errorId}>
              {one.error}
            </p>
          )}
        </fieldset>
      ))}
      <div className="fs-quiz-actions">
        {view.back && (
          <button className={CLASS.button} {...view.back.attrs} type="button" onClick={() => handle.current?.back()}>
            {view.back.text}
          </button>
        )}
        <button className={CLASS.button} {...view.next.attrs} type="submit">
          {view.next.text}
          {view.next.loading && <span className="fs-spinner" aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
});
