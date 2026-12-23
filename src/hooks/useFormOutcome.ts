import { useCallback, useState } from 'react';
import { showDialog } from '@app/services/dialog';
import { useStillOpen } from './useStillOpen';

export type OutcomeWords = {
  title: string;
  line?: string;
  // Nothing went wrong, but it was not sent: the box is blue.
  calm?: boolean;
};

// Spec 0091 (AC-5, AC-6): what came of the last send. In the page while the rider is on it; in the app's dialog when
// they left before the answer came.
export const useFormOutcome = () => {
  const stillOpen = useStillOpen();
  const [failure, setFailure] = useState<OutcomeWords | null>(null);
  const [sent, setSent] = useState<OutcomeWords | null>(null);

  const tellFailure = useCallback(
    (words: OutcomeWords) =>
      stillOpen()
        ? setFailure(words)
        : showDialog({ title: words.title, body: words.line }),
    [stillOpen],
  );
  const tellSent = useCallback(
    (words: OutcomeWords) =>
      stillOpen()
        ? setSent(words)
        : showDialog({ title: words.title, body: words.line }),
    [stillOpen],
  );
  const clearFailure = useCallback(() => setFailure(null), []);

  return { failure, sent, tellFailure, tellSent, clearFailure, stillOpen };
};
