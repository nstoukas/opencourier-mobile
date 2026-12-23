import { useCallback, useEffect, useRef } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { clearReviewNotice } from '@app/services/reviewNotice';
import { loadReviewSeen, markReviewsSeen } from '@app/services/reviewSeen';
import { ReviewRequest } from '@app/types/types';

// The answer stands at the top of the job's page: further down than this it is out of view.
const NEAR_TOP = 100;

const markRead = async (id: string) => {
  const seen = await loadReviewSeen();
  if (seen.includes(id)) {
    // Read before: a notice in the shade is about another answer.
    return;
  }
  clearReviewNotice();
  await markReviewsSeen([id]);
};

// Spec 0090 (AC-18): an answer that was in view on the job's page counts as read once the rider leaves, as on
// How offers and pay work. It can arrive after the rider has scrolled down, and then it was not seen. Known on
// this phone only. Gives the page's `onScroll`.
export const useAnswerRead = (review: ReviewRequest | null | undefined) => {
  const answerId = review?.status === 'ANSWERED' ? review.id : null;
  const offset = useRef(0);
  const inView = useRef<string | null>(null);
  const look = useCallback(() => {
    if (answerId && offset.current < NEAR_TOP) {
      inView.current = answerId;
    }
  }, [answerId]);
  useEffect(look, [look]);
  useEffect(
    () => () => {
      if (inView.current) {
        markRead(inView.current).catch(() => undefined);
      }
    },
    [],
  );
  return useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
      look();
    },
    [look],
  );
};
