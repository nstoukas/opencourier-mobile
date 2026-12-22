// Spec 0085 (AC-9): answering an offer from its alert or notification clears the box that offer showed.
import { act, cleanup, renderHook } from '@testing-library/react-native';
import {
  clearOfferAnswerResult,
  setAnswerProblem,
  useAnswerProblem,
} from '@app/services/offerAnswerResult';
import { answerOffer } from './answerOffer';
import { offerKeyOf } from './answeredOffers';

jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      acceptOrder: jest.fn().mockResolvedValue({}),
      declineOrder: jest.fn().mockResolvedValue({}),
    },
  },
}));

describe('answerOffer clears the answer problem (spec 0085, AC-9)', () => {
  afterEach(() => {
    cleanup();
    clearOfferAnswerResult();
  });

  const offeredAt = '2026-12-23T10:00:00.000Z';
  const offer = (deliveryId: string) =>
    ({ deliveryId, offeredAt } as Parameters<typeof answerOffer>[0]);

  const show = (deliveryId: string) => {
    const hook = renderHook(() => useAnswerProblem());
    act(() =>
      setAnswerProblem({
        offerKeys: [offerKeyOf(deliveryId, offeredAt)],
        title: 'Your answer was not sent',
      }),
    );
    return hook;
  };

  it.each(['accept', 'decline'] as const)(
    '%s of this offer clears its box',
    async choice => {
      const hook = show(`problem-${choice}`);

      await act(async () => {
        await answerOffer(offer(`problem-${choice}`), choice);
      });

      expect(hook.result.current).toBeNull();
    },
  );

  it('an answer to another offer keeps it', async () => {
    const hook = show('problem-kept');

    await act(async () => {
      await answerOffer(offer('problem-other'), 'accept');
    });

    expect(hook.result.current).not.toBeNull();
  });
});
