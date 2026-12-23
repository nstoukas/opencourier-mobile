import { act, cleanup, renderHook } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearRiderDataOnPhone } from './session';
import { setDoneNotice, useDoneNotice } from './doneNotice';
import { queryClient } from './queryClient';

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0087 (AC-13): a session the co-op ends forgets what that rider finished.
describe('clearRiderDataOnPhone and the done notice', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('clears it', async () => {
    const done = renderHook(() => useDoneNotice()).result;
    act(() => setDoneNotice({ kind: 'delivered', deliveryId: 'del-1' }));
    expect(done.current).not.toBeNull();

    await act(async () => {
      await clearRiderDataOnPhone({
        defaults: { headers: { common: {} } },
      } as any);
    });

    expect(done.current).toBeNull();
  });
});
