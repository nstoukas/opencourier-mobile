import React from 'react';
import { AppState } from 'react-native';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '@app/localization/i18n';
import { client } from '@app/services/Client';
import * as notices from '@app/services/privacyNotice';
import * as phone from '@app/services/offerPush/phone';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { useReportFullScreenCard } from '@app/services/fullScreenCards';
import { PrivacyNoticeOnce } from './PrivacyNoticeOnce';

// The SOS record the component reads; each test sets it. A record without `end` is a shared SOS.
let mockSosRecord: { end?: unknown } | undefined;
jest.mock('@app/hooks/useSos', () => ({
  useSosRecord: () => mockSosRecord,
}));

// Spec 0078, AC-24: the one time notice screen.
describe('PrivacyNoticeOnce (spec 0078, AC-24)', () => {
  let queryClient: QueryClient;
  let fetchSpy: jest.SpyInstance;
  let alertSpy: jest.SpyInstance;
  let routeName: string | undefined;

  const notice = (over: Record<string, unknown> = {}) => ({
    content: 'The notice text',
    isDraft: false,
    approvedAt: '2026-12-17T10:00:00.000Z',
    showVersion: 'v1',
    ...over,
  });

  // Puts the two lists Home reads in the cache, as Home does; calm means both empty.
  const setLists = (
    jobs: unknown[] | undefined,
    offers: unknown[] | undefined,
  ) => {
    if (jobs) {
      queryClient.setQueryData([QueryKeys.inProgressOrders], jobs);
    }
    if (offers) {
      queryClient.setQueryData([QueryKeys.newOrders], offers);
    }
  };

  const mount = (offline = true) =>
    render(
      <QueryClientProvider client={queryClient}>
        <PrivacyNoticeOnce courierId="courier-1" offline={offline} />
      </QueryClientProvider>,
    );

  // Re-renders the same tree with another status, as the router does when the rider goes Online or Offline.
  const setOffline = (view: ReturnType<typeof mount>, offline: boolean) =>
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <PrivacyNoticeOnce courierId="courier-1" offline={offline} />
      </QueryClientProvider>,
    );

  // A cancelled or taken away job's card, as the router's notice learns of it (through the shared store).
  const mountCard = (showing: boolean) =>
    renderHook(
      ({ on }: { on: boolean }) => useReportFullScreenCard('cancelled', on),
      { initialProps: { on: showing } },
    );

  const shown = () => screen.queryByTestId('privacy-notice-once');

  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    await i18n.changeLanguage('el');
    mockSosRecord = undefined;
    routeName = 'Home';
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    fetchSpy = jest
      .spyOn(notices, 'fetchRiderNotice')
      .mockResolvedValue(notice() as any);
    alertSpy = jest
      .spyOn(phone, 'isAlertScreenInFront')
      .mockResolvedValue(false);
    jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
    jest
      .spyOn(navigationRef, 'getCurrentRoute')
      .mockImplementation(
        () => (routeName ? { name: routeName } : undefined) as any,
      );
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('shows the notice once, on its own, at a calm moment, in Greek with one OK button', async () => {
    setLists([], []);
    mount();
    expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    expect(screen.getByText('The notice text')).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:privacy_notice_ok')),
    ).toBeTruthy();
    expect(i18n.t('translations:privacy_notice_ok')).toBe('Εντάξει');
  });

  it('one tap closes it, remembers the version under oc_privacy_seen and sends nothing', async () => {
    setLists([], []);
    const post = jest.spyOn(client, 'post');
    const put = jest.spyOn(client, 'put');
    mount();
    await screen.findByTestId('privacy-notice-once');

    fireEvent.press(screen.getByText(i18n.t('translations:privacy_notice_ok')));

    await waitFor(() => expect(shown()).toBeNull());
    await waitFor(async () =>
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBe('v1'),
    );
    expect(post).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('does not show again after closing, even when it looks again', async () => {
    setLists([], []);
    mount();
    await screen.findByTestId('privacy-notice-once');
    fireEvent.press(screen.getByText(i18n.t('translations:privacy_notice_ok')));
    await waitFor(() => expect(shown()).toBeNull());
    // Give any stray effect time to reopen it.
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    expect(shown()).toBeNull();
  });

  it('does not show a version this phone already showed (restart)', async () => {
    await AsyncStorage.setItem('oc_privacy_seen', 'v1');
    setLists([], []);
    mount();
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    expect(shown()).toBeNull();
  });

  it('shows again when the server showVersion changes', async () => {
    await AsyncStorage.setItem('oc_privacy_seen', 'v1');
    fetchSpy.mockResolvedValue(notice({ showVersion: 'v2' }) as any);
    setLists([], []);
    mount();
    expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
  });

  it('never shows a draft (showVersion null)', async () => {
    fetchSpy.mockResolvedValue(
      notice({ showVersion: null, isDraft: true }) as any,
    );
    setLists([], []);
    mount();
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    expect(shown()).toBeNull();
  });

  it('never shows a draft even if a showVersion arrived', async () => {
    fetchSpy.mockResolvedValue(notice({ isDraft: true }) as any);
    setLists([], []);
    mount();
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    expect(shown()).toBeNull();
  });

  it('does not crash when storage cannot be read, and shows the notice (safe side)', async () => {
    jest
      .spyOn(AsyncStorage, 'getItem')
      .mockRejectedValueOnce(new Error('disk'));
    setLists([], []);
    mount();
    expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
  });

  it('does not crash when storage cannot be written; it still closes', async () => {
    jest
      .spyOn(AsyncStorage, 'setItem')
      .mockRejectedValueOnce(new Error('full'));
    setLists([], []);
    mount();
    await screen.findByTestId('privacy-notice-once');
    fireEvent.press(screen.getByText(i18n.t('translations:privacy_notice_ok')));
    await waitFor(() => expect(shown()).toBeNull());
  });

  describe('never over a job, an offer or an SOS', () => {
    const stayedClosed = async () => {
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
      });
      expect(shown()).toBeNull();
    };

    it('waits while the rider holds a job, then shows when it is gone', async () => {
      setLists([{ id: 'job' }], []);
      mount();
      await stayedClosed();
      act(() => setLists([], []));
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('waits while an offer is showing', async () => {
      setLists([], [{ id: 'offer' }]);
      mount();
      await stayedClosed();
    });

    it('waits while the job and offer lists have not loaded yet', async () => {
      mount();
      await stayedClosed();
    });

    it('waits while only one of the two lists has loaded', async () => {
      setLists([], undefined);
      mount();
      await stayedClosed();
    });

    it('waits while the rider shares an SOS', async () => {
      mockSosRecord = { end: undefined };
      setLists([], []);
      mount();
      await stayedClosed();
    });

    it('is not held back by an SOS that has ended', async () => {
      mockSosRecord = { end: { at: 1 } };
      setLists([], []);
      mount();
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('waits while the SOS screen is in front', async () => {
      routeName = RootScreen.Sos;
      setLists([], []);
      mount();
      await stayedClosed();
    });

    it('waits while the full screen offer alert is in front, and shows once it is gone', async () => {
      jest.useFakeTimers();
      try {
        alertSpy.mockResolvedValue(true);
        setLists([], []);
        mount();
        await act(async () => {
          await jest.advanceTimersByTimeAsync(100);
        });
        expect(shown()).toBeNull();
        expect(alertSpy).toHaveBeenCalled();

        // The alert goes away; it looks again every 15 seconds.
        alertSpy.mockResolvedValue(false);
        await act(async () => {
          await jest.advanceTimersByTimeAsync(15_000);
        });
        expect(shown()).toBeTruthy();
      } finally {
        jest.useRealTimers();
      }
    });

    it('steps aside when an offer arrives while it is open, and comes back when calm', async () => {
      setLists([], []);
      mount();
      await screen.findByTestId('privacy-notice-once');

      act(() => setLists([], [{ id: 'offer' }]));
      await waitFor(() => expect(shown()).toBeNull());
      // Stepping aside is not "seen": nothing was stored.
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();

      act(() => setLists([], []));
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('steps aside when an SOS starts while it is open', async () => {
      setLists([], []);
      const view = mount();
      await screen.findByTestId('privacy-notice-once');

      mockSosRecord = { end: undefined };
      // The SOS store is read through a hook; a fresh render of the same tree reads the new record.
      view.rerender(
        <QueryClientProvider client={queryClient}>
          <PrivacyNoticeOnce courierId="courier-1" offline />
        </QueryClientProvider>,
      );
      await waitFor(() => expect(shown()).toBeNull());
    });
  });

  // Review of slice 4, safety: the notice never covers Home while a cancelled or taken away job's card is up.
  describe('never over a cancelled or taken away job card', () => {
    const stayedClosed = async () => {
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
      });
      expect(shown()).toBeNull();
    };

    it('waits while a full screen card covers Home, and opens once the card is closed', async () => {
      setLists([], []);
      const card = mountCard(true);
      mount();
      await stayedClosed();

      act(() => card.rerender({ on: false }));
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
      card.unmount();
    });

    it('steps aside when a card appears while it is open, without marking it seen', async () => {
      setLists([], []);
      const view = mount();
      await view.findByTestId('privacy-notice-once');

      const card = mountCard(true);
      await waitFor(() =>
        expect(view.queryByTestId('privacy-notice-once')).toBeNull(),
      );
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();

      act(() => card.unmount());
      expect(await view.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('a card that is set aside to its banner no longer holds it back', async () => {
      setLists([], []);
      const card = mountCard(true);
      mount();
      await stayedClosed();
      // Later: the card reports false (only a banner is left).
      act(() => card.rerender({ on: false }));
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
      card.unmount();
    });
  });

  // Operator's call (review of slice 4): only while Offline, so it never sits over Home's SOS button while riding.
  describe('only while the rider is Offline', () => {
    it('does not open while the rider is not Offline, even when everything else is calm', async () => {
      setLists([], []);
      mount(false);
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
      });
      expect(shown()).toBeNull();
    });

    it('opens when the rider goes Offline', async () => {
      setLists([], []);
      const view = mount(false);
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 50));
      });
      expect(shown()).toBeNull();

      setOffline(view, true);
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('steps aside when the rider goes Online while it is open', async () => {
      setLists([], []);
      const view = mount(true);
      await screen.findByTestId('privacy-notice-once');

      setOffline(view, false);
      await waitFor(() => expect(shown()).toBeNull());
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();
    });
  });

  describe('waits while the offer list is being fetched', () => {
    it('stays closed while a fetch of the offers is under way, and opens when it ends', async () => {
      setLists([], []);
      let finish!: (value: unknown[]) => void;
      // A fetch of the key the notice watches: the same thing Home does when the live connection announces an offer.
      const fetching = queryClient.fetchQuery({
        queryKey: [QueryKeys.newOrders],
        queryFn: () =>
          new Promise<unknown[]>(resolve => {
            finish = resolve;
          }),
        staleTime: 0,
      });
      mount();
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
      });
      expect(shown()).toBeNull();

      await act(async () => {
        finish([]);
        await fetching;
      });
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('stays closed when the fetch ends with an offer', async () => {
      setLists([], []);
      let finish!: (value: unknown[]) => void;
      const fetching = queryClient.fetchQuery({
        queryKey: [QueryKeys.newOrders],
        queryFn: () =>
          new Promise<unknown[]>(resolve => {
            finish = resolve;
          }),
        staleTime: 0,
      });
      mount();
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 50));
      });
      await act(async () => {
        finish([{ id: 'offer' }]);
        await fetching;
      });
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
      });
      expect(shown()).toBeNull();
    });
  });

  // Review of slice 4: a rider who keeps the app open for days still gets a newly approved notice.
  // Row 408: a job list kept from yesterday can say "no job" while the server knows of one.
  describe('waits while the job list is being fetched', () => {
    // Starts a reload of the job list, as Home does; it ends when the test calls `finish`.
    const reloadJobs = () => {
      let finish!: (jobs: unknown[]) => void;
      const fetching = queryClient.fetchQuery({
        queryKey: [QueryKeys.inProgressOrders],
        queryFn: () =>
          new Promise<unknown[]>(resolve => {
            finish = resolve;
          }),
        staleTime: 0,
      });
      return async (jobs: unknown[]) => {
        await act(async () => {
          finish(jobs);
          await fetching;
        });
      };
    };
    // Long enough for the notice, the phone's memory and the alert check to have answered.
    const settle = () =>
      act(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
      });

    it('stays closed over an old empty list, and opens when the reload ends with no job', async () => {
      setLists([], []);
      const finish = reloadJobs();
      mount();
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      await settle();
      expect(shown()).toBeNull();

      await finish([]);
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('stays closed when the reload ends with a job', async () => {
      setLists([], []);
      const finish = reloadJobs();
      mount();
      await settle();
      expect(shown()).toBeNull();

      await finish([{ id: 'job' }]);
      await settle();
      expect(shown()).toBeNull();
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();
    });

    it('a reload that starts while the rider reads it does not close it', async () => {
      setLists([], []);
      mount();
      await screen.findByTestId('privacy-notice-once');

      let finish!: (jobs: unknown[]) => Promise<void>;
      act(() => {
        finish = reloadJobs();
      });
      await settle();
      expect(
        queryClient.isFetching({ queryKey: [QueryKeys.inProgressOrders] }),
      ).toBe(1);
      expect(shown()).toBeTruthy();

      await finish([]);
      await settle();
      expect(shown()).toBeTruthy();
    });

    it('a reload that brings a job closes it, without marking it seen', async () => {
      setLists([], []);
      mount();
      await screen.findByTestId('privacy-notice-once');

      let finish!: (jobs: unknown[]) => Promise<void>;
      act(() => {
        finish = reloadJobs();
      });
      await finish([{ id: 'job' }]);
      await waitFor(() => expect(shown()).toBeNull());
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();
    });
  });

  describe('reads the notice again when the app returns to the front', () => {
    const captureAppStateListener = () => {
      const remove = jest.fn();
      let listener: ((state: string) => void) | undefined;
      jest
        .spyOn(AppState, 'addEventListener')
        .mockImplementation((_type: any, handler: any) => {
          listener = handler;
          return { remove } as any;
        });
      return { remove, fire: (state: string) => listener?.(state) };
    };

    it('asks the server again on active, and not on background or inactive', async () => {
      const app = captureAppStateListener();
      setLists([], []);
      mount();
      await screen.findByTestId('privacy-notice-once');
      const before = fetchSpy.mock.calls.length;

      await act(async () => app.fire('background'));
      await act(async () => app.fire('inactive'));
      expect(fetchSpy.mock.calls.length).toBe(before);

      await act(async () => app.fire('active'));
      await waitFor(() => expect(fetchSpy.mock.calls.length).toBe(before + 1));
    });

    it('shows a notice approved while the app was in the background', async () => {
      const app = captureAppStateListener();
      await AsyncStorage.setItem('oc_privacy_seen', 'v1');
      setLists([], []);
      mount();
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 50));
      });
      expect(shown()).toBeNull();

      fetchSpy.mockResolvedValue(notice({ showVersion: 'v2' }) as any);
      await act(async () => app.fire('active'));
      expect(await screen.findByTestId('privacy-notice-once')).toBeTruthy();
    });

    it('stops listening when it unmounts', async () => {
      const app = captureAppStateListener();
      setLists([], []);
      const view = mount();
      await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
      view.unmount();
      expect(app.remove).toHaveBeenCalled();
    });

    it('a failed read when the app returns does not crash it', async () => {
      const app = captureAppStateListener();
      setLists([], []);
      mount();
      await screen.findByTestId('privacy-notice-once');
      fetchSpy.mockRejectedValue(new Error('offline'));
      await act(async () => app.fire('active'));
      expect(shown()).toBeTruthy();
    });
  });

  // Review of slice 4: the 15 second look again runs only while owed, closed and not busy, and is cleared on unmount.
  describe('the 15 second timer', () => {
    let setIntervalSpy: jest.SpyInstance;
    let clearIntervalSpy: jest.SpyInstance;
    const recheckTimers = () =>
      setIntervalSpy.mock.calls.filter(call => call[1] === 15_000);

    beforeEach(() => {
      jest.useFakeTimers();
      setIntervalSpy = jest.spyOn(global, 'setInterval');
      clearIntervalSpy = jest.spyOn(global, 'clearInterval');
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    const settleMount = async () => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });
    };

    it('runs while the notice is owed but the alert screen is in front, and is cleared on unmount', async () => {
      alertSpy.mockResolvedValue(true);
      setLists([], []);
      const view = mount();
      await settleMount();
      expect(recheckTimers().length).toBe(1);
      const timerId =
        setIntervalSpy.mock.results[
          setIntervalSpy.mock.calls.findIndex(call => call[1] === 15_000)
        ].value;

      view.unmount();
      expect(clearIntervalSpy).toHaveBeenCalledWith(timerId);
    });

    it('does not run while the rider is busy (an offer showing)', async () => {
      setLists([], [{ id: 'offer' }]);
      mount();
      await settleMount();
      expect(recheckTimers().length).toBe(0);
    });

    it('does not run while the rider is not Offline', async () => {
      setLists([], []);
      mount(false);
      await settleMount();
      expect(recheckTimers().length).toBe(0);
    });

    it('does not run when nothing is owed (the version was already shown)', async () => {
      await AsyncStorage.setItem('oc_privacy_seen', 'v1');
      setLists([], []);
      mount();
      await settleMount();
      expect(recheckTimers().length).toBe(0);
    });

    it('is cleared once the notice is open', async () => {
      setLists([], []);
      mount();
      await settleMount();
      expect(shown()).toBeTruthy();
      // It may have been set while the notice was still on its way to the screen; it must be gone now.
      const index = setIntervalSpy.mock.calls.findIndex(
        call => call[1] === 15_000,
      );
      if (index >= 0) {
        expect(clearIntervalSpy).toHaveBeenCalledWith(
          setIntervalSpy.mock.results[index].value,
        );
      }
      // And nothing is left ticking: a quarter of an hour passes with no new timer.
      const before = recheckTimers().length;
      await act(async () => {
        await jest.advanceTimersByTimeAsync(60_000);
      });
      expect(recheckTimers().length).toBe(before);
    });
  });
});
