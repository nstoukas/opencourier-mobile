import React from 'react';
import { Linking, ScrollView, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  cleanup,
  within,
  renderHook,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { orderCodeOf } from '@app/utilities/jobCard';
import { useTakenAwayJobs } from '@app/hooks/useTakenAwayJobs';
import { useJobContact } from '@app/hooks/useJobContact';
import { TakenAwayJob } from '@app/services/takenAwayJobs/takenAwayJobs';
import { useFullScreenCardShowing } from '@app/services/fullScreenCards';
import { useSetAsideJobs } from '@app/services/setAsideJobs';
import { TakenAwayJobCard } from './TakenAwayJobCard';

jest.mock('@app/hooks/useTakenAwayJobs');
jest.mock('@app/hooks/useJobContact');

const makeJob = (overrides: Partial<TakenAwayJob> = {}): TakenAwayJob => ({
  id: 'evt-taken-1',
  deliveryId: 'cmxjdm95i00cuijayol985ujg',
  orderReference: 'RESTAURANT-LONG-REF-999',
  restaurantName: 'Ouzeri Volos',
  kind: 'REASSIGNED',
  takenAt: '2026-12-12T10:00:00.000Z',
  pickedUp: false,
  payAmount: 450,
  currencyCode: 'EUR',
  ...overrides,
});

describe('TakenAwayJobCard (spec 0070, AC-1 to AC-5, AC-8, run7.19)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await i18n.changeLanguage('en');
    setAppLocale('en');
    (useTakenAwayJobs as jest.Mock).mockReturnValue({ data: [] });
    (useJobContact as jest.Mock).mockReturnValue({
      data: { dispatchPhoneNumber: '+302421012345' },
    });
  });

  afterEach(async () => {
    // Unmount before changing language so mounted useTranslation hooks do not update outside act().
    cleanup();
    await i18n.changeLanguage('en');
    setAppLocale('en');
    jest.restoreAllMocks();
  });

  it('renders nothing when jobs is undefined or empty', async () => {
    (useTakenAwayJobs as jest.Mock).mockReturnValue({ data: undefined });
    const first = render(<TakenAwayJobCard />);
    await waitFor(() => expect(first.toJSON()).toBeNull());
    first.unmount();

    (useTakenAwayJobs as jest.Mock).mockReturnValue({ data: [] });
    const second = render(<TakenAwayJobCard />);
    await waitFor(() => expect(second.toJSON()).toBeNull());
  });

  it('renders nothing while acknowledged ids are still loading from storage, and falls back to showing on storage error', async () => {
    let resolveRead!: (value: string | null) => void;
    const getItemSpy = jest
      .spyOn(AsyncStorage, 'getItem')
      .mockImplementationOnce(
        () =>
          new Promise<string | null>(resolve => {
            resolveRead = resolve;
          }),
      );
    (useTakenAwayJobs as jest.Mock).mockReturnValue({
      data: [makeJob({ id: 'evt-already-closed' })],
    });

    const { toJSON, unmount } = render(<TakenAwayJobCard />);
    // Before storage answers, the card must stay hidden so a closed entry never flashes.
    expect(toJSON()).toBeNull();

    await act(async () => {
      resolveRead(JSON.stringify({ 'evt-already-closed': Date.now() }));
    });
    expect(toJSON()).toBeNull();
    unmount();

    // Unreadable storage: safe direction is to show the card.
    getItemSpy.mockRejectedValueOnce(new Error('Disk unreadable'));
    render(<TakenAwayJobCard />);
    await waitFor(() => {
      expect(screen.getByTestId('taken-away-card')).toBeTruthy();
    });
  });

  describe('Order naming, title, and pay (AC-1, AC-2, run7.19)', () => {
    it('names the order by the six-character orderCodeOf(deliveryId), never orderReference, on card and banner', async () => {
      const job = makeJob({
        deliveryId: 'cmxjdm95i00cuijayol985ujg',
        orderReference: 'RESTAURANT-LONG-REF-999',
        restaurantName: 'Ouzeri Volos',
      });
      const expectedCode = orderCodeOf(job.deliveryId);
      expect(expectedCode).toBe('985ujg');
      (useTakenAwayJobs as jest.Mock).mockReturnValue({ data: [job] });

      const setAsideReader = renderHook(() => useSetAsideJobs());
      render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });

      expect(screen.getByText(`Ouzeri Volos · #${expectedCode}`)).toBeTruthy();
      expect(screen.queryByText(/RESTAURANT-LONG-REF-999/)).toBeNull();
      expect(screen.queryByText(/cmxjdm95i00cuijayol985ujg/)).toBeNull();

      // Tap Later -> the set-aside notice also uses the six-character code, never orderReference.
      fireEvent.press(screen.getByText('Later'));
      const entry = setAsideReader.result.current.find(
        j => j.kind === 'job-taken-away',
      );
      expect(entry).toBeDefined();
      expect(entry?.line).toBe(`Ouzeri Volos · #${expectedCode}`);
      expect(entry?.line).not.toMatch(/RESTAURANT-LONG-REF-999/);
    });

    it('shows the REASSIGNED title and the exact pay figure returned by the API', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'REASSIGNED', payAmount: 450 })],
      });

      render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });
      expect(screen.getByText('Given to another rider')).toBeTruthy();
      expect(screen.getByText('Pay: €4.50')).toBeTruthy();
    });

    it('shows the DISPATCH_STOP title and €0.00 plainly when policy pays 0', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'DISPATCH_STOP', payAmount: 0 })],
      });

      render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });
      expect(screen.getByText('Dispatch stopped')).toBeTruthy();
      expect(screen.getByText('Pay: €0.00')).toBeTruthy();
    });

    it('shows "Pay: ask dispatch" instead of a euro figure when payAmount is null', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'DISPATCH_STOP', payAmount: null })],
      });

      render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });
      expect(screen.getByText('Pay: ask dispatch')).toBeTruthy();
      expect(screen.queryByText(/€/)).toBeNull();
      expect(screen.queryByText(/being recorded/i)).toBeNull();
    });

    it('shows the Greek wording when the app language is Greek', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'REASSIGNED', pickedUp: true, payAmount: 450 })],
      });

      render(<TakenAwayJobCard onOpenChat={jest.fn()} />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });
      expect(screen.getByText('Δόθηκε σε άλλον διανομέα')).toBeTruthy();
      expect(screen.getByText(/^Αμοιβή: 4,50\s€$/)).toBeTruthy();
      expect(
        screen.getByText('Κρατήστε το φαγητό. Καλέστε τον συντονισμό.'),
      ).toBeTruthy();
    });
  });

  describe('Picked up vs not picked up (AC-3)', () => {
    it('shows the keep-food line, Call dispatch, and Chat when pickedUp is true; no food outcome buttons', async () => {
      const openUrlSpy = jest
        .spyOn(Linking, 'openURL')
        .mockResolvedValue(true as any);
      const onOpenChat = jest.fn();
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'REASSIGNED', pickedUp: true })],
      });

      const setAsideReader = renderHook(() => useSetAsideJobs());
      render(<TakenAwayJobCard onOpenChat={onOpenChat} />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });

      expect(screen.getByText('Keep the food. Call dispatch.')).toBeTruthy();

      // Call dispatch dials the co-op's dispatch phone.
      fireEvent.press(screen.getByText('Call dispatch'));
      expect(openUrlSpy).toHaveBeenCalledWith('tel:+302421012345');

      // No food outcome questions are asked (AC-3).
      expect(screen.queryByText('Food returned')).toBeNull();
      expect(screen.queryByText("Couldn't return it")).toBeNull();

      // Chat opens untagged (no arguments) and sets the card aside in setAsideJobs (AC-3, AC-5, spec 0084).
      fireEvent.press(screen.getByText('Chat'));
      expect(onOpenChat).toHaveBeenCalledTimes(1);
      expect(onOpenChat).toHaveBeenCalledWith();
      expect(screen.queryByTestId('taken-away-card')).toBeNull();
      expect(
        setAsideReader.result.current.find(j => j.kind === 'job-taken-away'),
      ).toBeDefined();
    });

    it('hides Call dispatch when dispatchPhoneNumber is unset, while keeping the food line and Chat', async () => {
      (useJobContact as jest.Mock).mockReturnValue({
        data: { dispatchPhoneNumber: null },
      });
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'REASSIGNED', pickedUp: true })],
      });

      render(<TakenAwayJobCard onOpenChat={jest.fn()} />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });
      expect(screen.getByText('Keep the food. Call dispatch.')).toBeTruthy();
      expect(screen.queryByText('Call dispatch')).toBeNull();
      expect(screen.getByText('Chat')).toBeTruthy();
    });

    it('does not show the keep-food line, Call dispatch, or Chat when pickedUp is false', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'REASSIGNED', pickedUp: false })],
      });

      render(<TakenAwayJobCard onOpenChat={jest.fn()} />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });
      expect(screen.queryByText('Keep the food. Call dispatch.')).toBeNull();
      expect(screen.queryByText('Call dispatch')).toBeNull();
      expect(screen.queryByText('Chat')).toBeNull();
    });
  });

  describe('OK persistence, Later, and Android Back (AC-5)', () => {
    it('closes for good on OK, remembers the entry id in storage across remount, and advances to the next entry', async () => {
      // Same deliveryId taken twice -> two distinct event ids (AC-5).
      const secondTake = makeJob({
        id: 'evt-take-2',
        deliveryId: 'cmxjdm95i00cuijayol985ujg',
        restaurantName: 'Second Take Grill',
      });
      const firstTake = makeJob({
        id: 'evt-take-1',
        deliveryId: 'cmxjdm95i00cuijayol985ujg',
        restaurantName: 'First Take Grill',
      });
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [secondTake, firstTake],
      });

      const firstMount = render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByText('Second Take Grill · #985ujg')).toBeTruthy();
      });

      // Close the newest entry with OK -> advances to the older entry.
      await act(async () => {
        fireEvent.press(screen.getByText('OK'));
      });
      expect(screen.getByText('First Take Grill · #985ujg')).toBeTruthy();

      // Close the second entry with OK -> card disappears.
      await act(async () => {
        fireEvent.press(screen.getByText('OK'));
      });
      expect(screen.queryByTestId('taken-away-card')).toBeNull();
      firstMount.unmount();

      // Remounting with the exact same list must NOT show either closed entry again.
      const remount = render(<TakenAwayJobCard />);
      await waitFor(async () => {
        const raw = await AsyncStorage.getItem('takenAwayJobsAcknowledged');
        expect(raw).toContain('evt-take-2');
        expect(raw).toContain('evt-take-1');
      });
      expect(remount.queryByTestId('taken-away-card')).toBeNull();
      expect(remount.queryByTestId('taken-away-banner')).toBeNull();
    });

    it('Later sets the card aside in setAsideJobs without acknowledging, and opening brings it back', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ id: 'evt-later-1' })],
      });
      const setAsideReader = renderHook(() => useSetAsideJobs());

      render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });

      fireEvent.press(screen.getByText('Later'));
      expect(screen.queryByTestId('taken-away-card')).toBeNull();
      const entry = setAsideReader.result.current.find(
        j => j.kind === 'job-taken-away',
      );
      expect(entry).toBeDefined();
      expect(entry?.id).toBe('evt-later-1');
      // Later must not write the id as acknowledged.
      expect(
        await AsyncStorage.getItem('takenAwayJobsAcknowledged'),
      ).toBeNull();

      // Opening the notice brings the full screen card back.
      act(() => {
        entry!.open();
      });
      expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      expect(
        setAsideReader.result.current.find(j => j.kind === 'job-taken-away'),
      ).toBeUndefined();
    });

    // Review of spec 0078 slice 4: the router's privacy notice must never open over this card.
    it('tells the full screen card store only while the full card covers the screen (not when set aside), and stops on unmount', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ id: 'evt-report-1' })],
      });
      const reader = renderHook(() => useFullScreenCardShowing());
      const setAsideReader = renderHook(() => useSetAsideJobs());
      expect(reader.result.current).toBe(false);

      const card = render(<TakenAwayJobCard />);
      await waitFor(() =>
        expect(screen.getByTestId('taken-away-card')).toBeTruthy(),
      );
      expect(reader.result.current).toBe(true);

      fireEvent.press(screen.getByText('Later'));
      const entry = setAsideReader.result.current.find(
        j => j.kind === 'job-taken-away',
      );
      expect(entry).toBeDefined();
      expect(reader.result.current).toBe(false);

      act(() => {
        entry!.open();
      });
      expect(reader.result.current).toBe(true);

      act(() => card.unmount());
      expect(reader.result.current).toBe(false);
    });

    it('does not tell the store while it is covered by another card or still reading storage', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ id: 'evt-report-2' })],
      });
      const reader = renderHook(() => useFullScreenCardShowing());

      render(<TakenAwayJobCard covered />);
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
      });
      expect(reader.result.current).toBe(false);
    });

    it('Android back button (Modal onRequestClose) sets the card aside in setAsideJobs without acknowledging', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ id: 'evt-back-1' })],
      });
      const setAsideReader = renderHook(() => useSetAsideJobs());

      const { UNSAFE_getByType } = render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });

      const modal = UNSAFE_getByType('Modal' as any);
      act(() => {
        modal.props.onRequestClose();
      });

      expect(screen.queryByTestId('taken-away-card')).toBeNull();
      expect(
        setAsideReader.result.current.find(j => j.kind === 'job-taken-away'),
      ).toBeDefined();
      expect(
        await AsyncStorage.getItem('takenAwayJobsAcknowledged'),
      ).toBeNull();
    });
  });

  describe('covered prop (AC-8, review fix)', () => {
    it('renders nothing while covered is true, and shows once covered becomes false', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ id: 'evt-cov-1' })],
      });
      const setAsideReader = renderHook(() => useSetAsideJobs());

      const { rerender } = render(<TakenAwayJobCard covered={true} />);

      // Wait for AsyncStorage load to settle, then confirm still hidden while covered.
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.queryByTestId('taken-away-card')).toBeNull();
      expect(
        setAsideReader.result.current.find(j => j.kind === 'job-taken-away'),
      ).toBeUndefined();

      rerender(<TakenAwayJobCard covered={false} />);
      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });
    });

    it('preserves Later state across covered toggling true then false (notice returns, not the modal, and card is not lost)', async () => {
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ id: 'evt-cov-later' })],
      });
      const setAsideReader = renderHook(() => useSetAsideJobs());

      const { rerender } = render(<TakenAwayJobCard covered={false} />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });

      // Rider taps Later -> reported in setAsideJobs.
      fireEvent.press(screen.getByText('Later'));
      expect(
        setAsideReader.result.current.find(j => j.kind === 'job-taken-away'),
      ).toBeDefined();

      // A cancelled card covers the screen -> taken away renders nothing and leaves setAsideJobs.
      rerender(<TakenAwayJobCard covered={true} />);
      expect(screen.queryByTestId('taken-away-card')).toBeNull();
      expect(
        setAsideReader.result.current.find(j => j.kind === 'job-taken-away'),
      ).toBeUndefined();

      // Cancelled card closes -> notice comes back (not the full-screen modal popping over the rider).
      rerender(<TakenAwayJobCard covered={false} />);
      expect(screen.queryByTestId('taken-away-card')).toBeNull();
      const entry = setAsideReader.result.current.find(
        j => j.kind === 'job-taken-away',
      );
      expect(entry).toBeDefined();

      // Opening the notice still reopens the card (not lost for good).
      act(() => {
        entry!.open();
      });
      expect(screen.getByTestId('taken-away-card')).toBeTruthy();
    });
  });

  it('passes inFront to useTakenAwayJobs and useJobContact', async () => {
    render(<TakenAwayJobCard inFront={false} />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(useTakenAwayJobs).toHaveBeenCalledWith(false);
    expect(useJobContact).toHaveBeenCalledWith(false);
  });

  // Row 287 (clause b): at large font in Greek, the taken away card scrolls so every button can be reached.
  describe('Scrolling at large font (row 287)', () => {
    it('renders the picked-up card and all Greek buttons inside a ScrollView that can grow past the screen', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [makeJob({ kind: 'REASSIGNED', pickedUp: true, payAmount: 450 })],
      });

      const { UNSAFE_getByType } = render(
        <TakenAwayJobCard onOpenChat={jest.fn()} />,
      );

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });

      const scroll = UNSAFE_getByType(ScrollView);
      expect(scroll.props.testID).toBe('taken-away-card');
      const scrollStyle = StyleSheet.flatten(scroll.props.style);
      const contentStyle = StyleSheet.flatten(
        scroll.props.contentContainerStyle,
      );
      expect(scrollStyle.flex).toBe(1);
      // flexGrow lets the content grow past the viewport when tall; flex: 1 would prevent scrolling.
      expect(contentStyle.flexGrow).toBe(1);
      expect(contentStyle.flex).toBeUndefined();

      const insideScroll = within(scroll);
      expect(insideScroll.getByText('Δόθηκε σε άλλον διανομέα')).toBeTruthy();
      expect(
        insideScroll.getByText(i18n.t('translations:call_dispatch')),
      ).toBeTruthy();
      expect(insideScroll.getByText(i18n.t('translations:chat'))).toBeTruthy();
      expect(
        insideScroll.getByText(i18n.t('translations:cancelled_ok')),
      ).toBeTruthy();
      expect(
        insideScroll.getByText(i18n.t('translations:cancelled_later')),
      ).toBeTruthy();
    });

    it('renders a pre-pickup dispatch-stop card with OK and Later inside the ScrollView in Greek', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');
      (useTakenAwayJobs as jest.Mock).mockReturnValue({
        data: [
          makeJob({ kind: 'DISPATCH_STOP', pickedUp: false, payAmount: null }),
        ],
      });

      const { UNSAFE_getByType } = render(<TakenAwayJobCard />);

      await waitFor(() => {
        expect(screen.getByTestId('taken-away-card')).toBeTruthy();
      });

      const scroll = UNSAFE_getByType(ScrollView);
      const insideScroll = within(scroll);
      expect(
        insideScroll.getByText(i18n.t('translations:cancelled_ok')),
      ).toBeTruthy();
      expect(
        insideScroll.getByText(i18n.t('translations:cancelled_later')),
      ).toBeTruthy();
    });
  });
});
