import { useState } from 'react';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useFormOutcome } from './useFormOutcome';

// Spec 0091 (AC-5, AC-6): sends one of the two reports to dispatch (a problem, a product) and says what came of it.
export const useSendReport = (refusedKey: string) => {
  const { t } = useTranslation();
  const [sending, setSending] = useState(false);
  const { failure, sent, tellFailure, tellSent, clearFailure } =
    useFormOutcome();

  const send = async (request: () => Promise<unknown>) => {
    setSending(true);
    clearFailure();
    try {
      await request();
      tellSent({
        title: t('translations:report_issue_sent_title'),
        line: t('translations:report_issue_sent_body'),
      });
    } catch (error) {
      // The message only: the whole error would print the rider's token in the log.
      console.log('Could not send the report', (error as Error)?.message);
      // With an answer, the server refused it (404: no longer this rider's), so trying again cannot help;
      // without one it never arrived, which is usually the signal.
      const refused = axios.isAxiosError(error) && !!error.response;
      tellFailure({
        title: t('translations:report_failed_title'),
        line: t(refused ? refusedKey : 'translations:report_failed_body'),
      });
    } finally {
      setSending(false);
    }
  };

  return { send, sending, failure, sent, clearFailure };
};
