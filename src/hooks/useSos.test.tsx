import { Linking } from 'react-native';
import { renderHook, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import '@app/localization/i18n';
import { services } from '@app/services/service';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import * as dialog from '@app/services/dialog';
import {
  clearDialogs,
  dismissDialog,
  useOpenDialog,
} from '@app/services/dialog';
import {
  getSosClosedByCoop,
  setSosClosedByCoop,
} from '@app/services/sosClosed';
import { dialEmergency, useDialerFailed } from '@app/services/sosDialer';
import {
  clearSos,
  endSos,
  getSosRecord,
  isSharing,
  loadSosRecord,
  loadSosRecords,
  markSosStarted,
  resetSosStoreForTests,
  startSos,
} from '@app/services/sosStore';
import * as sosSenderModule from '@app/services/sosSender';
import * as sosStoreModule from '@app/services/sosStore';
import {
  SOS_ACTIVE_CHECK_RETRY_MS,
  SOS_SEND_EVERY_MS,
  SOS_STORE_WAIT_MS,
  beginSos,
  newSosClientId,
  openSosScreen,
  useSos,
} from './useSos';

jest.mock('@app/services/service', () => ({
  services: {
    sosService: {
      start: jest.fn(),
      getActive: jest.fn(),
      getState: jest.fn(),
      sendPoints: jest.fn(),
      end: jest.fn(),
    },
  },
}));

describe('useSos & beginSos (spec 0022, AC-3, AC-12)', () => {
  let dialogSpy: jest.SpyInstance;
  let openURLSpy: jest.SpyInstance;
  let isReadySpy: jest.SpyInstance;
  let getCurrentRouteSpy: jest.SpyInstance;
  let navigateSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.useFakeTimers();
    resetSosStoreForTests();
    sosSenderModule.resetSosSenderForTests();
    await AsyncStorage.clear();
    jest.clearAllMocks();
    (services.sosService.getState as jest.Mock)
      .mockReset()
      .mockResolvedValue({ kind: 'none' });

    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    setSosClosedByCoop(false);
    openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);

    isReadySpy = jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
    getCurrentRouteSpy = jest
      .spyOn(navigationRef, 'getCurrentRoute')
      .mockReturnValue({ name: 'Home', key: 'home-1' } as any);
    navigateSpy = jest
      .spyOn(navigationRef, 'navigate')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    dialogSpy.mockRestore();
    openURLSpy.mockRestore();
    isReadySpy.mockRestore();
    getCurrentRouteSpy.mockRestore();
    navigateSpy.mockRestore();
    jest.useRealTimers();
  });

  describe('newSosClientId', () => {
    it('returns an id of 8+ characters matching [A-Za-z0-9_-]', () => {
      const id = newSosClientId();
      expect(id.length).toBeGreaterThanOrEqual(8);
      expect(/^[A-Za-z0-9_-]+$/.test(id)).toBe(true);
    });
  });

  describe('openSosScreen', () => {
    it('navigates to RootScreen.Sos when ready and not currently on Sos screen', () => {
      openSosScreen();
      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
    });

    it('does not navigate if current route is already Sos', () => {
      getCurrentRouteSpy.mockReturnValue({ name: RootScreen.Sos, key: 's-1' });
      openSosScreen();
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('retries when navigationRef is not ready yet', () => {
      isReadySpy.mockReturnValue(false);
      openSosScreen(2);
      expect(navigateSpy).not.toHaveBeenCalled();

      // Becomes ready on retry timer
      isReadySpy.mockReturnValue(true);
      act(() => {
        jest.advanceTimersByTime(250);
      });
      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
    });
  });

  describe('beginSos (AC-3)', () => {
    it('writes the record BEFORE opening the dialer, opens Sos screen, and dials 112', async () => {
      let recordAtDialTime: any = null;
      openURLSpy.mockImplementationOnce(() => {
        recordAtDialTime = getSosRecord('rider-1');
        return Promise.resolve(true as any);
      });

      await beginSos('rider-1', 'del-100');

      // The record must exist in storage before dialer was opened
      expect(recordAtDialTime).toBeDefined();
      expect(recordAtDialTime.deliveryId).toBe('del-100');
      expect(recordAtDialTime.clientId.length).toBeGreaterThanOrEqual(8);
      expect(/^[A-Za-z0-9_-]+$/.test(recordAtDialTime.clientId)).toBe(true);
      expect(typeof recordAtDialTime.heldAt).toBe('number');

      // Opened Sos screen and opened dialer with tel:112
      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
      expect(openURLSpy).toHaveBeenCalledWith('tel:112');
    });

    it('a dialer that does not open after the hold is remembered for the SOS screen, with no dialog (AC-5)', async () => {
      openURLSpy.mockRejectedValueOnce(new Error('Dialer error'));

      await act(async () => {
        await beginSos('rider-1', undefined);
      });

      expect(renderHook(() => useDialerFailed()).result.current).toBe(true);
      expect(dialogSpy).not.toHaveBeenCalled();
    });

    it('when the phone cannot store the SOS, says the co-op was not alerted and still opens the dialer (AC-3)', async () => {
      const startSpy = jest
        .spyOn(sosStoreModule, 'startSos')
        .mockRejectedValueOnce(new Error('storage full'));

      await beginSos('rider-1', undefined);

      expect(openURLSpy).toHaveBeenCalledWith('tel:112');
      expect(dialogSpy).toHaveBeenCalledTimes(1);
      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'The co-op was not alerted',
        body: 'Call 112, then the co-op.',
      });
      // No SOS screen: it would say the co-op is being alerted.
      expect(navigateSpy).not.toHaveBeenCalled();
      startSpy.mockRestore();
    });

    it('a new hold forgets that the co-op closed the last SOS (AC-6)', async () => {
      setSosClosedByCoop(true);

      await beginSos('rider-1', undefined);

      expect(getSosClosedByCoop()).toBe(false);
    });
  });

  describe('useSos hook lifecycle & launch resume (AC-12)', () => {
    it('when a record kept on the phone is shared -> opens the Sos screen on login', async () => {
      await startSos('rider-1', { clientId: 'c-kept', heldAt: 1000 });

      renderHook(() => useSos('rider-1'));

      await act(async () => {
        for (let i = 0; i < 5; i++) {
          await Promise.resolve();
        }
      });

      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
      expect(services.sosService.getActive).not.toHaveBeenCalled();
    });

    it('with no record kept, GET sos/active answering ACTIVE -> resumes Sos with id and opens screen', async () => {
      (services.sosService.getActive as jest.Mock).mockResolvedValueOnce({
        id: 'inc-server-active',
        state: 'ACTIVE',
        deliveryId: null,
        startedAt: '2026-11-03T00:00:00.000Z',
      });

      renderHook(() => useSos('rider-1'));

      await act(async () => {
        for (let i = 0; i < 10; i++) {
          await Promise.resolve();
        }
      });

      expect(services.sosService.getActive).toHaveBeenCalledTimes(1);
      const record = await loadSosRecord('rider-1');
      expect(record?.incidentId).toBe('inc-server-active');
      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
    });

    it('with no record kept, GET sos/active answering null or not ACTIVE -> does nothing', async () => {
      // Returns null
      (services.sosService.getActive as jest.Mock).mockResolvedValueOnce(null);

      const { unmount } = renderHook(() => useSos('rider-1'));

      await act(async () => {
        for (let i = 0; i < 5; i++) {
          await Promise.resolve();
        }
      });

      expect(navigateSpy).not.toHaveBeenCalled();
      unmount();

      // Returns CLOSED
      (services.sosService.getActive as jest.Mock).mockResolvedValueOnce({
        id: 'inc-closed',
        state: 'CLOSED',
        deliveryId: null,
        startedAt: '2026-11-03T00:00:00.000Z',
      });

      renderHook(() => useSos('rider-1'));

      await act(async () => {
        for (let i = 0; i < 5; i++) {
          await Promise.resolve();
        }
      });

      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('runs sender at once when record exists, then every 5000 ms (and not before), and stops when record is gone (AC-5)', async () => {
      expect(SOS_SEND_EVERY_MS).toBe(5000);
      const sendSosSpy = jest
        .spyOn(sosSenderModule, 'sendSos')
        .mockResolvedValue('idle');

      await startSos('rider-1', { clientId: 'c1', heldAt: 1000 });

      const { unmount } = renderHook(({ courierId }) => useSos(courierId), {
        initialProps: { courierId: 'rider-1' },
      });

      // Called immediately on mount/appearance
      expect(sendSosSpy).toHaveBeenCalledTimes(1);

      // AC-5: waiting points are sent every 5 s (5000 ms), and not before
      act(() => {
        jest.advanceTimersByTime(4999);
      });
      expect(sendSosSpy).toHaveBeenCalledTimes(1);

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(sendSosSpy).toHaveBeenCalledTimes(2);

      // Keeps running every 5 s while the record exists
      act(() => {
        jest.advanceTimersByTime(4999);
      });
      expect(sendSosSpy).toHaveBeenCalledTimes(2);

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(sendSosSpy).toHaveBeenCalledTimes(3);

      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(sendSosSpy).toHaveBeenCalledTimes(4);

      // Once the record is gone, no more rounds
      await act(async () => {
        await clearSos('rider-1', 'c1');
      });

      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(sendSosSpy).toHaveBeenCalledTimes(4);

      act(() => {
        jest.advanceTimersByTime(10000);
      });
      expect(sendSosSpy).toHaveBeenCalledTimes(4);

      unmount();
      sendSosSpy.mockRestore();
    });
  });

  describe('closed by the co-op is said once (spec 0093, AC-6)', () => {
    let sendSosSpy: jest.SpyInstance;
    const flushSends = async () => {
      await act(async () => {
        for (let i = 0; i < 5; i++) {
          await Promise.resolve();
        }
      });
    };

    beforeEach(async () => {
      sendSosSpy = jest.spyOn(sosSenderModule, 'sendSos');
      await startSos('rider-1', { clientId: 'c1', heldAt: 1000 });
    });
    afterEach(() => sendSosSpy.mockRestore());

    // The sender marks it, then answers.
    const coopCloses = () =>
      sendSosSpy.mockImplementation(async () => {
        setSosClosedByCoop(true);
        return 'endedByCoop';
      });

    it('away from the SOS screen: one dialog, and the mark goes so no later round says it again', async () => {
      sendSosSpy.mockImplementationOnce(async () => {
        setSosClosedByCoop(true);
        return 'endedByCoop';
      });
      // Two rounds that joined the same answer, then later ones.
      sendSosSpy.mockResolvedValue('endedByCoop');

      renderHook(() => useSos('rider-1'));
      await flushSends();
      await act(async () => {
        jest.advanceTimersByTime(SOS_SEND_EVERY_MS * 2);
      });
      await flushSends();

      expect(sendSosSpy.mock.calls.length).toBeGreaterThan(1);
      expect(dialogSpy).toHaveBeenCalledTimes(1);
      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'The co-op closed your SOS',
        body: 'Your position is no longer shared.',
      });
      expect(getSosClosedByCoop()).toBe(false);
    });

    it('with the SOS screen in front: no dialog, and the mark stays for the screen', async () => {
      getCurrentRouteSpy.mockReturnValue({ name: RootScreen.Sos, key: 's-1' });
      coopCloses();

      renderHook(() => useSos('rider-1'));
      await flushSends();

      expect(dialogSpy).not.toHaveBeenCalled();
      expect(getSosClosedByCoop()).toBe(true);
    });

    it("the rider's own end, and a round that ended nothing, tell nothing", async () => {
      sendSosSpy.mockResolvedValue('idle');
      await endSos('rider-1', { kind: 'safe', tappedAt: 2000 });

      renderHook(() => useSos('rider-1'));
      await flushSends();

      expect(dialogSpy).not.toHaveBeenCalled();
    });
  });

  describe('112 never waits for the storage (spec 0093, AC-3)', () => {
    const NOT_ALERTED = {
      title: 'The co-op was not alerted',
      body: 'Call 112, then the co-op.',
    };
    let startSpy: jest.SpyInstance;
    let written: () => void;
    let failed: (error: Error) => void;

    beforeEach(() => {
      startSpy = jest.spyOn(sosStoreModule, 'startSos').mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            written = () => resolve(undefined as any);
            failed = reject;
          }),
      );
    });
    afterEach(() => startSpy.mockRestore());

    const pass = (ms: number) =>
      act(async () => {
        jest.advanceTimersByTime(ms);
      });
    const hold = async () => {
      let done: Promise<void>;
      await act(async () => {
        done = beginSos('rider-1', undefined);
      });
      return () => done;
    };

    it('a write that never ends: at 1.5 s the dialer opens and the dialog says the co-op was not alerted', async () => {
      expect(SOS_STORE_WAIT_MS).toBe(1500);
      await hold();

      await pass(1499);
      expect(openURLSpy).not.toHaveBeenCalled();
      expect(dialogSpy).not.toHaveBeenCalled();

      await pass(1);
      expect(openURLSpy).toHaveBeenCalledWith('tel:112');
      expect(dialogSpy.mock.calls).toEqual([[NOT_ALERTED]]);
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('a write that ends in time: the screen and the dialer at once, no dialog, and no timer left', async () => {
      const done = await hold();
      await pass(500);

      await act(async () => {
        written();
        await done();
      });

      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
      expect(openURLSpy).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
      await pass(10000);
      expect(dialogSpy).not.toHaveBeenCalled();
    });

    it('a write that ends late still opens the SOS screen', async () => {
      await hold();
      await pass(SOS_STORE_WAIT_MS);
      expect(navigateSpy).not.toHaveBeenCalled();

      await act(async () => {
        written();
      });

      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
      expect(openURLSpy).toHaveBeenCalledTimes(1);
    });

    it('a write refused in time says it once, and dials', async () => {
      const done = await hold();
      await pass(200);

      await act(async () => {
        failed(new Error('storage full'));
        await done();
      });
      await pass(10000);

      expect(dialogSpy.mock.calls).toEqual([[NOT_ALERTED]]);
      expect(openURLSpy).toHaveBeenCalledTimes(1);
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('a write refused late, with the dialog still open, leaves one dialog', async () => {
      dialogSpy.mockRestore();
      clearDialogs();
      await hold();
      await pass(SOS_STORE_WAIT_MS);

      await act(async () => {
        failed(new Error('storage full'));
      });

      const open = renderHook(() => useOpenDialog());
      expect(open.result.current?.title).toBe(NOT_ALERTED.title);
      act(() => {
        dismissDialog(open.result.current!);
      });
      expect(open.result.current).toBeNull();
    });
  });

  describe('a round that ends for nobody (spec 0093, AC-6)', () => {
    it.each([
      ['a logout', undefined],
      ['another rider', 'rider-2'],
    ])(
      'after %s: no dialog, and the marks are cleared',
      async (_name, next) => {
        let answer!: (value: 'endedByCoop') => void;
        const sendSosSpy = jest
          .spyOn(sosSenderModule, 'sendSos')
          .mockImplementationOnce(
            () => new Promise(resolve => (answer = resolve)),
          )
          .mockResolvedValue('idle');
        await startSos('rider-1', { clientId: 'c1', heldAt: 1000 });
        const hook = renderHook(
          ({ courierId }: { courierId: string | undefined }) =>
            useSos(courierId),
          { initialProps: { courierId: 'rider-1' as string | undefined } },
        );
        expect(sendSosSpy).toHaveBeenCalledTimes(1);
        openURLSpy.mockRejectedValueOnce(new Error('no dialer'));
        await act(async () => dialEmergency());
        const dialerFailed = renderHook(() => useDialerFailed());
        expect(dialerFailed.result.current).toBe(true);

        hook.rerender({ courierId: next });
        setSosClosedByCoop(true);
        await act(async () => {
          answer('endedByCoop');
        });

        expect(dialogSpy).not.toHaveBeenCalled();
        expect(getSosClosedByCoop()).toBe(false);
        expect(dialerFailed.result.current).toBe(false);
        sendSosSpy.mockRestore();
      },
    );
  });

  // Row 73 review fix (AC-4): a hold after "I'm safe" whose end is still
  // unsent starts a new SOS, which is shared.
  describe('a new hold while the last end waits for signal', () => {
    it('beginSos makes a new shared SOS with a new clientId and keeps the ended one; useSos shares again', async () => {
      const sendSosSpy = jest
        .spyOn(sosSenderModule, 'sendSos')
        .mockResolvedValue('noSignal');
      await startSos('rider-1', { clientId: 'c-old', heldAt: 1000 });
      await markSosStarted('rider-1', 'c-old', 'inc-old');
      await endSos('rider-1', { kind: 'safe', tappedAt: 2000 });

      const { result } = renderHook(() => useSos('rider-1'));
      expect(result.current).toBe(false);

      await act(async () => {
        await beginSos('rider-1', undefined);
      });

      const shown = getSosRecord('rider-1');
      expect(shown?.clientId).not.toBe('c-old');
      expect(shown?.incidentId).toBeUndefined();
      expect(isSharing(shown)).toBe(true);
      expect(result.current).toBe(true);
      const all = await loadSosRecords('rider-1');
      expect(all).toHaveLength(2);
      expect(all[0].clientId).toBe('c-old');
      expect(all[0].end?.kind).toBe('safe');
      expect(openURLSpy).toHaveBeenCalledWith('tel:112');
      sendSosSpy.mockRestore();
    });

    it('a hold while an SOS is still shared makes no second record', async () => {
      await startSos('rider-1', { clientId: 'c-live', heldAt: 1000 });

      await beginSos('rider-1', undefined);

      const all = await loadSosRecords('rider-1');
      expect(all.map(record => record.clientId)).toEqual(['c-live']);
    });
  });

  // Row 73 review fix (AC-12): the launch check is retried every 15 s when
  // the server cannot be asked.
  describe('launch check retry when GET sos/active fails', () => {
    const flush = async () => {
      await act(async () => {
        for (let i = 0; i < 10; i++) {
          await Promise.resolve();
        }
      });
    };
    const advance = async (ms: number) => {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
      await flush();
    };

    it('is 15 s', () => {
      expect(SOS_ACTIVE_CHECK_RETRY_MS).toBe(15000);
    });

    it('asks again after 15 s (not before), keeps asking until it answers, and resumes an active SOS found on a retry', async () => {
      const sendSosSpy = jest
        .spyOn(sosSenderModule, 'sendSos')
        .mockResolvedValue('idle');
      const getActive = services.sosService.getActive as jest.Mock;
      getActive
        .mockRejectedValueOnce(new Error('no signal'))
        .mockRejectedValueOnce(new Error('no signal'))
        .mockResolvedValueOnce({
          id: 'inc-found',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        });

      const { result } = renderHook(() => useSos('rider-1'));
      await flush();
      expect(getActive).toHaveBeenCalledTimes(1);

      await advance(SOS_ACTIVE_CHECK_RETRY_MS - 1);
      expect(getActive).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(getActive).toHaveBeenCalledTimes(2);
      expect(navigateSpy).not.toHaveBeenCalled();

      await advance(SOS_ACTIVE_CHECK_RETRY_MS);
      expect(getActive).toHaveBeenCalledTimes(3);
      expect((await loadSosRecord('rider-1'))?.incidentId).toBe('inc-found');
      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
      expect(result.current).toBe(true);

      // It answered: no more checks.
      await advance(SOS_ACTIVE_CHECK_RETRY_MS * 3);
      expect(getActive).toHaveBeenCalledTimes(3);
      sendSosSpy.mockRestore();
    });

    it('stops asking once the server answers with no active SOS', async () => {
      const getActive = services.sosService.getActive as jest.Mock;
      getActive
        .mockRejectedValueOnce(new Error('no signal'))
        .mockResolvedValueOnce(null);

      renderHook(() => useSos('rider-1'));
      await flush();
      await advance(SOS_ACTIVE_CHECK_RETRY_MS);
      expect(getActive).toHaveBeenCalledTimes(2);

      await advance(SOS_ACTIVE_CHECK_RETRY_MS * 3);
      expect(getActive).toHaveBeenCalledTimes(2);
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('does not retry after unmount', async () => {
      const getActive = services.sosService.getActive as jest.Mock;
      getActive.mockRejectedValue(new Error('no signal'));

      const { unmount } = renderHook(() => useSos('rider-1'));
      await flush();
      expect(getActive).toHaveBeenCalledTimes(1);

      unmount();
      await advance(SOS_ACTIVE_CHECK_RETRY_MS * 3);
      expect(getActive).toHaveBeenCalledTimes(1);
      getActive.mockReset();
    });

    it('does not retry after logout (courierId becomes undefined)', async () => {
      const getActive = services.sosService.getActive as jest.Mock;
      getActive.mockRejectedValue(new Error('no signal'));

      const { rerender } = renderHook(
        ({ courierId }: { courierId: string | undefined }) => useSos(courierId),
        { initialProps: { courierId: 'rider-1' as string | undefined } },
      );
      await flush();
      expect(getActive).toHaveBeenCalledTimes(1);

      rerender({ courierId: undefined });
      await advance(SOS_ACTIVE_CHECK_RETRY_MS * 3);
      expect(getActive).toHaveBeenCalledTimes(1);
      expect(navigateSpy).not.toHaveBeenCalled();
      getActive.mockReset();
    });
  });
});

// Row 341: the location is off, so no positions go out. The co-op's close must still reach the rider.
describe('useSos: the co-op closes an SOS with the location off (row 341)', () => {
  const api = services.sosService as jest.Mocked<typeof services.sosService>;
  let dialogSpy: jest.SpyInstance;
  let routeName: string;
  // What the server would say about the SOS right now.
  let serverState: 'ACTIVE' | 'CLOSED';

  beforeEach(async () => {
    jest.useFakeTimers();
    resetSosStoreForTests();
    sosSenderModule.resetSosSenderForTests();
    await AsyncStorage.clear();
    setSosClosedByCoop(false);
    routeName = 'Home';
    serverState = 'ACTIVE';

    api.getActive.mockReset().mockResolvedValue(null);
    api.start.mockReset().mockResolvedValue({
      kind: 'ok',
      result: {
        id: 'inc-1',
        state: 'ACTIVE',
        deliveryId: null,
        startedAt: '2026-11-03T00:00:00.000Z',
      },
    });
    api.getState
      .mockReset()
      .mockImplementation(async () => ({ kind: 'ok', result: serverState }));

    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
    jest.spyOn(navigationRef, 'navigate').mockImplementation(() => {});
    jest
      .spyOn(navigationRef, 'getCurrentRoute')
      .mockImplementation(() => ({ name: routeName, key: 'k' } as any));

    await startSos('rider-1', { clientId: 'c1', heldAt: Date.now() });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    setSosClosedByCoop(false);
  });

  // Lets the clock run, with the answers in between.
  const wait = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  // Runs until the phone has asked once. Gives up after a minute, so a phone
  // that never asks fails the test instead of looping for ever.
  const untilAsked = async () => {
    for (let i = 0; i < 60 && api.getState.mock.calls.length === 0; i++) {
      await wait(1000);
    }
    expect(api.getState).toHaveBeenCalled();
  };

  // Closed just after a question: the longest wait for the next one.
  const closeRightAfterAQuestion = async () => {
    await untilAsked();
    serverState = 'CLOSED';
  };

  it('says so in a dialog within a minute of the close', async () => {
    const { result } = renderHook(() => useSos('rider-1'));
    await closeRightAfterAQuestion();
    expect(dialogSpy).not.toHaveBeenCalled();

    await wait(60_000);

    expect(dialogSpy).toHaveBeenCalledTimes(1);
    expect(dialogSpy).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'The co-op closed your SOS' }),
    );
    expect(getSosRecord('rider-1')).toBeUndefined();
    expect(result.current).toBe(false);
  });

  it('on the SOS screen leaves the mark for the screen to say it, within a minute', async () => {
    routeName = RootScreen.Sos;
    renderHook(() => useSos('rider-1'));
    await closeRightAfterAQuestion();

    await wait(60_000);

    expect(getSosRecord('rider-1')).toBeUndefined();
    expect(getSosClosedByCoop()).toBe(true);
    expect(dialogSpy).not.toHaveBeenCalled();
  });

  it('keeps sharing while the server says ACTIVE, asking about every 30 s', async () => {
    const { result } = renderHook(() => useSos('rider-1'));

    await wait(5 * 60_000);

    expect(result.current).toBe(true);
    expect(dialogSpy).not.toHaveBeenCalled();
    expect(api.getState.mock.calls.length).toBeGreaterThanOrEqual(8);
    expect(api.getState.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it.each([
    ['logs out', undefined],
    ['is replaced by another rider', 'rider-2'],
  ])(
    'tells nobody when the rider %s while the question is in flight',
    async (_name, nextRider) => {
      let answer!: () => void;
      api.getState.mockImplementationOnce(
        () =>
          new Promise(resolve => {
            answer = () => resolve({ kind: 'ok', result: 'CLOSED' });
          }),
      );
      // The next rider has an SOS of their own, not yet at the server.
      if (nextRider) {
        await startSos(nextRider, { clientId: 'c2', heldAt: Date.now() });
      }
      const { rerender } = renderHook(
        ({ rider }: { rider: string | undefined }) => useSos(rider),
        { initialProps: { rider: 'rider-1' as string | undefined } },
      );
      await untilAsked();

      rerender({ rider: nextRider });
      await wait(0);
      await act(async () => answer());
      await wait(0);

      expect(dialogSpy).not.toHaveBeenCalled();
      expect(getSosClosedByCoop()).toBe(false);
      if (nextRider) {
        expect(await loadSosRecord(nextRider)).toBeDefined();
      }
    },
  );
});

// Row 345: the co-op closed the SOS and the phone has not heard. The rider holds again.
describe('useSos & beginSos: a hold made again while an SOS is shared (row 345)', () => {
  const api = services.sosService as jest.Mocked<typeof services.sosService>;
  let dialogSpy: jest.SpyInstance;

  const started = (id: string) => ({
    kind: 'ok' as const,
    result: {
      id,
      state: 'ACTIVE' as const,
      deliveryId: null,
      startedAt: '2026-11-03T00:00:00.000Z',
    },
  });
  const wait = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  beforeEach(async () => {
    jest.useFakeTimers();
    resetSosStoreForTests();
    sosSenderModule.resetSosSenderForTests();
    await AsyncStorage.clear();
    setSosClosedByCoop(false);
    api.getActive.mockReset().mockResolvedValue(null);
    api.start.mockReset().mockResolvedValue(started('inc-1'));
    api.getState
      .mockReset()
      .mockResolvedValue({ kind: 'ok', result: 'ACTIVE' });
    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
    jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
    jest.spyOn(navigationRef, 'navigate').mockImplementation(() => {});
    jest
      .spyOn(navigationRef, 'getCurrentRoute')
      .mockReturnValue({ name: 'Home', key: 'k' } as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    setSosClosedByCoop(false);
  });

  it('is sent at once, not at the next 5 s tick (R8)', async () => {
    await startSos('rider-1', { clientId: 'c1', heldAt: Date.now() });
    const { result } = renderHook(() => useSos('rider-1'));
    await wait(1000);
    expect(api.start).toHaveBeenCalledTimes(1);
    api.start.mockResolvedValue(started('inc-2'));

    await act(async () => {
      await beginSos('rider-1', undefined);
    });
    // Lets the answers in; the clock does not move.
    await wait(0);

    expect(api.start).toHaveBeenCalledTimes(2);
    expect(api.start.mock.calls[1][0].clientId).not.toBe('c1');
    expect(getSosRecord('rider-1')?.incidentId).toBe('inc-2');
    expect(result.current).toBe(true);
    expect(dialogSpy).not.toHaveBeenCalled();
  });

  it('a close of the last SOS heard while the hold is being stored is not left standing (R8)', async () => {
    let stored!: () => void;
    jest
      .spyOn(sosStoreModule, 'startSos')
      .mockImplementationOnce(() => new Promise(resolve => (stored = resolve)));

    const done = beginSos('rider-1', undefined);
    setSosClosedByCoop(true);
    stored();
    await done;

    expect(getSosClosedByCoop()).toBe(false);
  });
});
