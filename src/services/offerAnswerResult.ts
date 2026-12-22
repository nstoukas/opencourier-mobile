import { useSyncExternalStore } from 'react';

// Spec 0085 (AC-9, AC-10): what went wrong with the rider's last answer to an offer. In memory only,
// never saved or sent. `useHomeOrders` writes it; the offer's card and Home's notices read it.
export type AnswerProblem = {
  // The offer, or both offers of a pair: either can be the one the card is about.
  offerKeys: string[];
  title: string;
  line?: string;
  // The server's own sentence, if it sent one: all that is still worth saying once the offer is gone.
  sentence?: string;
  // Why the phone sent nothing at all, so the box goes when that is over. Left out for a failed send.
  cause?: 'sos' | 'loading';
};

export type EndedOffer = { id: string; title: string };

type Result = { problem: AnswerProblem | null; ended: EndedOffer | null };

let result: Result = { problem: null, ended: null };
const listeners = new Set<() => void>();

const change = (next: Partial<Result>) => {
  // `...` copies the old object with the new parts over it. A new object is how React sees a change.
  result = { ...result, ...next };
  listeners.forEach(listener => listener());
};

export const setAnswerProblem = (problem: AnswerProblem | null): void => {
  if (problem !== result.problem) {
    change({ problem });
  }
};

// These offers were answered again, or ended: what the last answer ran into is over. A problem about
// another offer stays.
export const clearAnswerProblemOf = (offerKeys: string[]): void => {
  if (result.problem?.offerKeys.some(key => offerKeys.includes(key))) {
    change({ problem: null });
  }
};

export const setEndedOffer = (ended: EndedOffer | null): void => {
  if (ended !== result.ended) {
    change({ ended });
  }
};

export const clearOfferAnswerResult = (): void =>
  change({ problem: null, ended: null });

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useAnswerProblem = (): AnswerProblem | null =>
  useSyncExternalStore(subscribe, () => result.problem);

export const useEndedOffer = (): EndedOffer | null =>
  useSyncExternalStore(subscribe, () => result.ended);
