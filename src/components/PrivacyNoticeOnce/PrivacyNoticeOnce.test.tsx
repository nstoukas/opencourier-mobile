import React from 'react';
import {
  act,
  fireEvent,
  render,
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

  const mount = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <PrivacyNoticeOnce courierId="courier-1" offline />
      </QueryClientProvider>,
    );

  const shown = () => screen.queryByTestId('privacy-notice-once');

  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    await i18n.changeLanguage('el');
    mockSosRecord = undefined;
    routeName = 'Home';
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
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
});
