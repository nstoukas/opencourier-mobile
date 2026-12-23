import React from 'react';
import {
  Keyboard,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';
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
import { Button } from '@app/components/Button/Button';
import { clearDoneNotice, useDoneNotice } from '@app/services/doneNotice';
import { orderCodeOf } from '@app/utilities/jobCard';
import { setAppLocale } from '@app/utilities/locale';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CancelledJobCard } from './CancelledJobCard';
import { useSetAsideJobs } from '@app/services/setAsideJobs';
import { useCancelledJobs } from '@app/hooks/useCancelledJobs';
import {
  acknowledgeJob,
  CancelledJob,
  loadAcknowledged,
  sendFoodOutcome,
} from '@app/services/cancelledJobs/cancelledJobs';
import { QueryKeys } from '@app/utilities/queryKeys';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { useFullScreenCardShowing } from '@app/services/fullScreenCards';
import i18n from '@app/localization/i18n';

jest.mock('@app/hooks/useCancelledJobs');

jest.mock('@app/services/cancelledJobs/cancelledJobs', () => {
  const actual = jest.requireActual(
    '@app/services/cancelledJobs/cancelledJobs',
  );
  return {
    ...actual,
    loadAcknowledged: jest.fn(),
    acknowledgeJob: jest.fn(),
    sendFoodOutcome: jest.fn(),
  };
});

