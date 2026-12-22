import { useEffect, useRef } from 'react';
import {
  EndedOffer,
  setEndedOffer,
  useEndedOffer,
} from '@app/services/offerAnswerResult';

// Spec 0085 (AC-10): the "This offer has ended" notice, until something new comes. An offer or a job that
// was already on the phone when the offer ended doesn't clear it, or it would never show during a job.
export const useEndedOfferNotice = (orderIds: string[]): EndedOffer | null => {
  const ended = useEndedOffer();
  // What was on the phone when this notice was made.
  const before = useRef<{ ended: EndedOffer; ids: string[] } | null>(null);
  const idsKey = orderIds.join('|');

  useEffect(() => {
    if (!ended) {
      before.current = null;
    } else if (before.current?.ended !== ended) {
      before.current = { ended, ids: orderIds };
    } else if (orderIds.some(id => !before.current?.ids.includes(id))) {
      setEndedOffer(null);
    }
    // `idsKey` stands for the list, which is a new array on every draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, idsKey]);

  return ended;
};
