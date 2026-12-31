/** A short survey: one question at a time, and the answers at the end. */
import { Button, Card, CardContent, DataList, DataListItem, DataListLabel, DataListValue, Heading, Questionnaire, Stack, Text } from '@flowact/ui-react';
import type { Question, QuestionnaireAnswers } from '@flowact/ui';
import { useState } from 'react';

const ASK: readonly Question[] = [
  { name: 'how', title: 'How was the day on site?', required: true, choices: [{ value: 'good', label: 'Good' }, { value: 'fine', label: 'It was fine' }, { value: 'hard', label: 'Hard' }] },
  { name: 'slow', title: 'What held you up?', description: 'Pick as many as you like.', multiple: true, choices: [{ value: 'parts', label: 'Parts were missing' }, { value: 'rain', label: 'Rain' }, { value: 'people', label: 'Too few people' }, { value: 'plan', label: 'The plan was wrong' }] },
  { name: 'words', title: 'What should change tomorrow?', text: true },
];

export function Feedback() {
  const [answers, setAnswers] = useState<QuestionnaireAnswers>();
  return (
    <div className="room middle">
      <div className="wizard">
        <Stack gap={1}><Heading as="h1" size={1}>End of the day</Heading><Text tone="muted">Three questions, one minute. Your answers go to the site lead without your name.</Text></Stack>
        {answers ? (
          <Card><CardContent>
            <Heading as="h2" size={3}>Thank you</Heading>
            <DataList divided>{ASK.map(({ name, title, choices }) => { const one = answers[name]; const said = [...(one?.choices ?? []).map((value) => choices?.find((choice) => choice.value === value)?.label ?? value), ...(one?.text ? [one.text] : [])]; return <DataListItem key={name}><DataListLabel>{title}</DataListLabel><DataListValue>{said.join(', ') || 'No answer'}</DataListValue></DataListItem>; })}</DataList>
            <Button onPress={() => setAnswers(undefined)}>Answer again</Button>
          </CardContent></Card>
        ) : <Card><CardContent><Questionnaire questions={ASK} onSubmit={setAnswers} /></CardContent></Card>}
      </div>
    </div>
  );
}
