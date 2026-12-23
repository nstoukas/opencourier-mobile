import { Linking } from 'react-native';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import '@app/localization/i18n';
import { beginSos } from '@app/hooks/useSos';
import { queryClient } from './queryClient';
import { services } from './service';
import { clearRiderDataOnPhone } from './session';
import { getSosClosedByCoop, setSosClosedByCoop } from './sosClosed';
import { dialEmergency, useDialerFailed } from './sosDialer';
import {
  clearSosNotices,
  getLastSosOutcome,
  resetSosSenderForTests,
  sendSos,
} from './sosSender';
import { resetSosStoreForTests, startSos } from './sosStore';

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0093 (AC-6): what the SOS screen says about the last SOS goes at a new hold, a logout and a
// session's end: the last send's outcome, the co-op's close and the dialer's failure.
describe('the notices of the last SOS', () => {
  let openURL: jest.SpyInstance;
  let dialerFailed: { current: boolean };

  beforeEach(async () => {
    jest.useFakeTimers();
    resetSosStoreForTests();
    resetSosSenderForTests();
    await AsyncStorage.clear();
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);

    // Leaves all three behind.
    await startSos('rider-1', { clientId: 'c1', heldAt: 1000 });
    const api: any = {
      start: jest.fn().mockResolvedValue({ kind: 'none' }),
    };
    await sendSos('rider-1', api, () => 'rider-1');
    setSosClosedByCoop(true);
    openURL.mockRejectedValueOnce(new Error('no dialer'));
    await act(async () => dialEmergency());
    dialerFailed = renderHook(() => useDialerFailed()).result;

    expect(getLastSosOutcome()).toBe('noSignal');
    expect(getSosClosedByCoop()).toBe(true);
    expect(dialerFailed.current).toBe(true);
  });

  afterEach(async () => {
    cleanup();
    act(() => clearSosNotices());
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it.each<[string, () => unknown]>([
    ['clearSosNotices', () => clearSosNotices()],
    ['a new hold', () => beginSos('rider-1', undefined)],
    ['a logout', () => services.logout()],
    [
      "a session's end",
      () =>
        clearRiderDataOnPhone({ defaults: { headers: { common: {} } } } as any),
    ],
  ])('%s clears all three', async (_name, run) => {
    await act(async () => {
      await run();
    });

    expect(getLastSosOutcome()).toBe('idle');
    expect(getSosClosedByCoop()).toBe(false);
    expect(dialerFailed.current).toBe(false);
  });
});
