import React from 'react';
import { AppState, Text } from 'react-native';
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import i18n from '@app/localization/i18n';
import { UserStatus } from '@app/types/types';
import { client } from '@app/services/Client';
import {
  clearDismissedNotices,
  dismissNotice,
} from '@app/services/dismissedNotices';
import { setLatestFix } from '@app/services/latestFix';
import {
  clearOfferAnswerResult,
  setEndedOffer,
  useEndedOffer,
} from '@app/services/offerAnswerResult';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import {
  addDonePay,
  clearDoneNotice,
  setDoneNotice,
} from '@app/services/doneNotice';
import { setAppLocale } from '@app/utilities/locale';
import { setLocationOff } from '@app/services/locationOff';
import * as jobStepOutbox from '@app/services/jobStepOutbox';
import { OutboxItem, resetOutboxForTests } from '@app/services/jobStepOutbox';
import {
  clearRemovalNotices,
  showRemovalDecision,
} from '@app/services/removalNotice/removalNotice';
import { useReportSetAsideJob } from '@app/services/setAsideJobs';
import * as useSosModule from '@app/hooks/useSos';
import * as locationSettings from '@app/utilities/locationSettings';
import {
  useDispatchState,
  useIsDispatchStopped,
  type DispatchState,
} from '@app/hooks/useDispatchState';
import {
  receiveDispatchStopNotice,
  resetDispatchStopNoticesForTests,
} from '@app/services/dispatchStopNotice/dispatchStopNotice';
import { dispatchStopSentence } from '@app/utilities/dispatchStopSentence';
import { useShiftNow } from '@app/hooks/useShiftNow';
import { useConnectionTrouble } from '@app/hooks/useConnectionTrouble';
import { useHomeNotices } from './useHomeNotices';
import { MapNotices } from '@app/components/MapNotices/MapNotices';

jest.mock('@app/services/Client', () => ({
  client: { get: jest.fn() },
}));

jest.mock('@app/hooks/useDispatchState', () => {
  const actual = jest.requireActual('@app/hooks/useDispatchState');
  return {
    ...actual,
    useDispatchState: jest.fn(),
  };
});

jest.mock('@app/hooks/useShiftNow', () => ({
  useShiftNow: jest.fn(),
}));

jest.mock('@app/hooks/useConnectionTrouble', () => ({
  useConnectionTrouble: jest.fn(),
}));

const seedOutbox = async (items: OutboxItem[]) => {
  resetOutboxForTests();
  await AsyncStorage.setItem('jobStepOutbox', JSON.stringify(items));
  await jobStepOutbox.waitingCount('__init__');
};

