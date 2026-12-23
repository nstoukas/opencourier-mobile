import React from 'react';
import { InfoIcon } from 'phosphor-react-native/src/icons/Info';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { OutcomeWords } from '@app/hooks/useFormOutcome';

type Props = { words: OutcomeWords | null };

// Spec 0091 (AC-5): why the form was not sent, over what the rider typed. Drawn as `FormPage`'s message.
export const FormFailure = ({ words }: Props) =>
  words ? (
    <StatusBox
      tone={words.calm ? 'blue' : 'red'}
      redWords={!words.calm}
      icon={words.calm ? InfoIcon : XCircleIcon}
      title={words.title}
      line={words.line}
      announce
      testID="form-failure"
    />
  ) : null;
