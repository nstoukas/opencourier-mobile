import axios from 'axios';
import i18next from 'i18next';
import { serverMessage } from '@app/hooks/useMoveDropoffPin';

// True when no response came back: a lost connection, or a timeout. The answer may still have landed.
export const gotNoAnswer = (error: unknown): boolean =>
  !axios.isAxiosError(error) || !error.response;

// Spec 0085 (AC-9): the words for an answer that failed, the same for a single offer and a pair, Accept
// and Decline. `automatic`: the phone's own accept failed, so the rider held nothing.
export const answerFailureOf = (
  error: unknown,
  automatic: boolean,
): { title: string; line?: string; sentence?: string } => {
  const sentence = serverMessage(error);
  if (automatic) {
    return {
      title: i18next.t('translations:offer_auto_accept_failed'),
      line: sentence ?? i18next.t('translations:offer_auto_accept_by_hand'),
      sentence,
    };
  }
  if (sentence) {
    return { title: sentence, sentence };
  }
  // A response with no sentence is still an answer from the server: it was sent, and refused.
  if (!gotNoAnswer(error)) {
    return { title: i18next.t('translations:offer_answer_not_accepted') };
  }
  return {
    title: i18next.t('translations:offer_answer_not_sent'),
    line: i18next.t('translations:offer_answer_hold_again'),
  };
};
