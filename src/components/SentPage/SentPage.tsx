import React from 'react';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { FormPage } from '@app/components/FormPage/FormPage';
import { OutcomeWords } from '@app/hooks/useFormOutcome';

type Props = {
  words: OutcomeWords;
  button: { title: string; onPress: () => void };
  // A second thing to do, under the words.
  children?: React.ReactNode;
};

// Spec 0091 (AC-6): in the form's place once it was sent.
export const SentPage = ({ words, button, children }: Props) => (
  <FormPage button={button}>
    <EmptyPage
      icon={CheckCircleIcon}
      title={words.title}
      line={words.line}
      testID="form-sent">
      {children}
    </EmptyPage>
  </FormPage>
);