describe('CancelledJobCard (spec 0015, AC-7, AC-8, AC-11, AC-12, decisions 32.9, 32.16)', () => {
  let queryClient: QueryClient;

  const samplePickedUpJob: CancelledJob = {
    id: 'del-picked-up-1',
    orderReference: 'ORD-999',
    pickupName: 'Ouzeri Taverna',
    pickupBusinessName: 'Ouzeri Volos',
    pickupAddress: 'Argonafton 12, Volos',
    pickupPhoneNumber: '+302421011111',
    cancelledBy: 'RESTAURANT',
    cancelledAt: '2026-11-01T12:00:00Z',
    pickedUp: true,
    payAmount: 350,
    currencyCode: 'EUR',
    foodOutcome: null,
  };

  const sampleNotPickedUpJob: CancelledJob = {
    id: 'del-pre-pickup-2',
    orderReference: 'ORD-888',
    pickupName: 'Burger Queen',
    pickupBusinessName: 'Burger Queen Store',
    pickupAddress: 'Iasonos 40, Volos',
    pickupPhoneNumber: '+302421022222',
    cancelledBy: 'CUSTOMER',
    cancelledAt: '2026-11-01T12:05:00Z',
    pickedUp: false,
    payAmount: null,
    currencyCode: 'EUR',
    foodOutcome: null,
  };

  const createWrapper = () => {
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
      },
    });
    (loadAcknowledged as jest.Mock).mockResolvedValue(new Set());
    (acknowledgeJob as jest.Mock).mockResolvedValue(undefined);
    (sendFoodOutcome as jest.Mock).mockResolvedValue(undefined);
    clearDoneNotice();
  });

  afterEach(() => {
    // Unmount first, so no mounted hook listens to a store while it is cleared (row 158).
    cleanup();
    clearDoneNotice();
    queryClient.clear();
  });

  it('renders nothing when jobs is undefined or empty', async () => {
    (useCancelledJobs as jest.Mock).mockReturnValue({ data: [] });

    const { toJSON } = render(<CancelledJobCard />, {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(loadAcknowledged).toHaveBeenCalled());
    expect(toJSON()).toBeNull();
  });

  describe('No flash on restart (Item 9)', () => {
    it('renders nothing while loadAcknowledged is in flight even if a pre-pickup job exists', async () => {
      let resolveLoad!: (s: Set<string>) => void;
      const loadPromise = new Promise<Set<string>>(resolve => {
        resolveLoad = resolve;
      });
      (loadAcknowledged as jest.Mock).mockReturnValue(loadPromise);
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [sampleNotPickedUpJob],
      });

      const { toJSON } = render(<CancelledJobCard />, {
        wrapper: createWrapper(),
      });

      // Before loadAcknowledged settles, acknowledged is null, so card renders nothing
      expect(toJSON()).toBeNull();

      // Resolve loadAcknowledged with sampleNotPickedUpJob acknowledged
      await act(async () => {
        resolveLoad(new Set(['del-pre-pickup-2']));
      });

      // Still renders nothing: acknowledged job is filtered out without ever flashing on screen
      expect(toJSON()).toBeNull();
    });

    it('falls back to empty set and shows the job when loadAcknowledged rejects (safe direction)', async () => {
      (loadAcknowledged as jest.Mock).mockRejectedValue(
        new Error('Storage failure'),
      );
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [sampleNotPickedUpJob],
      });

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });
    });
  });

  describe('Card details and customer data exclusion (AC-7, AC-11)', () => {
    it('renders picked up job details with formatted pay, address, and call button', async () => {
      jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      // Title and body with restaurant and canceller
      expect(
        screen.getByText(i18n.t('translations:cancelled_title')),
      ).toBeTruthy();
      expect(
        screen.getByText(
          `Ouzeri Volos · #${orderCodeOf(samplePickedUpJob.id)}`,
        ),
      ).toBeTruthy();
      expect(screen.getByText('Cancelled by the restaurant')).toBeTruthy();

      // Formatted pay: 350 cents -> €3.50
      expect(screen.getByText('You are paid €3.50 for this job.')).toBeTruthy();

      // Food instructions and restaurant pickup address
      expect(screen.getByText('Bring it back to Ouzeri Volos.')).toBeTruthy();
      expect(screen.getByText('Argonafton 12, Volos')).toBeTruthy();

      // Call restaurant button
      const callButton = screen.getByText(
        i18n.t('translations:call_restaurant'),
      );
      expect(callButton).toBeTruthy();
      fireEvent.press(callButton);
      expect(Linking.openURL).toHaveBeenCalledWith('tel:+302421011111');

      // Crucial: AC-11 no customer field is ever rendered
      expect(screen.queryByText(/customer/i)).toBeNull();
      expect(screen.queryByText(/dropoff/i)).toBeNull();
    });

    it('shows "Your pay for this job is being recorded." when payAmount is null', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [sampleNotPickedUpJob],
      });

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      expect(
        screen.getByText('Your pay for this job is being recorded.'),
      ).toBeTruthy();
    });
  });

  describe('Picked up cancellation food outcome (AC-8)', () => {
    it('Food returned calls sendFoodOutcome with RETURNED and no note, then refreshes query', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      const returnedButton = screen.getByText(
        i18n.t('translations:cancelled_food_returned'),
      );
      await act(async () => {
        fireEvent.press(returnedButton);
      });

      expect(sendFoodOutcome).toHaveBeenCalledWith(
        'del-picked-up-1',
        'RETURNED',
        undefined,
      );
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.cancelledJobs],
      });
    });

    it("Couldn't return it shows note input, disables Send while empty, and sends with note on submit", async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      // Tap Couldn't return it
      const notReturnedButton = screen.getByText(
        i18n.t('translations:cancelled_food_not_returned'),
      );
      fireEvent.press(notReturnedButton);

      // Note input should be present
      const noteInput = screen.getByLabelText(
        i18n.t('translations:cancelled_note_placeholder'),
      );
      expect(noteInput).toBeTruthy();

      // Send button should be disabled when note is empty
      const sendButton = screen.getByText(
        i18n.t('translations:cancelled_note_send'),
      );
      // Pressing while disabled should not trigger send
      fireEvent.press(sendButton);
      expect(sendFoodOutcome).not.toHaveBeenCalled();

      // Type whitespace only -> still disabled
      fireEvent.changeText(noteInput, '   ');
      fireEvent.press(sendButton);
      expect(sendFoodOutcome).not.toHaveBeenCalled();

      // Type actual explanation
      fireEvent.changeText(
        noteInput,
        'Restaurant had already closed for the night',
      );
      await act(async () => {
        fireEvent.press(sendButton);
      });

      expect(sendFoodOutcome).toHaveBeenCalledWith(
        'del-picked-up-1',
        'NOT_RETURNED',
        'Restaurant had already closed for the night',
      );
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.cancelledJobs],
      });
    });

    // Spec 0093 (AC-17): TalkBack says only a box's label, so the label carries what is typed.
    it('on Android a screen reader hears what is typed in the note', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      const originalOS = Platform.OS;
      Platform.OS = 'android';
      try {
        render(<CancelledJobCard />, { wrapper: createWrapper() });
        await waitFor(() => {
          expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
        });
        fireEvent.press(
          screen.getByText(i18n.t('translations:cancelled_food_not_returned')),
        );
        const note = () => screen.UNSAFE_getByType(TextInput);

        fireEvent.changeText(note(), 'Closed for the night');

        expect(note().props.accessibilityLabel).toBe(
          `${i18n.t(
            'translations:cancelled_note_placeholder',
          )}, Closed for the night`,
        );
      } finally {
        Platform.OS = originalOS;
      }
    });

    it('Back button in note view returns to outcome buttons without submitting', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      fireEvent.press(
        screen.getByText(i18n.t('translations:cancelled_food_not_returned')),
      );
      expect(
        screen.getByLabelText(
          i18n.t('translations:cancelled_note_placeholder'),
        ),
      ).toBeTruthy();

      // Tap Back
      fireEvent.press(screen.getByText(i18n.t('translations:cancelled_back')));

      // Choice buttons restored
      expect(
        screen.getByText(i18n.t('translations:cancelled_food_returned')),
      ).toBeTruthy();
      expect(sendFoodOutcome).not.toHaveBeenCalled();
    });

    it('refreshes cancelledJobs without showing error text on 409 conflict', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      const error409: any = new Error('Already recorded');
      error409.response = { status: 409 };
      (sendFoodOutcome as jest.Mock).mockRejectedValueOnce(error409);
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(
          screen.getByText(i18n.t('translations:cancelled_food_returned')),
        );
      });

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.cancelledJobs],
      });
      expect(
        screen.queryByText(i18n.t('translations:cancelled_send_failed')),
      ).toBeNull();
    });

    it('shows error text on other send failure (e.g. 500 or network)', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      (sendFoodOutcome as jest.Mock).mockRejectedValueOnce(
        new Error('Network error'),
      );

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(
          screen.getByText(i18n.t('translations:cancelled_food_returned')),
        );
      });

      expect(
        screen.getByText(i18n.t('translations:cancelled_send_failed')),
      ).toBeTruthy();
    });
  });

  describe('Not picked up cancellation flow (AC-7, AC-12)', () => {
    it('shows do not collect text, and OK button acknowledges and hides the card', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [sampleNotPickedUpJob],
      });

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      expect(screen.getByText('Do not collect the food.')).toBeTruthy();

      const okButton = screen.getByText(i18n.t('translations:cancelled_ok'));
      expect(okButton).toBeTruthy();

      await act(async () => {
        fireEvent.press(okButton);
      });

      expect(acknowledgeJob).toHaveBeenCalledWith('del-pre-pickup-2');
      // Card hides after acknowledgement
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
    });
  });

  describe('Decision 32.16 (96eebae) + spec 0084 AC-18: the cross as Later and Android back button', () => {
    it('sets picked up card aside with the Later cross, reports it to setAsideJobs, and calling open() reopens card without sending', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      const setAsideReader = renderHook(() => useSetAsideJobs());

      render(<CancelledJobCard />, { wrapper: createWrapper() });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      // Tap the cross, which a screen reader hears as "Later"
      const laterButton = screen.getByLabelText(
        i18n.t('translations:cancelled_later'),
      );
      fireEvent.press(laterButton);

      // Card modal is gone; setAsideJobs now holds the notice for Home's MapNotices.
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
      const entry = setAsideReader.result.current.find(
        j => j.kind === 'job-cancelled',
      );
      expect(entry).toBeDefined();
      expect(entry?.id).toBe('del-picked-up-1');
      expect(entry?.title).toBe(i18n.t('translations:cancelled_title'));
      expect(entry?.line).toBe(
        'Bring the food back to Ouzeri Volos, then tap here.',
      );

      // Later records nothing (no POST, no acknowledge)
      expect(sendFoodOutcome).not.toHaveBeenCalled();
      expect(acknowledgeJob).not.toHaveBeenCalled();

      // Opening the notice brings the full screen card back and clears the set-aside entry.
      act(() => {
        entry!.open();
      });
      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(
        setAsideReader.result.current.find(j => j.kind === 'job-cancelled'),
      ).toBeUndefined();
    });

    it('Android back button (Modal onRequestClose) also sets card aside in setAsideJobs', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [sampleNotPickedUpJob],
      });
      const setAsideReader = renderHook(() => useSetAsideJobs());

      const { UNSAFE_getByType } = render(<CancelledJobCard />, {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      // Trigger Modal onRequestClose
      const modal = UNSAFE_getByType('Modal' as any);
      act(() => {
        modal.props.onRequestClose();
      });

      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
      const entry = setAsideReader.result.current.find(
        j => j.kind === 'job-cancelled',
      );
      expect(entry).toBeDefined();
      expect(entry?.line).toBe('Tap here to see it.');

      expect(acknowledgeJob).not.toHaveBeenCalled();
    });
  });

  it('passes inFront prop to useCancelledJobs', () => {
    (useCancelledJobs as jest.Mock).mockReturnValue({ data: [] });

    render(<CancelledJobCard inFront={false} />, { wrapper: createWrapper() });
    expect(useCancelledJobs).toHaveBeenCalledWith(false);
  });

  // Row 287 and spec 0087 (AC-10): at large letters the words scroll, while the title and the answers
  // stay on screen.
  describe('Scrolling at large font (row 287, spec 0087 AC-10)', () => {
    beforeEach(async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
    });

    afterEach(async () => {
      // Unmount before resetting language so useTranslation hooks do not update outside act().
      cleanup();
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    });

    const expectGivesWay = (scroll: any) => {
      const style = StyleSheet.flatten(scroll.props.style);
      expect([style.flexGrow, style.flexShrink]).toEqual([0, 1]);
      const sheet = StyleSheet.flatten(
        screen.getByTestId(/cancelled-job-(card|note)/).props.style,
      );
      expect(sheet.maxHeight).toBeGreaterThan(0);
      expect(sheet.flexShrink).toBe(1);
      expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    };

    it('keeps the title and both answers outside the scrolling part, with the words and Call inside', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      const { UNSAFE_getByType } = render(<CancelledJobCard />, {
        wrapper: createWrapper(),
      });
      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      const scroll = UNSAFE_getByType(ScrollView);
      expectGivesWay(scroll);
      const inside = within(scroll);
      expect(
        inside.getByText(i18n.t('translations:call_restaurant')),
      ).toBeTruthy();
      expect(inside.getByText('Argonafton 12, Volos')).toBeTruthy();
      for (const key of [
        'translations:cancelled_title',
        'translations:cancelled_food_returned',
        'translations:cancelled_food_not_returned',
      ]) {
        expect(screen.getByText(i18n.t(key))).toBeTruthy();
        expect(inside.queryByText(i18n.t(key))).toBeNull();
      }
    });

    it('keeps the field in the scrolling part and Send, Back and the error box fixed under it', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [samplePickedUpJob],
      });
      (sendFoodOutcome as jest.Mock).mockRejectedValueOnce(
        new Error('Network error'),
      );
      const { UNSAFE_getByType } = render(<CancelledJobCard />, {
        wrapper: createWrapper(),
      });
      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });
      fireEvent.press(
        screen.getByText(i18n.t('translations:cancelled_food_not_returned')),
      );

      const scroll = UNSAFE_getByType(ScrollView);
      expectGivesWay(scroll);
      const inside = within(scroll);
      const field = inside.UNSAFE_getByType(TextInput);
      fireEvent.changeText(field, 'Κλειστό κατάστημα');
      await act(async () => {
        fireEvent.press(
          screen.getByText(i18n.t('translations:cancelled_note_send')),
        );
      });
      for (const key of [
        'translations:cancelled_note_send',
        'translations:cancelled_back',
        'translations:cancelled_send_failed',
      ]) {
        expect(screen.getByText(i18n.t(key))).toBeTruthy();
        expect(inside.queryByText(i18n.t(key))).toBeNull();
      }
    });

    it('keeps OK outside the scrolling part before the pickup, in Greek', async () => {
      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [sampleNotPickedUpJob],
      });
      const { UNSAFE_getByType } = render(<CancelledJobCard />, {
        wrapper: createWrapper(),
      });
      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });

      const inside = within(UNSAFE_getByType(ScrollView));
      expect(inside.getByText('Μην πάτε να πάρετε το φαγητό.')).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:cancelled_ok')),
      ).toBeTruthy();
      expect(
        inside.queryByText(i18n.t('translations:cancelled_ok')),
      ).toBeNull();
    });
  });

  describe('The sheet (spec 0087, AC-1 to AC-9)', () => {
    const showCard = async (job: CancelledJob = samplePickedUpJob) => {
      (useCancelledJobs as jest.Mock).mockReturnValue({ data: [job] });
      const utils = render(<CancelledJobCard />, { wrapper: createWrapper() });
      await waitFor(() => {
        expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      });
      return utils;
    };
    const t = (key: string) => i18n.t(`translations:${key}`);
    const openQuestion = () =>
      fireEvent.press(screen.getByText(t('cancelled_food_not_returned')));
    // Android's back button reaches the sheet as the Modal's `onRequestClose`.
    const androidBack = (utils: ReturnType<typeof render>) =>
      act(() => {
        utils.UNSAFE_getByType('Modal' as any).props.onRequestClose?.();
      });
    const typed = () => screen.UNSAFE_getByType(TextInput).props.value;

    it('says the title, pay, restaurant with code, who cancelled and the food, in that order (AC-1)', async () => {
      const utils = await showCard(sampleNotPickedUpJob);
      const words = utils
        .UNSAFE_getAllByType(Text)
        .map(node => [node.props.children].flat().join(''));
      const order = [
        'Job cancelled',
        'Your pay for this job is being recorded.',
        `Burger Queen Store · #${orderCodeOf(sampleNotPickedUpJob.id)}`,
        'Cancelled by the customer',
        'Do not collect the food.',
      ].map(line => words.indexOf(line));
      expect(order).not.toContain(-1);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    });

    it('has one button, OK, before the pickup, and no food answers (AC-2)', async () => {
      const utils = await showCard({
        ...sampleNotPickedUpJob,
        pickupPhoneNumber: '',
      });
      expect(utils.UNSAFE_getAllByType(Button).map(b => b.props.title)).toEqual(
        ['OK'],
      );
    });

    it('has no OK after the pickup, and no amount beside the food (AC-3, critical)', async () => {
      await showCard();
      expect(screen.queryByText('OK')).toBeNull();
      // The one amount on the sheet is the pay for the job.
      expect(screen.getAllByText(/€/).map(n => n.props.children)).toEqual([
        'You are paid €3.50 for this job.',
      ]);
    });

    it('is read out as an alert with the pay and the order in it (AC-9)', async () => {
      const utils = await showCard();
      const alert = within(
        utils.UNSAFE_getByProps({ accessibilityRole: 'alert' }),
      );
      expect(alert.getByText('You are paid €3.50 for this job.')).toBeTruthy();
      expect(alert.getByText('Cancelled by the restaurant')).toBeTruthy();
    });

    it('has no Later button, and a tap outside cannot close it (AC-7, critical)', async () => {
      await showCard();
      expect(screen.queryByText('Later')).toBeNull();
      // With a tap outside there would be a second control, the backdrop, named "Close" or "Later".
      expect(screen.queryByLabelText(t('close'))).toBeNull();
      expect(screen.getAllByLabelText('Later')).toHaveLength(1);
    });

    it('offers no Call button when the job has no number (AC-6)', async () => {
      await showCard({ ...samplePickedUpJob, pickupPhoneNumber: '' });
      expect(screen.queryByText(t('call_restaurant'))).toBeNull();
    });

    it('turns into one question; Send is off for nothing or blanks, and the field takes 500 characters (AC-4)', async () => {
      const utils = await showCard();
      openQuestion();
      expect(screen.getByTestId('cancelled-job-note')).toBeTruthy();
      expect(screen.queryByText(t('cancelled_food_returned'))).toBeNull();
      expect(screen.UNSAFE_getByType(TextInput).props.maxLength).toBe(500);
      const send = () =>
        utils
          .UNSAFE_getAllByType(Button)
          .find(b => b.props.title === t('cancelled_note_send'))!;
      expect(send().props.disabled).toBe(true);
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), '  \n ');
      expect(send().props.disabled).toBe(true);
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), '  Closed  ');
      expect(send().props.disabled).toBe(false);
      await act(async () => {
        fireEvent.press(screen.getByText(t('cancelled_note_send')));
      });
      expect(sendFoodOutcome).toHaveBeenCalledWith(
        'del-picked-up-1',
        'NOT_RETURNED',
        'Closed',
      );
    });

    it("keeps the text through Back, and Android's back goes to the answers, not away (AC-4, critical)", async () => {
      const setAsideReader = renderHook(() => useSetAsideJobs());
      const utils = await showCard();
      openQuestion();
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
      fireEvent.press(screen.getByText(t('cancelled_back')));
      openQuestion();
      expect(typed()).toBe('Shut');

      androidBack(utils);
      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(screen.getByText(t('cancelled_food_returned'))).toBeTruthy();
      expect(setAsideReader.result.current).toEqual([]);
      openQuestion();
      expect(typed()).toBe('Shut');
    });

    it('keeps the text after Later and reopens on the question (AC-4)', async () => {
      const setAsideReader = renderHook(() => useSetAsideJobs());
      await showCard();
      openQuestion();
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
      fireEvent.press(screen.getByLabelText('Later'));
      expect(screen.queryByTestId('cancelled-job-note')).toBeNull();

      act(() => {
        setAsideReader.result.current[0].open();
      });
      expect(screen.getByTestId('cancelled-job-note')).toBeTruthy();
      expect(typed()).toBe('Shut');
    });

    it('starts a newer cancelled job clean, on the answers (AC-4)', async () => {
      const utils = await showCard();
      openQuestion();
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');

      (useCancelledJobs as jest.Mock).mockReturnValue({
        data: [{ ...samplePickedUpJob, id: 'del-newer-9' }],
      });
      utils.rerender(<CancelledJobCard />);
      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      openQuestion();
      expect(typed()).toBe('');
    });

    it('holds the privacy notice while the question is up too (AC-9)', async () => {
      const reader = renderHook(() => useFullScreenCardShowing());
      await showCard();
      openQuestion();
      expect(reader.result.current).toBe(true);
    });

    it('while an answer is sent: answers, cross and back are off, Call still works (AC-6, AC-8)', async () => {
      const openUrl = jest
        .spyOn(Linking, 'openURL')
        .mockResolvedValue(true as any);
      let finish!: () => void;
      (sendFoodOutcome as jest.Mock).mockReturnValue(
        new Promise<void>(resolve => {
          finish = resolve;
        }),
      );
      const setAsideReader = renderHook(() => useSetAsideJobs());
      const utils = await showCard();
      fireEvent.press(screen.getByText(t('cancelled_food_returned')));

      const [returned, notReturned] = utils
        .UNSAFE_getAllByType(Button)
        .filter(b => b.props.title !== t('call_restaurant'));
      expect([returned.props.disabled, notReturned.props.disabled]).toEqual([
        true,
        true,
      ]);
      fireEvent.press(screen.getByLabelText('Later'));
      androidBack(utils);
      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(setAsideReader.result.current).toEqual([]);
      fireEvent.press(screen.getByText(t('call_restaurant')));
      expect(openUrl).toHaveBeenCalledWith('tel:+302421011111');

      await act(async () => {
        finish();
      });
    });

    it('while the text is sent: Back and Android back are off too (AC-8)', async () => {
      let finish!: () => void;
      (sendFoodOutcome as jest.Mock).mockReturnValue(
        new Promise<void>(resolve => {
          finish = resolve;
        }),
      );
      const utils = await showCard();
      openQuestion();
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
      fireEvent.press(screen.getByText(t('cancelled_note_send')));

      fireEvent.press(screen.getByText(t('cancelled_back')));
      androidBack(utils);
      expect(screen.getByTestId('cancelled-job-note')).toBeTruthy();

      await act(async () => {
        finish();
      });
    });

    it('after a failed send: a red box, nothing lost, and the buttons work again (AC-8, critical)', async () => {
      (sendFoodOutcome as jest.Mock).mockRejectedValueOnce(
        new Error('Network error'),
      );
      const utils = await showCard();
      openQuestion();
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
      await act(async () => {
        fireEvent.press(screen.getByText(t('cancelled_note_send')));
      });

      expect(utils.UNSAFE_getByType(StatusBox).props).toMatchObject({
        tone: 'red',
        title: t('cancelled_send_failed'),
      });
      expect(typed()).toBe('Shut');
      await act(async () => {
        fireEvent.press(screen.getByText(t('cancelled_note_send')));
      });
      expect(sendFoodOutcome).toHaveBeenCalledTimes(2);
    });

    it('changes the contents of one sheet: the Modal never mounts again (AC-4)', async () => {
      const utils = await showCard();
      // The object React keeps for as long as the Modal stays mounted. Compared as true or false: printing
      // two of them in a failure message runs Jest out of memory.
      const modal = () => utils.UNSAFE_getByType(Modal).instance;
      const first = modal();
      expect(first).toBeTruthy();

      openQuestion();
      expect(screen.getByTestId('cancelled-job-note')).toBeTruthy();
      expect(modal() === first).toBe(true);
      fireEvent.press(screen.getByText(t('cancelled_back')));
      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(modal() === first).toBe(true);
      openQuestion();
      androidBack(utils);
      expect(modal() === first).toBe(true);
    });

    it('steps Back aside while the keyboard is up, keeping title, field, error box and Send (AC-10)', async () => {
      const keyboard: [string, () => void][] = [];
      jest
        .spyOn(Keyboard, 'addListener')
        .mockImplementation((event, handler) => {
          keyboard.push([event, handler as () => void]);
          return { remove: jest.fn() } as any;
        });
      const emit = (name: string) =>
        act(() => {
          keyboard
            .filter(([event]) => event === name)
            .forEach(([, handler]) => handler());
        });
      (sendFoodOutcome as jest.Mock).mockRejectedValueOnce(
        new Error('Network error'),
      );
      await showCard();
      openQuestion();
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
      await act(async () => {
        fireEvent.press(screen.getByText(t('cancelled_note_send')));
      });

      emit('keyboardDidShow');
      expect(screen.queryByText(t('cancelled_back'))).toBeNull();
      for (const key of [
        'cancelled_food_not_returned',
        'cancelled_send_failed',
        'cancelled_note_send',
      ]) {
        expect(screen.getByText(t(key))).toBeTruthy();
      }
      expect(typed()).toBe('Shut');

      emit('keyboardDidHide');
      expect(screen.getByText(t('cancelled_back'))).toBeTruthy();
    });

    it.each([
      ['the text', 'cancelled_note_send'],
      ['"Food returned"', 'cancelled_food_returned'],
    ])('sending %s closes the keyboard (AC-10)', async (_name, button) => {
      const dismiss = jest.spyOn(Keyboard, 'dismiss');
      await showCard();
      if (button === 'cancelled_note_send') {
        openQuestion();
        fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
      }
      expect(dismiss).not.toHaveBeenCalled();
      await act(async () => {
        fireEvent.press(screen.getByText(t(button)));
      });
      expect(dismiss).toHaveBeenCalledTimes(1);
      dismiss.mockRestore();
    });

    it('typing again after a failed send clears the error box and keeps the text (AC-8)', async () => {
      (sendFoodOutcome as jest.Mock).mockRejectedValueOnce(
        new Error('Network error'),
      );
      await showCard();
      openQuestion();
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
      await act(async () => {
        fireEvent.press(screen.getByText(t('cancelled_note_send')));
      });
      expect(screen.getByText(t('cancelled_send_failed'))).toBeTruthy();

      fireEvent(screen.UNSAFE_getByType(TextInput), 'focus');
      expect(screen.queryByText(t('cancelled_send_failed'))).toBeNull();
      expect(typed()).toBe('Shut');
    });

    describe('what it says on Home once taken (AC-12)', () => {
      const doneNotice = () => renderHook(() => useDoneNotice()).result;

      it('"Food returned": the job, and no amount (critical)', async () => {
        const done = doneNotice();
        await showCard();
        await act(async () => {
          fireEvent.press(screen.getByText(t('cancelled_food_returned')));
        });
        expect(done.current).toEqual({
          kind: 'food-returned',
          deliveryId: 'del-picked-up-1',
        });
      });

      it('the text sent: "note sent"', async () => {
        const done = doneNotice();
        await showCard();
        openQuestion();
        fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Shut');
        await act(async () => {
          fireEvent.press(screen.getByText(t('cancelled_note_send')));
        });
        expect(done.current).toEqual({
          kind: 'food-note-sent',
          deliveryId: 'del-picked-up-1',
        });
      });

      it.each([
        ['already recorded (409)', { response: { status: 409 } }],
        ['not sent', new Error('Network error')],
      ])('nothing when %s', async (_name, error) => {
        (sendFoodOutcome as jest.Mock).mockRejectedValueOnce(error);
        const done = doneNotice();
        await showCard();
        await act(async () => {
          fireEvent.press(screen.getByText(t('cancelled_food_returned')));
        });
        expect(done.current).toBeNull();
      });
    });

    it('says it in Greek (AC-14)', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      setAppLocale('el');
      await showCard();
      expect(screen.getByText('Ακυρώθηκε από το κατάστημα')).toBeTruthy();
      cleanup();
      await act(async () => {
        await i18n.changeLanguage('en');
      });
      setAppLocale('en');
    });
  });
});
