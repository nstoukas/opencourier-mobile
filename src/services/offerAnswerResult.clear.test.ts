// Spec 0085 (AC-10): logout and session end forget what the last rider's answer ran into.
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { services } from './service';
import { clearRiderDataOnPhone, endExpiredSession } from './session';
import { queryClient } from './queryClient';
import {
  clearOfferAnswerResult,
  setAnswerProblem,
  setEndedOffer,
  useAnswerProblem,
  useEndedOffer,
} from './offerAnswerResult';

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

describe('offer answer result is cleared (spec 0085, AC-10)', () => {
  const http = () =>
    ({ defaults: { headers: { common: {} } } } as unknown as Parameters<
      typeof clearRiderDataOnPhone
    >[0]);

  beforeEach(() => {
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
  });

  afterEach(() => {
    cleanup();
    clearOfferAnswerResult();
    jest.restoreAllMocks();
  });

  const fill = () => {
    const hook = renderHook(() => ({
      problem: useAnswerProblem(),
      ended: useEndedOffer(),
    }));
    act(() => {
      setAnswerProblem({ offerKeys: ['a@1'], title: 'Refused' });
      setEndedOffer({ id: 'a', title: 'This offer has ended' });
    });
    expect(hook.result.current.problem).not.toBeNull();
    expect(hook.result.current.ended).not.toBeNull();
    return hook;
  };

  it.each([
    ['logout', () => services.logout()],
    ['clearRiderDataOnPhone', () => clearRiderDataOnPhone(http())],
    ['endExpiredSession', () => endExpiredSession(http())],
  ])('%s clears the problem and the ended notice', async (_name, run) => {
    const hook = fill();

    await act(async () => {
      await run();
    });

    expect(hook.result.current).toEqual({ problem: null, ended: null });
  });
});