// Spec 0084 (AC-13 to AC-20) + rules preserved from deleted DispatchStopBanner, RefusedSteps,
// RemovalNotices, LocationOffBanner, SosActiveBanner, and ShiftBanner tests.
describe('useHomeNotices (spec 0084 AC-13 to AC-20)', () => {
  const baseInput = {
    userStatus: UserStatus.Online,
    courierId: 'rider-1',
    inFront: true,
    sosActive: false,
    holdsJob: false,
    routeMissingFor: null as 'offer' | 'job' | null,
    orderKeys: [] as string[],
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');
    await AsyncStorage.clear();
    resetOutboxForTests();
    clearDismissedNotices();
    clearOfferAnswerResult();
    clearRemovalNotices();
    setLocationOff(false);
    setLatestFix(null);
    (useDispatchState as jest.Mock).mockReturnValue({
      data: { current: null, next: null },
    });
    (useShiftNow as jest.Mock).mockReturnValue(null);
    (useConnectionTrouble as jest.Mock).mockReturnValue('none');
  });

  afterEach(async () => {
    cleanup();
    resetOutboxForTests();
    clearDismissedNotices();
    clearOfferAnswerResult();
    clearRemovalNotices();
    setLocationOff(false);
    setLatestFix(null);
    await i18n.changeLanguage('en');
    jest.restoreAllMocks();
  });

  it('produces all active notices sorted in the exact 12-row priority order and assigns isAlert only to the four alert kinds (AC-13, AC-20)', async () => {
    await seedOutbox([
      {
        id: 'step-1',
        courierId: 'rider-1',
        deliveryId: 'del-1',
        step: 'picked_up',
        tappedAt: 1000,
        state: 'refused',
        restaurantName: 'Souvlaki Bar',
      },
    ]);
    await act(async () => {
      await showRemovalDecision({
        deliveryId: 'del-rem-1',
        outcome: 'APPROVED',
        decisionNote: null,
        paid: true,
        payAmount: 380,
        currencyCode: 'EUR',
      });
    });
    setLocationOff(false);
    setLatestFix({
      latitude: 39.36,
      longitude: 22.94,
      accuracyMetres: 75,
      at: Date.now(),
    });
    (useConnectionTrouble as jest.Mock).mockReturnValue('lost');
    (useDispatchState as jest.Mock).mockReturnValue({
      data: {
        current: {
          reason: 'HEAT',
          startsAt: '2026-12-23T10:00:00Z',
          endsAt: null,
          message: 'Dispatch is stopped.',
        },
        next: null,
      },
    });
    (useShiftNow as jest.Mock).mockReturnValue({
      key: 'on-2026-12-23T23:00:00Z',
      endTime: '23:00',
    });

    act(() => {
      setEndedOffer({ id: 'del-gone', title: 'This offer has ended' });
    });

    // Mount set-aside reporters for cancelled & taken-away jobs.
    renderHook(() =>
      useReportSetAsideJob({
        kind: 'job-cancelled',
        id: 'del-c1',
        title: 'Job cancelled',
        line: 'Tap here to see it.',
        open: jest.fn(),
      }),
    );
    renderHook(() =>
      useReportSetAsideJob({
        kind: 'job-taken-away',
        id: 'evt-t1',
        title: 'Given to another rider',
        line: 'Ouzeri · #985ujg',
        open: jest.fn(),
      }),
    );

    const { result } = renderHook(() =>
      useHomeNotices({
        ...baseInput,
        sosActive: true,
        routeMissingFor: 'job',
      }),
    );

    expect(result.current.map(n => n.kind)).toEqual([
      'sos',
      'step-refused',
      'job-cancelled',
      'job-taken-away',
      'connection',
      'removal-answered',
      'dispatch-stopped',
      'weak-signal',
      'route',
      'offer-ended',
      'shift',
    ]);

    // AC-20: only refused step, cancelled job, taken away job, and dispatch-stopped are alerts.
    const alertKinds = result.current.filter(n => n.isAlert).map(n => n.kind);
    expect(alertKinds).toEqual([
      'step-refused',
      'job-cancelled',
      'job-taken-away',
      'dispatch-stopped',
    ]);
  });

  describe('An offer that ended (spec 0085, AC-10)', () => {
    const endedNotice = (notices: ReturnType<typeof useHomeNotices>) =>
      notices.find(n => n.kind === 'offer-ended');
    const end = (id: string, title = 'This offer has ended') =>
      act(() => {
        setEndedOffer({ id, title });
      });

    it('is a blue notice with a clock and a cross, above the shift only', () => {
      (useShiftNow as jest.Mock).mockReturnValue({
        key: 'on-2026-12-23T23:00:00Z',
        endTime: '23:00',
      });
      const { result } = renderHook(() => useHomeNotices(baseInput));

      end('del-7');

      expect(endedNotice(result.current)).toMatchObject({
        id: 'offer-ended-del-7',
        tone: 'blue',
        icon: ClockIcon,
        title: 'This offer has ended',
      });
      expect(endedNotice(result.current)?.isAlert).toBeFalsy();
      expect(result.current.map(n => n.kind)).toEqual(['offer-ended', 'shift']);
    });

    it('its cross clears the store, and the next ended offer still shows', () => {
      const { result } = renderHook(() => useHomeNotices(baseInput));
      const stored = renderHook(() => useEndedOffer());
      end('del-7');

      act(() => {
        endedNotice(result.current)!.onDismiss!();
      });

      expect(endedNotice(result.current)).toBeUndefined();
      expect(stored.result.current).toBeNull();
      // The very same id again: `dismissNotice` would have hidden it.
      end('del-7');
      expect(endedNotice(result.current)).toBeDefined();
    });

    it('stays while the orders on the phone stay or leave, and goes when a new one comes', () => {
      const { result, rerender } = renderHook(
        ({ orderKeys }: { orderKeys: string[] }) =>
          useHomeNotices({ ...baseInput, orderKeys }),
        { initialProps: { orderKeys: ['job-1', 'offer-2'] } },
      );
      end('del-7');

      rerender({ orderKeys: ['job-1'] });
      expect(endedNotice(result.current)).toBeDefined();

      rerender({ orderKeys: ['job-1', 'offer-3'] });
      expect(endedNotice(result.current)).toBeUndefined();
    });

    it('goes when the same order is offered again (a new offeredAt)', () => {
      const { result, rerender } = renderHook(
        ({ orderKeys }: { orderKeys: string[] }) =>
          useHomeNotices({ ...baseInput, orderKeys }),
        { initialProps: { orderKeys: ['del-7@10:00'] } },
      );
      end('del-7');

      rerender({ orderKeys: [] });
      rerender({ orderKeys: ['del-7@11:00'] });

      expect(endedNotice(result.current)).toBeUndefined();
    });
  });

  describe('What the rider just finished (spec 0087, AC-11 to AC-13)', () => {
    const id = 'cmxjdm95i00cuijayol1a2b3c';
    const doneOf = (notices: ReturnType<typeof useHomeNotices>) =>
      notices.find(n => n.kind === 'job-done');

    afterEach(async () => {
      cleanup();
      clearDoneNotice();
      await i18n.changeLanguage('en');
      setAppLocale('en');
    });

    it('is a blue "Delivered" with the code, then the pay with a plus', () => {
      const { result } = renderHook(() => useHomeNotices(baseInput));
      act(() => setDoneNotice({ kind: 'delivered', deliveryId: id }));
      expect(doneOf(result.current)).toMatchObject({
        tone: 'blue',
        icon: CheckCircleIcon,
        title: 'Delivered',
        line: '#1a2b3c',
      });
      expect(doneOf(result.current)?.isAlert).toBeFalsy();
      expect(doneOf(result.current)?.onOpen).toBeUndefined();

      act(() => addDonePay(id, { cents: 338, currencyCode: 'EUR' }));
      expect(doneOf(result.current)?.line).toBe('#1a2b3c · +€3.38');
    });

    it.each([
      ['en', 'food-returned', 'Food returned'],
      ['en', 'food-note-sent', 'Your note was sent'],
      ['el', 'delivered', 'Παραδόθηκε'],
      ['el', 'food-returned', 'Το φαγητό επιστράφηκε'],
      ['el', 'food-note-sent', 'Η σημείωσή σας στάλθηκε'],
    ] as const)(
      'in %s, %s reads "%s" with the code alone',
      async (language, kind, title) => {
        await i18n.changeLanguage(language);
        const { result } = renderHook(() => useHomeNotices(baseInput));
        act(() => setDoneNotice({ kind, deliveryId: id }));
        expect(doneOf(result.current)).toMatchObject({
          title,
          line: '#1a2b3c',
        });
      },
    );

    it('writes the pay the Greek way in Greek', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');
      const { result } = renderHook(() => useHomeNotices(baseInput));
      act(() => {
        setDoneNotice({ kind: 'delivered', deliveryId: id });
        addDonePay(id, { cents: 338, currencyCode: 'EUR' });
      });
      expect(doneOf(result.current)?.line).toMatch(/^#1a2b3c · \+3,38\s€$/);
    });

    it('stands under the warnings, above "offer has ended" and the shift', () => {
      (useShiftNow as jest.Mock).mockReturnValue({
        key: 'on-2026-12-23T23:00:00Z',
        endTime: '23:00',
      });
      const { result } = renderHook(() =>
        useHomeNotices({ ...baseInput, routeMissingFor: 'job' }),
      );
      act(() => {
        setEndedOffer({ id: 'del-gone', title: 'This offer has ended' });
        setDoneNotice({ kind: 'delivered', deliveryId: id });
      });
      expect(result.current.map(n => n.kind)).toEqual([
        'route',
        'job-done',
        'offer-ended',
        'shift',
      ]);
    });

    it('a new offer does not clear it (critical), and its cross does', () => {
      const { result, rerender } = renderHook(
        ({ orderKeys }: { orderKeys: string[] }) =>
          useHomeNotices({ ...baseInput, orderKeys }),
        { initialProps: { orderKeys: [] as string[] } },
      );
      act(() => setDoneNotice({ kind: 'delivered', deliveryId: id }));
      rerender({ orderKeys: ['del-new-offer'] });
      expect(doneOf(result.current)).toBeDefined();

      act(() => {
        doneOf(result.current)!.onDismiss!();
      });
      expect(doneOf(result.current)).toBeUndefined();
      // The next one still shows: the cross cleared the store, it did not remember the id.
      act(() => setDoneNotice({ kind: 'delivered', deliveryId: id }));
      expect(doneOf(result.current)).toBeDefined();
    });
  });

  describe('Weak GPS signal (AC-15)', () => {
    it('Critical scenario (AC-15): fixes of 60, 40, 30 and 40 m -> shown ("60 m off"), still shown ("40 m off"), gone, still gone', () => {
      const { result } = renderHook(() => useHomeNotices(baseInput));

      expect(
        result.current.find(n => n.kind === 'weak-signal'),
      ).toBeUndefined();

      act(() => {
        setLatestFix({
          latitude: 39.36,
          longitude: 22.94,
          accuracyMetres: 60,
          at: Date.now(),
        });
      });
      let weak = result.current.find(n => n.kind === 'weak-signal');
      expect(weak?.title).toBe('Weak GPS signal');
      expect(weak?.line).toBe('You may be 60 m off');

      act(() => {
        setLatestFix({
          latitude: 39.36,
          longitude: 22.94,
          accuracyMetres: 40,
          at: Date.now(),
        });
      });
      weak = result.current.find(n => n.kind === 'weak-signal');
      expect(weak?.line).toBe('You may be 40 m off');

      act(() => {
        setLatestFix({
          latitude: 39.36,
          longitude: 22.94,
          accuracyMetres: 30,
          at: Date.now(),
        });
      });
      expect(
        result.current.find(n => n.kind === 'weak-signal'),
      ).toBeUndefined();

      act(() => {
        setLatestFix({
          latitude: 39.36,
          longitude: 22.94,
          accuracyMetres: 40,
          at: Date.now(),
        });
      });
      expect(
        result.current.find(n => n.kind === 'weak-signal'),
      ).toBeUndefined();
    });

    it('rounds the accuracy up to the next 10 m (72 m -> "You may be 80 m off") and hides when locationOff is true', () => {
      const { result } = renderHook(() => useHomeNotices(baseInput));

      act(() => {
        setLatestFix({
          latitude: 39.36,
          longitude: 22.94,
          accuracyMetres: 72,
          at: Date.now(),
        });
      });
      expect(result.current.find(n => n.kind === 'weak-signal')?.line).toBe(
        'You may be 80 m off',
      );

      // Never shows while useLocationOff() is true.
      act(() => {
        setLocationOff(true);
      });
      expect(
        result.current.find(n => n.kind === 'weak-signal'),
      ).toBeUndefined();
      expect(result.current.find(n => n.kind === 'location-off')).toBeDefined();
    });

    it('row 374: no warning for a rough fix, nor when a job follows it; a precise one still warns', () => {
      const fix = (accuracyMetres: number, askedRough: boolean) =>
        act(() => {
          setLatestFix({
            latitude: 39.36,
            longitude: 22.94,
            accuracyMetres,
            at: Date.now(),
            askedRough,
          });
        });
      const { result, rerender } = renderHook(
        ({ holdsJob }: { holdsJob: boolean }) =>
          useHomeNotices({ ...baseInput, holdsJob }),
        { initialProps: { holdsJob: false } },
      );
      const weak = () => result.current.find(n => n.kind === 'weak-signal');

      fix(120, true);
      expect(weak()).toBeUndefined();
      // The job arrives while the last fix is still the rough one.
      rerender({ holdsJob: true });
      expect(weak()).toBeUndefined();

      // The same 120 m, asked for precise, is weak.
      fix(120, false);
      expect(weak()?.line).toBe('You may be 120 m off');
    });

    it('hides weak signal when Offline with no job, and shows it when Offline while holding a job', () => {
      setLatestFix({
        latitude: 39.36,
        longitude: 22.94,
        accuracyMetres: 80,
        at: Date.now(),
      });

      const { result, rerender } = renderHook(
        ({ holdsJob }: { holdsJob: boolean }) =>
          useHomeNotices({
            ...baseInput,
            userStatus: UserStatus.Offline,
            holdsJob,
          }),
        { initialProps: { holdsJob: false } },
      );

      expect(
        result.current.find(n => n.kind === 'weak-signal'),
      ).toBeUndefined();

      rerender({ holdsJob: true });
      expect(result.current.find(n => n.kind === 'weak-signal')?.line).toBe(
        'You may be 80 m off',
      );
    });
  });

  describe('Connection notice (AC-16)', () => {
    it('shows "Trying again" with 0 waiting steps, singular/plural waiting count when steps wait, and "Open the app again" when refused', async () => {
      (useConnectionTrouble as jest.Mock).mockReturnValue('lost');
      const { result, rerender } = renderHook(() => useHomeNotices(baseInput));

      let conn = result.current.find(n => n.kind === 'connection');
      expect(conn?.title).toBe('No connection');
      expect(conn?.line).toBe('Trying again');

      // 1 waiting step of this rider (other rider's waiting step ignored).
      await act(async () => {
        await seedOutbox([
          {
            id: 'w1',
            courierId: 'rider-1',
            deliveryId: 'del-1',
            step: 'picked_up',
            tappedAt: 1000,
            state: 'waiting',
            restaurantName: 'Grill',
          },
          {
            id: 'w-other',
            courierId: 'rider-2',
            deliveryId: 'del-2',
            step: 'picked_up',
            tappedAt: 1000,
            state: 'waiting',
            restaurantName: 'Other',
          },
        ]);
      });
      rerender({});
      expect(result.current.find(n => n.kind === 'connection')?.line).toBe(
        '1 step will send by itself',
      );

      // 2 waiting steps.
      await act(async () => {
        await seedOutbox([
          {
            id: 'w1',
            courierId: 'rider-1',
            deliveryId: 'del-1',
            step: 'arrived_at_pickup',
            tappedAt: 1000,
            state: 'waiting',
            restaurantName: 'Grill',
          },
          {
            id: 'w2',
            courierId: 'rider-1',
            deliveryId: 'del-1',
            step: 'picked_up',
            tappedAt: 2000,
            state: 'waiting',
            restaurantName: 'Grill',
          },
        ]);
      });
      rerender({});
      expect(result.current.find(n => n.kind === 'connection')?.line).toBe(
        '2 steps will send by themselves',
      );

      // Refused login overrides with "Open the app again".
      (useConnectionTrouble as jest.Mock).mockReturnValue('refused');
      rerender({});
      conn = result.current.find(n => n.kind === 'connection');
      expect(conn?.title).toBe('No connection');
      expect(conn?.line).toBe('Open the app again');
    });
  });

  describe('Refused steps (spec 0009 AC-6, spec 0084 AC-14, rules from deleted RefusedSteps.test.tsx)', () => {
    it('shows one notice per delivery using its first refused step, ignores other riders and waiting steps, and translates picked_up / delivered / arrived_at_pickup', async () => {
      await seedOutbox([
        {
          id: 's1',
          courierId: 'rider-1',
          deliveryId: 'del-101',
          step: 'picked_up',
          tappedAt: 1000,
          state: 'refused',
          restaurantName: 'Tasty Gyros',
        },
        {
          id: 's2',
          courierId: 'rider-1',
          deliveryId: 'del-101',
          step: 'delivered',
          tappedAt: 2000,
          state: 'refused',
          restaurantName: 'Tasty Gyros',
        },
        {
          id: 's3',
          courierId: 'rider-1',
          deliveryId: 'del-102',
          step: 'delivered',
          tappedAt: 3000,
          state: 'refused',
          restaurantName: 'Pizza Roma',
        },
        {
          id: 'other-rider',
          courierId: 'rider-2',
          deliveryId: 'del-202',
          step: 'dispatched',
          tappedAt: 1000,
          state: 'refused',
          restaurantName: 'Other Place',
        },
        {
          id: 'waiting-only',
          courierId: 'rider-1',
          deliveryId: 'del-103',
          step: 'arrived_at_pickup',
          tappedAt: 1000,
          state: 'waiting',
          restaurantName: 'Waiting Grill',
        },
      ]);

      const { result } = renderHook(() => useHomeNotices(baseInput));
      const refused = result.current.filter(n => n.kind === 'step-refused');

      expect(refused).toHaveLength(2);
      expect(refused[0]).toMatchObject({
        id: 'step-refused-del-101',
        title: '“Picked up” was not accepted',
        line: 'Tasty Gyros. Call the co-op',
        tapToRead: true,
        isAlert: true,
      });
      expect(refused[1]).toMatchObject({
        id: 'step-refused-del-102',
        title: '“Delivered” was not accepted',
        line: 'Pizza Roma. Call the co-op',
      });
    });

    it('returns no refused notice when courierId is undefined, and onDismiss calls dismissRefused safely even if it rejects', async () => {
      await seedOutbox([
        {
          id: 's1',
          courierId: 'rider-1',
          deliveryId: 'del-101',
          step: 'arrived_at_pickup',
          tappedAt: 1000,
          state: 'refused',
          restaurantName: 'Tasty Gyros',
        },
      ]);

      const undefHook = renderHook(() =>
        useHomeNotices({ ...baseInput, courierId: undefined }),
      );
      expect(
        undefHook.result.current.filter(n => n.kind === 'step-refused'),
      ).toHaveLength(0);
      undefHook.unmount();

      const dismissSpy = jest
        .spyOn(jobStepOutbox, 'dismissRefused')
        .mockRejectedValueOnce(new Error('Storage failure'));
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

      const { result } = renderHook(() => useHomeNotices(baseInput));
      const notice = result.current.find(n => n.kind === 'step-refused');
      expect(notice?.onDismiss).toBeDefined();

      await act(async () => {
        notice!.onDismiss!();
        await Promise.resolve();
      });

      expect(dismissSpy).toHaveBeenCalledWith('rider-1', 'del-101');
      expect(logSpy).toHaveBeenCalledWith(
        'Could not close the refused step',
        expect.any(Error),
      );
    });
  });

  describe('Removal notices (spec 0035 AC-11, spec 0084 AC-14, rules from deleted RemovalNotices.test.tsx)', () => {
    it('renders approved (green) with amount and declined (red) with literal "<" (never &lt;), tapToRead true, and dismisses via onDismiss', async () => {
      await act(async () => {
        await showRemovalDecision({
          deliveryId: 'del-a1',
          outcome: 'APPROVED',
          decisionNote: null,
          paid: true,
          payAmount: 380,
          currencyCode: 'EUR',
        });
        await showRemovalDecision({
          deliveryId: 'del-d2',
          outcome: 'DECLINED',
          decisionNote: 'Food needs < 5 minutes',
          paid: false,
          payAmount: null,
          currencyCode: 'EUR',
        });
      });

      const { result } = renderHook(() => useHomeNotices(baseInput));
      const notices = result.current.filter(n => n.kind === 'removal-answered');
      expect(notices).toHaveLength(2);

      const approved = notices.find(n => n.id === 'removal-del-a1');
      expect(approved?.tone).toBe('green');
      expect(approved?.line).toMatch(/€3\.80/);
      expect(approved?.tapToRead).toBe(true);

      const declined = notices.find(n => n.id === 'removal-del-d2');
      expect(declined?.tone).toBe('red');
      expect(declined?.line).toBe('Food needs < 5 minutes');
      expect(declined?.line).not.toContain('&lt;');
      expect(declined?.tapToRead).toBe(true);

      // Dismissing removes only that notice.
      act(() => {
        approved!.onDismiss!();
      });
      expect(
        result.current.filter(n => n.kind === 'removal-answered'),
      ).toHaveLength(1);
    });
  });

  describe('Dismissals: shift and dispatch-stops-soon (Critical scenario AC-17)', () => {
    it('Critical scenario (AC-17): dismissed shift notice returns on next shift change; dismissed "stops soon" returns as "Dispatch stopped" (not dismissible)', () => {
      (useShiftNow as jest.Mock).mockReturnValue({
        key: 'free-1000',
        endTime: null,
      });
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: {
            reason: 'STORM',
            startsAt: '2026-12-23T18:00:00Z',
            endsAt: null,
            message: 'Dispatch stops today 18:00 (storm).',
          },
        },
      });

      const { result, rerender } = renderHook(() => useHomeNotices(baseInput));

      const shiftNotice = result.current.find(n => n.kind === 'shift');
      const soonNotice = result.current.find(
        n => n.kind === 'dispatch-stops-soon',
      );
      expect(shiftNotice?.title).toBe('Free, no shift');
      expect(shiftNotice?.onDismiss).toBeDefined();
      expect(soonNotice?.title).toBe('Dispatch stops soon');
      expect(soonNotice?.onDismiss).toBeDefined();

      // Rider dismisses both via their cross.
      act(() => {
        shiftNotice!.onDismiss!();
        soonNotice!.onDismiss!();
      });
      expect(result.current.find(n => n.kind === 'shift')).toBeUndefined();
      expect(
        result.current.find(n => n.kind === 'dispatch-stops-soon'),
      ).toBeUndefined();

      // Next shift starts (new key) -> shift notice comes back!
      (useShiftNow as jest.Mock).mockReturnValue({
        key: 'on-2026-12-23T23:00:00Z',
        endTime: '23:00',
      });
      // Stop begins (moves from next -> current) -> "Dispatch stopped" appears and CANNOT be dismissed!
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: {
            reason: 'STORM',
            startsAt: '2026-12-23T18:00:00Z',
            endsAt: null,
            message: 'Dispatch is stopped (storm).',
          },
          next: null,
        },
      });
      rerender({});

      const returnedShift = result.current.find(n => n.kind === 'shift');
      expect(returnedShift?.title).toBe('On shift until 23:00');

      const stoppedNotice = result.current.find(
        n => n.kind === 'dispatch-stopped',
      );
      expect(stoppedNotice?.title).toBe('Dispatch stopped');
      expect(stoppedNotice?.onDismiss).toBeUndefined();
      expect(stoppedNotice?.isAlert).toBe(true);
    });

    it('dismissed shift notice returns after clearDismissedNotices (logout / restart)', () => {
      (useShiftNow as jest.Mock).mockReturnValue({
        key: 'free-none',
        endTime: null,
      });
      const { result } = renderHook(() => useHomeNotices(baseInput));

      act(() => {
        dismissNotice(result.current.find(n => n.kind === 'shift')!.id);
      });
      expect(result.current.find(n => n.kind === 'shift')).toBeUndefined();

      act(() => {
        clearDismissedNotices();
      });
      expect(result.current.find(n => n.kind === 'shift')).toBeDefined();
    });
  });

  describe('SOS, Location off, Route, and Dispatch stop wording (AC-18, AC-19, rules from deleted tests)', () => {
    it('SOS notice opens SOS screen on onOpen; Location off opens location settings and hides when Offline', () => {
      const openSosSpy = jest
        .spyOn(useSosModule, 'openSosScreen')
        .mockImplementation(() => {});
      const openLocSpy = jest
        .spyOn(locationSettings, 'openLocationSettings')
        .mockImplementation(() => {});

      setLocationOff(true);
      const { result, rerender } = renderHook(
        ({ status }: { status: UserStatus }) =>
          useHomeNotices({ ...baseInput, userStatus: status, sosActive: true }),
        { initialProps: { status: UserStatus.Online } },
      );

      const sos = result.current.find(n => n.kind === 'sos');
      expect(sos?.title).toBe('SOS active');
      // Spec 0093 (AC-4): it no longer says the position is shared, whatever is true.
      expect(sos?.line).toBe('Tap to open');
      sos!.onOpen!();
      expect(openSosSpy).toHaveBeenCalledTimes(1);

      const loc = result.current.find(n => n.kind === 'location-off');
      expect(loc?.title).toBe('Location is off');
      expect(loc?.line).toBe('Tap to turn it on');
      loc!.onOpen!();
      expect(openLocSpy).toHaveBeenCalledTimes(1);

      // Location off hides while Offline.
      rerender({ status: UserStatus.Offline });
      expect(
        result.current.find(n => n.kind === 'location-off'),
      ).toBeUndefined();
    });

    it('Route notice has "Navigation still works" for a job, no second line for an offer, and disappears when null (AC-19)', () => {
      const { result, rerender } = renderHook(
        ({ routeMissingFor }: { routeMissingFor: 'offer' | 'job' | null }) =>
          useHomeNotices({ ...baseInput, routeMissingFor }),
        { initialProps: { routeMissingFor: 'job' as 'offer' | 'job' | null } },
      );

      expect(result.current.find(n => n.kind === 'route')).toMatchObject({
        title: 'Route not available',
        line: 'Navigation still works',
      });

      rerender({ routeMissingFor: 'offer' });
      const offerRoute = result.current.find(n => n.kind === 'route');
      expect(offerRoute?.title).toBe('Route not available');
      expect(offerRoute?.line).toBeUndefined();

      rerender({ routeMissingFor: null });
      expect(result.current.find(n => n.kind === 'route')).toBeUndefined();
    });

    it('dispatch stop shows current before next, words Greek via dispatchStopSentence with unknown-code fallback, and includes written reasonText (rows 207, 263)', async () => {
      const nowSpy = jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
      const codedCurrent = {
        reason: 'OTHER' as const,
        reasonText: 'Road closed at the port',
        startsAt: '2026-07-15T09:00:00Z',
        endsAt: '2026-07-15T14:00:00Z',
        message:
          'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
        messageCode: 'DISPATCH_STOPPED_RIDER',
        messageParams: {
          reason: 'OTHER',
          until: '2026-07-15T14:00:00Z',
          reasonText: 'Road closed at the port',
        },
      };
      const nextStop = {
        reason: 'STORM' as const,
        startsAt: '2026-07-15T18:00:00Z',
        endsAt: null,
        message: 'Dispatch stops today 18:00 (storm).',
      };

      try {
        // Both current and next -> current wins.
        (useDispatchState as jest.Mock).mockReturnValue({
          data: { current: codedCurrent, next: nextStop },
        });
        const { result, rerender } = renderHook(() =>
          useHomeNotices(baseInput),
        );
        expect(
          result.current.find(n => n.kind === 'dispatch-stopped')?.line,
        ).toBe(
          'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
        );
        expect(
          result.current.find(n => n.kind === 'dispatch-stops-soon'),
        ).toBeUndefined();

        // Greek sentence + written words as written.
        await act(async () => {
          await i18n.changeLanguage('el');
        });
        rerender({});
        expect(
          result.current.find(n => n.kind === 'dispatch-stopped')?.line,
        ).toBe(dispatchStopSentence(codedCurrent));
        expect(
          result.current.find(n => n.kind === 'dispatch-stopped')?.line,
        ).toBe(
          'Οι διανομές έχουν σταματήσει έως τις 17:00 (άλλοι λόγοι): Road closed at the port',
        );

        // Unknown messageCode falls back to English message even in Greek.
        (useDispatchState as jest.Mock).mockReturnValue({
          data: {
            current: {
              ...codedCurrent,
              messageCode: 'UNKNOWN_FUTURE_CODE',
              messageParams: {},
            },
            next: null,
          },
        });
        rerender({});
        expect(
          result.current.find(n => n.kind === 'dispatch-stopped')?.line,
        ).toBe(codedCurrent.message);
      } finally {
        nowSpy.mockRestore();
      }
    });
  });

  // Row 270 preserved from deleted DispatchStopBanner.test.tsx: live & push stop notices refresh
  // useHomeNotices + useIsDispatchStopped immediately without waiting for the 60 s poll.
  describe('Dispatch stop live and push refresh with reader (row 270)', () => {
    const actualHooks = jest.requireActual('@app/hooks/useDispatchState') as {
      useDispatchState: typeof useDispatchState;
    };
    const activeStop = {
      reason: 'HEAT' as const,
      startsAt: '2026-07-15T10:00:00Z',
      endsAt: '2026-07-15T14:00:00Z',
      message: 'Dispatch is stopped until 17:00 (heat).',
      messageCode: 'DISPATCH_STOPPED_RIDER',
      messageParams: { reason: 'HEAT', until: '2026-07-15T14:00:00Z' },
    };
    const noStop: DispatchState = { current: null, next: null };
    const stoppedState: DispatchState = { current: activeStop, next: null };

    const Probe = () => {
      const isStopped = useIsDispatchStopped();
      const notices = useHomeNotices(baseInput);
      return (
        <>
          <Text testID="reader-stopped">{String(isStopped)}</Text>
          <MapNotices
            notices={notices}
            offerId={null}
            inFront={true}
            roomHeight={800}
            panelHeight={0}
            barBottom={0}
            open={false}
            onOpenChange={jest.fn()}
          />
        </>
      );
    };

    let queryClient: QueryClient;
    let errorSpy: jest.SpyInstance;

    const flushMicrotasks = async () => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
    };

    const answer = (state: DispatchState) =>
      (client.get as jest.Mock).mockResolvedValueOnce({
        data: { error: null, result: state },
      });

    beforeEach(() => {
      (client.get as jest.Mock).mockReset();
      resetDispatchStopNoticesForTests();
      (notifee.getDisplayedNotifications as jest.Mock)
        .mockReset()
        .mockResolvedValue([]);
      (notifee.displayNotification as jest.Mock)
        .mockReset()
        .mockResolvedValue(undefined);
      jest.useFakeTimers({ now: Date.parse('2026-07-15T10:00:00Z') });
      AppState.currentState = 'active';
      (useDispatchState as jest.Mock).mockImplementation(
        actualHooks.useDispatchState,
      );
      errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity } },
      });
    });

    afterEach(() => {
      cleanup();
      queryClient.clear();
      resetDispatchStopNoticesForTests();
      errorSpy.mockRestore();
      jest.useRealTimers();
    });

    it('live and push stop notices refresh the dispatch-stopped notice and reader immediately with no queryFn error', async () => {
      answer(noStop);
      render(
        <QueryClientProvider client={queryClient}>
          <Probe />
        </QueryClientProvider>,
      );
      await flushMicrotasks();

      expect(screen.queryByTestId('notice-dispatch-stopped')).toBeNull();
      expect(screen.getByTestId('reader-stopped').props.children).toBe('false');

      // Live STOPPED refreshes immediately (0 ms elapsed).
      answer(stoppedState);
      await act(async () => {
        await receiveDispatchStopNotice(
          {
            kind: 'STOPPED',
            stopId: 'stop-1',
            message: activeStop.message,
            messageCode: activeStop.messageCode,
            messageParams: activeStop.messageParams,
            sentAt: '2026-07-15T10:00:00Z',
          },
          queryClient,
        );
      });
      await flushMicrotasks();

      expect(screen.getByTestId('notice-dispatch-stopped')).toBeTruthy();
      expect(screen.getByTestId('reader-stopped').props.children).toBe('true');
      expect(errorSpy).not.toHaveBeenCalled();

      // Push RESTARTED clears immediately (0 ms elapsed).
      answer(noStop);
      await act(async () => {
        await receiveDispatchStopNotice(
          {
            type: 'DISPATCH_STOP_CHANGED',
            kind: 'RESTARTED',
            stopId: 'stop-1',
            message: '',
            messageCode: '',
            messageParams: '',
            sentAt: '2026-07-15T14:00:00Z',
          },
          queryClient,
        );
      });
      await flushMicrotasks();

      expect(screen.queryByTestId('notice-dispatch-stopped')).toBeNull();
      expect(screen.getByTestId('reader-stopped').props.children).toBe('false');
      expect(errorSpy).not.toHaveBeenCalled();
    });
  });

  describe('Harsh weather supplement notice (spec 0112, AC-3, AC-8, AC-17, AC-21)', () => {
    const weatherOf = (notices: ReturnType<typeof useHomeNotices>) =>
      notices.find(n => n.kind === 'harsh-weather');

    // Sat 26 Dec 2026 14:00Z = 16:00 Athens (UTC+2).
    const NOW = '2026-12-26T14:00:00.000Z';
    const STARTS_AT = '2026-12-26T13:00:00.000Z'; // 15:00 Athens
    const ENDS_TODAY = '2026-12-26T15:00:00.000Z'; // 17:00 Athens (same day)

    const withEnd = (endsAt: string, startsAt = STARTS_AT) => ({
      weather: 'RAIN',
      percent: 20,
      startsAt,
      endsAt,
      message: 'Harsh weather: +20% on new orders, until 17:00',
      messageCode: 'WEATHER_SUPPLEMENT_RIDER',
      messageParams: { weather: 'RAIN', percent: 20, endsAt },
    });

    const openPeriod = (startsAt = STARTS_AT) => ({
      weather: 'RAIN',
      percent: 20,
      startsAt,
      endsAt: null,
      message: 'Harsh weather: +20% on new orders',
      messageCode: 'WEATHER_SUPPLEMENT_RIDER_OPEN',
      messageParams: { weather: 'RAIN', percent: 20 },
    });

    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(Date.parse(NOW));
      setAppLocale('en');
    });

    afterEach(async () => {
      cleanup();
      jest.useRealTimers();
      await i18n.changeLanguage('en');
      setAppLocale('en');
    });

    it('renders word for word in English and Greek, with and without end time, as a blue dismissible notice with no sound or notification', async () => {
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(ENDS_TODAY),
        },
      });

      const { result, rerender } = renderHook(() => useHomeNotices(baseInput));
      const enTimed = weatherOf(result.current);

      expect(enTimed).toMatchObject({
        id: `harsh-weather-${STARTS_AT}`,
        kind: 'harsh-weather',
        tone: 'blue',
        title: 'Harsh weather: +20% on new orders, until 17:00',
      });
      expect(enTimed?.isAlert).toBeFalsy();
      expect(typeof enTimed?.onDismiss).toBe('function');
      // AC-17: never raises a notification or sound.
      expect(notifee.displayNotification).not.toHaveBeenCalled();

      // Without an end time in English.
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: null, next: null, weatherSupplement: openPeriod() },
      });
      rerender({});
      expect(weatherOf(result.current)?.title).toBe(
        'Harsh weather: +20% on new orders',
      );

      // Greek with an end time.
      await act(async () => {
        await i18n.changeLanguage('el');
        setAppLocale('el');
      });
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(ENDS_TODAY),
        },
      });
      rerender({});
      expect(weatherOf(result.current)?.title).toBe(
        'Κακοκαιρία: +20% στις νέες παραγγελίες, έως 17:00',
      );

      // Greek without an end time.
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: null, next: null, weatherSupplement: openPeriod() },
      });
      rerender({});
      expect(weatherOf(result.current)?.title).toBe(
        'Κακοκαιρία: +20% στις νέες παραγγελίες',
      );
      expect(notifee.displayNotification).not.toHaveBeenCalled();
    });

    it('shows the date when endsAt is on another Athens day (tomorrow across UTC boundary and a later date) in both languages', async () => {
      // Now is 20:00Z (22:00 Athens on 26 Dec); endsAt is 22:30Z (00:30 Athens on 27 Dec — next Athens day even though same UTC day).
      jest.setSystemTime(Date.parse('2026-12-26T20:00:00.000Z'));
      const tomorrowAthens = '2026-12-26T22:30:00.000Z';
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(tomorrowAthens),
        },
      });

      const { result, rerender } = renderHook(() => useHomeNotices(baseInput));
      expect(weatherOf(result.current)?.title).toBe(
        'Harsh weather: +20% on new orders, until 00:30 tomorrow',
      );

      // Two Athens days ahead (28 Dec 02:00 Athens = 28 Dec 00:00Z).
      const laterDay = '2026-12-28T00:00:00.000Z';
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(laterDay),
        },
      });
      rerender({});
      expect(weatherOf(result.current)?.title).toBe(
        'Harsh weather: +20% on new orders, until 02:00 on 28 December',
      );

      // Greek for tomorrow and a later date.
      await act(async () => {
        await i18n.changeLanguage('el');
        setAppLocale('el');
      });
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(tomorrowAthens),
        },
      });
      rerender({});
      expect(weatherOf(result.current)?.title).toBe(
        'Κακοκαιρία: +20% στις νέες παραγγελίες, έως 00:30 αύριο',
      );

      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(laterDay),
        },
      });
      rerender({});
      expect(weatherOf(result.current)?.title).toBe(
        'Κακοκαιρία: +20% στις νέες παραγγελίες, έως 02:00 στις 28 Δεκεμβρίου',
      );
    });

    it('closing hides this period only; a new period with another startsAt shows again', () => {
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(ENDS_TODAY, '2026-12-26T13:00:00.000Z'),
        },
      });
      const { result, rerender } = renderHook(() => useHomeNotices(baseInput));

      expect(weatherOf(result.current)).toBeDefined();

      act(() => {
        weatherOf(result.current)!.onDismiss!();
      });
      expect(weatherOf(result.current)).toBeUndefined();

      // Same period again (same startsAt): stays hidden.
      rerender({});
      expect(weatherOf(result.current)).toBeUndefined();

      // New period (different startsAt): shows again.
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(
            '2026-12-26T18:00:00.000Z',
            '2026-12-26T14:30:00.000Z',
          ),
        },
      });
      rerender({});
      expect(weatherOf(result.current)).toMatchObject({
        id: 'harsh-weather-2026-12-26T14:30:00.000Z',
        tone: 'blue',
      });
    });

    it('shows none when weatherSupplement is null or missing from an older server', () => {
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: null, next: null, weatherSupplement: null },
      });
      const { result, rerender } = renderHook(() => useHomeNotices(baseInput));
      expect(weatherOf(result.current)).toBeUndefined();

      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: null, next: null },
      });
      rerender({});
      expect(weatherOf(result.current)).toBeUndefined();
    });

    it('disappears at endsAt by itself with no new answer (there 1 s before, gone at the end) and never shows if already passed', () => {
      // 10 seconds before 17:00 Athens (15:00:00Z).
      jest.setSystemTime(Date.parse('2026-12-26T14:59:50.000Z'));
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: null,
          next: null,
          weatherSupplement: withEnd(ENDS_TODAY),
        },
      });

      const { result } = renderHook(() => useHomeNotices(baseInput));
      expect(weatherOf(result.current)).toBeDefined();

      // 1 second before end: still shown.
      act(() => {
        jest.advanceTimersByTime(9000);
      });
      expect(weatherOf(result.current)).toBeDefined();

      // At end time exactly: gone without any new server answer.
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(weatherOf(result.current)).toBeUndefined();

      // Already passed on mount: never shown.
      jest.setSystemTime(Date.parse('2026-12-26T15:00:05.000Z'));
      const past = renderHook(() => useHomeNotices(baseInput));
      expect(weatherOf(past.result.current)).toBeUndefined();
    });

    it('places harsh-weather after every actionable notice and before shift, and shows alongside a dispatch stop (AC-8)', () => {
      setLatestFix({
        latitude: 39.36,
        longitude: 22.94,
        accuracyMetres: 75,
        at: Date.now(),
      });
      (useConnectionTrouble as jest.Mock).mockReturnValue('lost');
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: {
            reason: 'STORM',
            startsAt: '2026-12-26T13:30:00.000Z',
            endsAt: null,
            message: 'Dispatch is stopped.',
          },
          next: null,
          weatherSupplement: withEnd(ENDS_TODAY),
        },
      });
      (useShiftNow as jest.Mock).mockReturnValue({
        key: 'on-2026-12-26T21:00:00Z',
        endTime: '23:00',
      });
      act(() => {
        setEndedOffer({ id: 'del-ended', title: 'This offer has ended' });
      });

      const { result } = renderHook(() =>
        useHomeNotices({ ...baseInput, routeMissingFor: 'job' }),
      );

      expect(result.current.map(n => n.kind)).toEqual([
        'connection',
        'dispatch-stopped',
        'weak-signal',
        'route',
        'offer-ended',
        'harsh-weather',
        'shift',
      ]);
      // Both dispatch stop and harsh weather are shown together.
      expect(
        result.current.find(n => n.kind === 'dispatch-stopped'),
      ).toBeDefined();
      expect(weatherOf(result.current)).toBeDefined();
    });
  });
});
