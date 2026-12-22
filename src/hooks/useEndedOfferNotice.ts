import { useEffect, useRef } from 'react';
import {
  EndedOffer,
  setEndedOffer,
  useEndedOffer,
} from '@app/services/offerAnswerResult';

// Spec 0085 (AC-10): the "This offer has ended" notice, until something new comes. An offer or a job that
// was already on the phone when the offer ended doesn't clear it, or it would never show during a job.
export const useEndedOfferNotice = (
  // An offer's key (its id and when it was offered) or a job's id: the same order offered again is new.
  orderKeys: string[],
): EndedOffer | null => {
  const ended = useEndedOffer();
  // What was on the phone when this notice was made.
  const before = useRef<{ ended: EndedOffer; keys: string[] } | null>(null);
  const listKey = orderKeys.join('|');

  useEffect(() => {
    if (!ended) {
      before.current = null;
    } else if (before.current?.ended !== ended) {
      before.current = { ended, keys: orderKeys };
    } else if (orderKeys.some(key => !before.current?.keys.includes(key))) {
      setEndedOffer(null);
    }
    // `listKey` stands for the list, which is a new array on every draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, listKey]);

  return ended;
};
