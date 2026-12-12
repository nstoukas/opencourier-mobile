import React from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
} from 'react-native';
import axios from 'axios';
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
} from '@testing-library/react-native';
import { RadioButtonIcon } from 'phosphor-react-native/src/icons/RadioButton';
import { CircleIcon } from 'phosphor-react-native/src/icons/Circle';
import { ReportIssue } from './ReportIssue';
import { Icon } from '@app/components/Icon/Icon';
import { useJobContact } from '@app/hooks/useJobContact';
import { services } from '@app/services/service';
import { DeliveryIssueReason } from '@app/types/enums';
import i18n from '@app/localization/i18n';
import enTranslations from '@app/localization/en/translations';
import elTranslations from '@app/localization/el/translations';

// Mock services so orderService.reportIssue can be controlled in tests.
jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      reportIssue: jest.fn(),
    },
  },
}));

// Mock useJobContact so tests control dispatchPhoneNumber without needing a QueryClient.
jest.mock('@app/hooks/useJobContact', () => ({
  useJobContact: jest.fn(),
}));

// Creates a deferred promise whose resolve/reject can be triggered at any time.
function createDeferred<T = any>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: any) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('ReportIssue screen', () => {
  let alertSpy: jest.SpyInstance;
  let consoleLogSpy: jest.SpyInstance;
  let openURLSpy: jest.SpyInstance;

  const mockOrder = {
    id: 'test-order-456',
  } as any;

  const orderWithFoodReady = {
    ...mockOrder,
    foodReadyAt: '2026-11-09T12:00:00.000Z',
  };

  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  const defaultProps: any = {
    navigation: mockNavigation,
    route: {
      params: {
        order: mockOrder,
      },
    },
  };

  const getSendButton = () =>
    screen.UNSAFE_getByProps({
      title: i18n.t('translations:report_send'),
    });

  // Presses a reason row by its translation key; with row 228 this only picks it.
  const pressRow = async (key: string) => {
    await act(async () => {
      fireEvent.press(screen.getByText(i18n.t(`translations:${key}`)));
      jest.runOnlyPendingTimers();
    });
  };

  // Presses the Send report confirm button.
  const pressSendReport = async () => {
    await act(async () => {
      fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
      jest.runOnlyPendingTimers();
    });
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    // Default to no dispatch phone set; tests for the Call dispatch button override this.
    (useJobContact as jest.Mock).mockReturnValue({
      data: { dispatchPhoneNumber: null },
    });
    // Fake timers keep TouchableOpacity's press animations inside act().
    jest.useFakeTimers();
    await i18n.changeLanguage('en');
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
  });

  afterEach(async () => {
    cleanup();
    jest.useRealTimers();
    alertSpy.mockRestore();
    consoleLogSpy.mockRestore();
    openURLSpy.mockRestore();
    await i18n.changeLanguage('en');
  });

  describe('Row 228, Clause 1: Choosing a reason confirms before sending', () => {
    it('does not show Send report until a reason is picked', () => {
      render(<ReportIssue {...defaultProps} />);

      expect(screen.queryByText(i18n.t('translations:report_send'))).toBeNull();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();
    });

    it('tapping Wrong address sends nothing until Send report is pressed, then sends WRONG_ADDRESS with order.id and no note', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      // Tap row -> picks only, sends nothing, and does not open the note input.
      await pressRow('wrong_address');
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();
      expect(
        screen.queryByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        ),
      ).toBeNull();

      // Confirm via Send report.
      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.WrongAddress,
        note: undefined,
      });
    });

    it('tapping No signal or GPS sends nothing until Send report is pressed, then sends NO_SIGNAL with order.id and no note', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      await pressRow('no_signal');
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.NoSignal,
        note: undefined,
      });
    });

    it('tapping Already handed to the customer sends nothing until Send report is pressed, then sends ORDER_HANDED with order.id and no note', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      await pressRow('order_handed');
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.OrderHanded,
        note: undefined,
      });
    });

    it('tapping Marked ready, but not ready (when foodReadyAt is set) sends nothing until Send report is pressed, then sends FOOD_NOT_READY with order.id', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderWithFoodReady } }}
        />,
      );

      await pressRow('food_not_ready');
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.FoodNotReady,
        note: undefined,
      });
      expect(DeliveryIssueReason.FoodNotReady).toBe('FOOD_NOT_READY');
    });

    it('tapping another row changes the pick so Send report sends the last row tapped, not the first', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderWithFoodReady } }}
        />,
      );

      // Tap through several reasons; none of these taps send anything.
      await pressRow('wrong_address');
      await pressRow('no_signal');
      await pressRow('food_not_ready');
      await pressRow('order_handed');

      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      // Send report sends only the last row tapped.
      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.OrderHanded,
        note: undefined,
      });
    });

    it('switching from a non-Other row to Other opens the note field and disables Send report until a note is typed', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      await pressRow('wrong_address');
      expect(getSendButton().props.disabled).toBe(false);

      // Switch to Other: note field opens, Send report waits for text.
      await pressRow('other');
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();
      expect(getSendButton().props.disabled).toBe(true);

      await pressSendReport();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      const input = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      await act(async () => {
        fireEvent.changeText(input, '  Customer left the building  ');
      });
      expect(getSendButton().props.disabled).toBe(false);

      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.Other,
        note: 'Customer left the building',
      });
    });
  });

  describe('Row 228, Clause 2: The rows are worded as problems (en & el)', () => {
    it('defines the exact problem-worded labels in en and el translation files', () => {
      expect(enTranslations.wrong_address).toBe('Wrong address');
      expect(enTranslations.no_signal).toBe('No signal or GPS');
      expect(enTranslations.order_handed).toBe(
        'Already handed to the customer',
      );
      expect(enTranslations.food_not_ready).toBe('Marked ready, but not ready');

      expect(elTranslations.wrong_address).toBe('Λάθος διεύθυνση');
      expect(elTranslations.no_signal).toBe('Χωρίς σήμα ή GPS');
      expect(elTranslations.order_handed).toBe('Δόθηκε ήδη στον πελάτη');
      expect(elTranslations.food_not_ready).toBe(
        'Σημειώθηκε έτοιμη, αλλά δεν ήταν',
      );
    });

    it('renders the exact English problem-worded labels on screen', async () => {
      await i18n.changeLanguage('en');

      render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderWithFoodReady } }}
        />,
      );

      expect(screen.getByText('Wrong address')).toBeTruthy();
      expect(screen.getByText('No signal or GPS')).toBeTruthy();
      expect(screen.getByText('Already handed to the customer')).toBeTruthy();
      expect(screen.getByText('Marked ready, but not ready')).toBeTruthy();
    });

    it('renders the exact Greek problem-worded labels on screen', async () => {
      await i18n.changeLanguage('el');

      render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderWithFoodReady } }}
        />,
      );

      expect(screen.getByText('Λάθος διεύθυνση')).toBeTruthy();
      expect(screen.getByText('Χωρίς σήμα ή GPS')).toBeTruthy();
      expect(screen.getByText('Δόθηκε ήδη στον πελάτη')).toBeTruthy();
      expect(screen.getByText('Σημειώθηκε έτοιμη, αλλά δεν ήταν')).toBeTruthy();
    });
  });

  describe('Row 228, Clause 3: The thanks says who sees it (en & el)', () => {
    it('defines the exact sent title and body naming dispatch (en) and συντονισμός (el)', () => {
      expect(enTranslations.report_issue_sent_title).toBe('Report sent');
      expect(enTranslations.report_issue_sent_body).toBe('Dispatch sees it.');

      expect(elTranslations.report_issue_sent_title).toBe('Η αναφορά στάλθηκε');
      expect(elTranslations.report_issue_sent_body).toBe(
        'Τη βλέπει ο συντονισμός.',
      );
    });

    it('shows the English sent title and body naming dispatch after a successful send', async () => {
      await i18n.changeLanguage('en');
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      // Not shown before picking or after only picking a reason.
      expect(screen.queryByText('Report sent')).toBeNull();
      expect(screen.queryByText('Dispatch sees it.')).toBeNull();

      await pressRow('wrong_address');
      expect(screen.queryByText('Report sent')).toBeNull();
      expect(screen.queryByText('Dispatch sees it.')).toBeNull();

      await pressSendReport();
      expect(screen.getByText('Report sent')).toBeTruthy();
      expect(screen.getByText('Dispatch sees it.')).toBeTruthy();
    });

    it('shows the Greek sent title and body naming συντονισμός after a successful send', async () => {
      await i18n.changeLanguage('el');
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      await pressRow('wrong_address');
      expect(screen.queryByText('Η αναφορά στάλθηκε')).toBeNull();
      expect(screen.queryByText('Τη βλέπει ο συντονισμός.')).toBeNull();

      await pressSendReport();
      expect(screen.getByText('Η αναφορά στάλθηκε')).toBeTruthy();
      expect(screen.getByText('Τη βλέπει ο συντονισμός.')).toBeTruthy();
    });

    it('does not show the thanks after only picking a reason, while pending, or after a failed send (reasons list stays)', async () => {
      const deferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        deferred.promise,
      );

      render(<ReportIssue {...defaultProps} />);

      // After picking only: no thanks.
      await pressRow('no_signal');
      expect(screen.queryByText('Report sent')).toBeNull();
      expect(screen.queryByText('Dispatch sees it.')).toBeNull();

      // While pending: no thanks, reasons remain.
      await pressSendReport();
      expect(screen.queryByText('Report sent')).toBeNull();
      expect(screen.queryByText('Dispatch sees it.')).toBeNull();
      expect(screen.getByText('No signal or GPS')).toBeTruthy();

      // After rejection: no thanks, reasons list stays on screen.
      await act(async () => {
        deferred.reject(new Error('Network down'));
      });
      expect(screen.queryByText('Report sent')).toBeNull();
      expect(screen.queryByText('Dispatch sees it.')).toBeNull();
      expect(screen.getByText('Wrong address')).toBeTruthy();
      expect(screen.getByText('No signal or GPS')).toBeTruthy();
      expect(screen.getByText('Already handed to the customer')).toBeTruthy();
    });
  });

  describe('Row 228 review M2, M3, N3: Radio group, radio state, and keyboard taps', () => {
    const allFiveKeys = [
      'wrong_address',
      'no_signal',
      'order_handed',
      'food_not_ready',
      'other',
    ] as const;

    // Reads each reason row through its radio accessibility role and checks its checked state and dot icon.
    const expectCheckedRadioRow = (expectedKey: string | null) => {
      const radioRows = screen.getAllByRole('radio');
      expect(radioRows).toHaveLength(allFiveKeys.length);

      for (const key of allFiveKeys) {
        const label = i18n.t(`translations:${key}`);
        const row = screen.getByRole('radio', { name: label });
        const shouldBeChecked = key === expectedKey;

        expect(row.props.accessibilityRole).toBe('radio');
        expect(row.props.accessibilityState?.checked).toBe(shouldBeChecked);

        // Verify the visual radio dot also reflects the selected state.
        const icon = row.findByType(Icon);
        expect(icon.props.icon).toBe(
          shouldBeChecked ? RadioButtonIcon : CircleIcon,
        );
      }
    };

    it('marks every reason row with accessibilityRole="radio" and moves accessibilityState.checked and the radio dot with the pick (M2)', async () => {
      render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderWithFoodReady } }}
        />,
      );

      // Before any pick: all 5 rows are unchecked radios with empty circles.
      expectCheckedRadioRow(null);

      // Picking Wrong address marks only that row checked.
      await pressRow('wrong_address');
      expectCheckedRadioRow('wrong_address');

      // Picking Already handed to the customer moves the check and filled dot there.
      await pressRow('order_handed');
      expectCheckedRadioRow('order_handed');

      // Picking Other moves the check and filled dot to Other.
      await pressRow('other');
      expectCheckedRadioRow('other');
    });

    it('marks the reason FlatList with accessibilityRole="radiogroup" (N3)', () => {
      render(<ReportIssue {...defaultProps} />);

      const list = screen.UNSAFE_getByType(FlatList);
      expect(list.props.accessibilityRole).toBe('radiogroup');
    });

    it('sets keyboardShouldPersistTaps="handled" on the reason FlatList so tapping another row works with the keyboard open (M3)', () => {
      render(<ReportIssue {...defaultProps} />);

      const list = screen.UNSAFE_getByType(FlatList);
      expect(list.props.keyboardShouldPersistTaps).toBe('handled');
    });
  });

  describe('Row 228 review N2: Call dispatch button on the sent screen', () => {
    it('calls useJobContact(false) so the screen reads cached dispatch contact without starting a polling timer', () => {
      render(<ReportIssue {...defaultProps} />);

      expect(useJobContact).toHaveBeenCalledWith(false);
    });

    it('shows Call dispatch after a successful send when a dispatch number is set and opens tel:<number> on press (en & el)', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      // English with dispatch phone
      (useJobContact as jest.Mock).mockReturnValue({
        data: { dispatchPhoneNumber: '+302421011111' },
      });
      await i18n.changeLanguage('en');

      const { unmount } = render(<ReportIssue {...defaultProps} />);

      // Not shown before sending or after only picking a reason.
      expect(screen.queryByText('Call dispatch')).toBeNull();
      await pressRow('wrong_address');
      expect(screen.queryByText('Call dispatch')).toBeNull();

      // After send: button appears and dials the co-op's dispatch number.
      await pressSendReport();
      const enCallButton = screen.getByText('Call dispatch');
      expect(enCallButton).toBeTruthy();

      await act(async () => {
        fireEvent.press(enCallButton);
        jest.runOnlyPendingTimers();
      });
      expect(Linking.openURL).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).toHaveBeenCalledWith('tel:+302421011111');

      unmount();
      jest.clearAllMocks();

      // Greek with another dispatch phone
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });
      (useJobContact as jest.Mock).mockReturnValue({
        data: { dispatchPhoneNumber: '+302421099999' },
      });
      await i18n.changeLanguage('el');

      render(<ReportIssue {...defaultProps} />);
      await pressRow('no_signal');
      await pressSendReport();

      const elCallButton = screen.getByText('Κλήση στον συντονισμό');
      expect(elCallButton).toBeTruthy();

      await act(async () => {
        fireEvent.press(elCallButton);
        jest.runOnlyPendingTimers();
      });
      expect(Linking.openURL).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).toHaveBeenCalledWith('tel:+302421099999');
    });

    it('hides Call dispatch and promises no call in the sent body when dispatchPhoneNumber is null (en & el)', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });
      (useJobContact as jest.Mock).mockReturnValue({
        data: { dispatchPhoneNumber: null },
      });

      // English
      await i18n.changeLanguage('en');
      const { unmount } = render(<ReportIssue {...defaultProps} />);
      await pressRow('wrong_address');
      await pressSendReport();

      expect(
        screen.queryByText(i18n.t('translations:call_dispatch')),
      ).toBeNull();
      expect(Linking.openURL).not.toHaveBeenCalled();
      const enBody = screen.getByText(
        i18n.t('translations:report_issue_sent_body'),
      );
      expect(enBody.props.children).toBe('Dispatch sees it.');
      expect(String(enBody.props.children)).not.toMatch(/call/i);

      unmount();

      // Greek
      await i18n.changeLanguage('el');
      render(<ReportIssue {...defaultProps} />);
      await pressRow('wrong_address');
      await pressSendReport();

      expect(
        screen.queryByText(i18n.t('translations:call_dispatch')),
      ).toBeNull();
      expect(Linking.openURL).not.toHaveBeenCalled();
      const elBody = screen.getByText(
        i18n.t('translations:report_issue_sent_body'),
      );
      expect(elBody.props.children).toBe('Τη βλέπει ο συντονισμός.');
      expect(String(elBody.props.children)).not.toMatch(/καλέστε/i);
    });

    it('hides Call dispatch and promises no call in the sent body when useJobContact has no answer at all (en & el)', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });
      (useJobContact as jest.Mock).mockReturnValue({
        data: undefined,
      });

      // English
      await i18n.changeLanguage('en');
      const { unmount } = render(<ReportIssue {...defaultProps} />);
      await pressRow('order_handed');
      await pressSendReport();

      expect(
        screen.queryByText(i18n.t('translations:call_dispatch')),
      ).toBeNull();
      const enBody = screen.getByText(
        i18n.t('translations:report_issue_sent_body'),
      );
      expect(String(enBody.props.children)).not.toMatch(/call/i);

      unmount();

      // Greek
      await i18n.changeLanguage('el');
      render(<ReportIssue {...defaultProps} />);
      await pressRow('order_handed');
      await pressSendReport();

      expect(
        screen.queryByText(i18n.t('translations:call_dispatch')),
      ).toBeNull();
      const elBody = screen.getByText(
        i18n.t('translations:report_issue_sent_body'),
      );
      expect(String(elBody.props.children)).not.toMatch(/καλέστε/i);
    });

    it('does not crash when Linking.openURL rejects on Call dispatch press', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });
      (useJobContact as jest.Mock).mockReturnValue({
        data: { dispatchPhoneNumber: '+302421011111' },
      });
      openURLSpy.mockRejectedValueOnce(new Error('Dialer unavailable'));

      render(<ReportIssue {...defaultProps} />);
      await pressRow('wrong_address');
      await pressSendReport();

      await act(async () => {
        fireEvent.press(screen.getByText('Call dispatch'));
        jest.runOnlyPendingTimers();
      });

      expect(Linking.openURL).toHaveBeenCalledWith('tel:+302421011111');
      expect(screen.getByText('Report sent')).toBeTruthy();
    });
  });

  describe('Row 228 review N1: One word for dispatch across the ReportIssue flow (en & el)', () => {
    it('uses "συντονισμός" and never "συνεταιρισμός" across every Greek string in the ReportIssue flow', () => {
      expect(elTranslations.report_note_placeholder).toBe(
        'Τι έγινε; Το διαβάζει ο συντονισμός.',
      );
      expect(elTranslations.report_failed_body).toBe(
        'Η αναφορά δεν έφτασε στον συντονισμό. Ελέγξτε το σήμα σας και δοκιμάστε ξανά.',
      );
      expect(elTranslations.report_refused_body).toBe(
        'Ο συντονισμός δεν μπόρεσε να δεχτεί αυτή την αναφορά (η παραγγελία μπορεί να μην είναι πια δική σας). Καλέστε τον συντονισμό.',
      );
      expect(elTranslations.report_issue_sent_body).toBe(
        'Τη βλέπει ο συντονισμός.',
      );

      const allGreekFlowStrings = [
        elTranslations.report_issue,
        elTranslations.wrong_address,
        elTranslations.no_signal,
        elTranslations.order_handed,
        elTranslations.food_not_ready,
        elTranslations.other,
        elTranslations.report_note_placeholder,
        elTranslations.report_send,
        elTranslations.report_failed_title,
        elTranslations.report_failed_body,
        elTranslations.report_refused_body,
        elTranslations.report_issue_sent_title,
        elTranslations.report_issue_sent_body,
        elTranslations.call_dispatch,
        elTranslations.report_sent_back,
      ];

      for (const text of allGreekFlowStrings) {
        expect(text).not.toMatch(/συνεταιρισμ/i);
      }

      const greekReaderStrings = [
        elTranslations.report_note_placeholder,
        elTranslations.report_failed_body,
        elTranslations.report_refused_body,
        elTranslations.report_issue_sent_body,
        elTranslations.call_dispatch,
      ];

      for (const text of greekReaderStrings) {
        expect(text).toMatch(/συντονισμ/i);
      }
    });

    it('uses "dispatch" and never "co-op" across English strings in the ReportIssue flow', () => {
      expect(enTranslations.report_note_placeholder).toBe(
        'What happened? Dispatch reads this.',
      );
      expect(enTranslations.report_failed_body).toBe(
        'The report could not reach dispatch. Check your signal and try again.',
      );
      expect(enTranslations.report_refused_body).toBe(
        'Dispatch could not accept this report (the delivery may no longer be yours). Call dispatch instead.',
      );
      expect(enTranslations.report_issue_sent_body).toBe('Dispatch sees it.');

      const allEnglishFlowStrings = [
        enTranslations.report_issue,
        enTranslations.wrong_address,
        enTranslations.no_signal,
        enTranslations.order_handed,
        enTranslations.food_not_ready,
        enTranslations.other,
        enTranslations.report_note_placeholder,
        enTranslations.report_send,
        enTranslations.report_failed_title,
        enTranslations.report_failed_body,
        enTranslations.report_refused_body,
        enTranslations.report_issue_sent_title,
        enTranslations.report_issue_sent_body,
        enTranslations.call_dispatch,
        enTranslations.report_sent_back,
      ];

      for (const text of allEnglishFlowStrings) {
        expect(text).not.toMatch(/co-op/i);
      }

      const englishReaderStrings = [
        enTranslations.report_note_placeholder,
        enTranslations.report_failed_body,
        enTranslations.report_refused_body,
        enTranslations.report_issue_sent_body,
        enTranslations.call_dispatch,
      ];

      for (const text of englishReaderStrings) {
        expect(text).toMatch(/dispatch/i);
      }
    });
  });

  describe('Marked ready, but not ready option (spec 0033, AC-9, decision 23.16)', () => {
    it('lists Marked ready, but not ready only when order.foodReadyAt is set, and omits it when missing or null', () => {
      // Case 1: foodReadyAt missing/undefined
      const { unmount } = render(<ReportIssue {...defaultProps} />);
      expect(
        screen.queryByText(i18n.t('translations:food_not_ready')),
      ).toBeNull();
      unmount();

      // Case 2: foodReadyAt is null
      const orderNull = { ...mockOrder, foodReadyAt: null };
      const { unmount: unmountNull } = render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderNull } }}
        />,
      );
      expect(
        screen.queryByText(i18n.t('translations:food_not_ready')),
      ).toBeNull();
      unmountNull();

      // Case 3: foodReadyAt is set
      render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderWithFoodReady } }}
        />,
      );
      expect(
        screen.getByText(i18n.t('translations:food_not_ready')),
      ).toBeTruthy();
    });

    it('sends FOOD_NOT_READY on Send report and shows the sent view on resolution', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(
        <ReportIssue
          {...defaultProps}
          route={{ params: { order: orderWithFoodReady } }}
        />,
      );

      await pressRow('food_not_ready');
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      await pressSendReport();

      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.FoodNotReady,
        note: undefined,
      });
      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_body')),
      ).toBeTruthy();
    });
  });

  describe('Sent view lifecycle, retry, locking, and Back button (decision 66.11)', () => {
    it('shows the sent view and Back button ONLY after reportIssue resolves and hides the reason rows', async () => {
      const deferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        deferred.promise,
      );

      render(<ReportIssue {...defaultProps} />);

      expect(
        screen.queryByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:report_sent_back')),
      ).toBeNull();

      // Pick a row and press Send report to start the request.
      await pressRow('wrong_address');
      await pressSendReport();

      // While pending, sent view is still NOT shown and rows remain.
      expect(
        screen.queryByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:report_sent_back')),
      ).toBeNull();
      expect(
        screen.getByText(i18n.t('translations:wrong_address')),
      ).toBeTruthy();

      // Resolve reportIssue.
      await act(async () => {
        deferred.resolve({ data: {} });
      });

      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_body')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:report_sent_back')),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:wrong_address')),
      ).toBeNull();
    });

    it('when reportIssue rejects, alerts with failure title and body, keeps rows, and unlocks for retry', async () => {
      const deferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        deferred.promise,
      );

      render(<ReportIssue {...defaultProps} />);

      await pressRow('wrong_address');
      await pressSendReport();

      await act(async () => {
        deferred.reject(new Error('Network disconnected'));
      });

      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_failed_title'),
        i18n.t('translations:report_failed_body'),
      );

      // Sent view does NOT appear and rows stay on screen.
      expect(
        screen.queryByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:report_sent_back')),
      ).toBeNull();
      expect(
        screen.getByText(i18n.t('translations:wrong_address')),
      ).toBeTruthy();
      expect(screen.getByText(i18n.t('translations:no_signal'))).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:order_handed')),
      ).toBeTruthy();

      // Screen is unlocked: picking another reason and pressing Send report retries.
      const retryDeferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        retryDeferred.promise,
      );

      await pressRow('no_signal');
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);

      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(2);
      expect(services.orderService.reportIssue).toHaveBeenLastCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.NoSignal,
        note: undefined,
      });

      await act(async () => {
        retryDeferred.resolve({ data: {} });
      });
      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeTruthy();
    });

    it('does not send a second report when Send report or another row is tapped while pending', async () => {
      const deferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        deferred.promise,
      );

      render(<ReportIssue {...defaultProps} />);

      await pressRow('wrong_address');
      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);

      // While sending, Send button is disabled and shows a loading spinner.
      expect(getSendButton().props.disabled).toBe(true);
      expect(getSendButton().props.isLoading).toBe(true);

      // Attempt pressing Send report again and tapping another row while in flight.
      await act(async () => {
        fireEvent.press(getSendButton());
        jest.runOnlyPendingTimers();
      });
      await pressRow('no_signal');

      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);

      await act(async () => {
        deferred.resolve({ data: {} });
      });
    });

    it('calls navigation.goBack when "Back to the delivery" is pressed', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      await pressRow('wrong_address');
      await pressSendReport();

      const backToDeliveryButton = screen.getByText(
        i18n.t('translations:report_sent_back'),
      );
      expect(backToDeliveryButton).toBeTruthy();

      await act(async () => {
        fireEvent.press(backToDeliveryButton);
        jest.runOnlyPendingTimers();
      });
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });
  });

  describe('Report issue offers Other, with a note (decision 66.16)', () => {
    it('renders all four default reason rows: wrong address, no signal, order handed, and other', () => {
      render(<ReportIssue {...defaultProps} />);

      expect(
        screen.getByText(i18n.t('translations:wrong_address')),
      ).toBeTruthy();
      expect(screen.getByText(i18n.t('translations:no_signal'))).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:order_handed')),
      ).toBeTruthy();
      expect(screen.getByText(i18n.t('translations:other'))).toBeTruthy();
    });

    it('tapping Other does NOT send anything and opens the note field on the same screen', async () => {
      render(<ReportIssue {...defaultProps} />);

      expect(
        screen.queryByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        ),
      ).toBeNull();

      await pressRow('other');

      expect(services.orderService.reportIssue).not.toHaveBeenCalled();
      expect(
        screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        ),
      ).toBeTruthy();
      expect(screen.getByText(i18n.t('translations:other'))).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:wrong_address')),
      ).toBeTruthy();
    });

    it('limits the note field to 500 characters and updates the visible "n/500" counter', async () => {
      render(<ReportIssue {...defaultProps} />);

      await pressRow('other');

      const input = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      expect(input.props.maxLength).toBe(500);
      expect(screen.getByText('0/500')).toBeTruthy();

      await act(async () => {
        fireEvent.changeText(input, 'Customer not at home');
      });
      expect(screen.getByText('20/500')).toBeTruthy();

      const maxNote = 'A'.repeat(500);
      await act(async () => {
        fireEvent.changeText(input, maxNote);
      });
      expect(screen.getByText('500/500')).toBeTruthy();
    });

    it('disables Send report when Other note is empty or whitespace only, and enables it with real text', async () => {
      render(<ReportIssue {...defaultProps} />);

      await pressRow('other');

      const input = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );

      // 1. Initially empty
      expect(getSendButton().props.disabled).toBe(true);
      await pressSendReport();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      // 2. Spaces only
      await act(async () => {
        fireEvent.changeText(input, '    ');
      });
      expect(getSendButton().props.disabled).toBe(true);
      await pressSendReport();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      // 3. Tabs only
      await act(async () => {
        fireEvent.changeText(input, '\t\t');
      });
      expect(getSendButton().props.disabled).toBe(true);
      await pressSendReport();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      // 4. Newlines only
      await act(async () => {
        fireEvent.changeText(input, '\n\n\r\n');
      });
      expect(getSendButton().props.disabled).toBe(true);
      await pressSendReport();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      // 5. Mixed whitespace
      await act(async () => {
        fireEvent.changeText(input, '  \t \n  ');
      });
      expect(getSendButton().props.disabled).toBe(true);
      await pressSendReport();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();

      // 6. Real text enables Send report
      await act(async () => {
        fireEvent.changeText(input, 'Access code was rejected');
      });
      expect(getSendButton().props.disabled).toBe(false);

      // 7. Erasing back to spaces disables it again
      await act(async () => {
        fireEvent.changeText(input, '  ');
      });
      expect(getSendButton().props.disabled).toBe(true);
      await pressSendReport();
      expect(services.orderService.reportIssue).not.toHaveBeenCalled();
    });

    it('trims the note and sends reason: OTHER with the trimmed note', async () => {
      (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportIssue {...defaultProps} />);

      await pressRow('other');

      const input = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      await act(async () => {
        fireEvent.changeText(
          input,
          '   Customer changed delivery instructions to rear gate \n  ',
        );
      });

      await pressSendReport();

      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.Other,
        note: 'Customer changed delivery instructions to rear gate',
      });
      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeTruthy();
    });

    it('prevents duplicate sends when Send report is pressed multiple times while pending via Other', async () => {
      const deferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        deferred.promise,
      );

      render(<ReportIssue {...defaultProps} />);

      await pressRow('other');

      const input = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      await act(async () => {
        fireEvent.changeText(input, 'Intercom broken');
      });

      await pressSendReport();
      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
      expect(getSendButton().props.disabled).toBe(true);
      expect(getSendButton().props.isLoading).toBe(true);

      await act(async () => {
        fireEvent.press(getSendButton());
        jest.runOnlyPendingTimers();
      });
      await pressRow('wrong_address');

      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);

      await act(async () => {
        deferred.resolve({ data: {} });
        jest.runOnlyPendingTimers();
      });
      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeTruthy();
    });

    it('on failed send via Other, shows failure alert, preserves note, does not show sent view, and unlocks for retry', async () => {
      const deferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        deferred.promise,
      );

      render(<ReportIssue {...defaultProps} />);

      await pressRow('other');

      const input = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      await act(async () => {
        fireEvent.changeText(input, 'Road was closed for parade');
      });

      await pressSendReport();

      await act(async () => {
        deferred.reject(new Error('Connection lost'));
      });

      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_failed_title'),
        i18n.t('translations:report_failed_body'),
      );

      expect(
        screen.queryByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:report_sent_back')),
      ).toBeNull();

      expect(
        screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        ),
      ).toBeTruthy();
      expect(input.props.value).toBe('Road was closed for parade');

      const retryDeferred = createDeferred();
      (services.orderService.reportIssue as jest.Mock).mockReturnValue(
        retryDeferred.promise,
      );

      await pressSendReport();

      expect(services.orderService.reportIssue).toHaveBeenCalledTimes(2);
      expect(services.orderService.reportIssue).toHaveBeenLastCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.Other,
        note: 'Road was closed for parade',
      });

      await act(async () => {
        retryDeferred.resolve({ data: {} });
      });
      expect(
        screen.getByText(i18n.t('translations:report_issue_sent_title')),
      ).toBeTruthy();
    });
  });

  describe('Review rulings & Decision 66.17 (rows wait, refused vs failed, failure log)', () => {
    describe('Decision 66.17: a typed note disables the other rows', () => {
      it('while the note has non-blank text, tapping other reason rows does not change the pick and sends nothing without the note', async () => {
        (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
          data: {},
        });

        render(
          <ReportIssue
            {...defaultProps}
            route={{ params: { order: orderWithFoodReady } }}
          />,
        );

        await pressRow('other');

        const input = screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        );
        await act(async () => {
          fireEvent.changeText(
            input,
            'Customer requested delivery at back entrance',
          );
        });

        // Tapping any other row must not change the pick or send anything.
        await pressRow('wrong_address');
        await pressRow('no_signal');
        await pressRow('order_handed');
        await pressRow('food_not_ready');

        expect(services.orderService.reportIssue).not.toHaveBeenCalled();
        expect(
          screen.queryByText(i18n.t('translations:report_issue_sent_title')),
        ).toBeNull();
        // Note input stays open with the typed text intact.
        expect(
          screen.getByPlaceholderText(
            i18n.t('translations:report_note_placeholder'),
          ),
        ).toBeTruthy();
        expect(input.props.value).toBe(
          'Customer requested delivery at back entrance',
        );

        // Pressing Send report still sends Other with the note, never the tapped row.
        await pressSendReport();
        expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
        expect(services.orderService.reportIssue).toHaveBeenCalledWith({
          id: 'test-order-456',
          reason: DeliveryIssueReason.Other,
          note: 'Customer requested delivery at back entrance',
        });
      });

      it('with an empty or blank note, tapping another row changes the pick (without sending yet) and Send report sends that reason', async () => {
        (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
          data: {},
        });

        // 1. Empty note
        const { unmount } = render(<ReportIssue {...defaultProps} />);

        await pressRow('other');
        await pressRow('wrong_address');

        // Picking does not send yet and closes the note field.
        expect(services.orderService.reportIssue).not.toHaveBeenCalled();
        expect(
          screen.queryByPlaceholderText(
            i18n.t('translations:report_note_placeholder'),
          ),
        ).toBeNull();

        await pressSendReport();
        expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
        expect(services.orderService.reportIssue).toHaveBeenCalledWith({
          id: 'test-order-456',
          reason: DeliveryIssueReason.WrongAddress,
          note: undefined,
        });

        unmount();
        jest.clearAllMocks();

        // 2. Whitespace-only note
        render(<ReportIssue {...defaultProps} />);

        await pressRow('other');
        const input = screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        );
        await act(async () => {
          fireEvent.changeText(input, '   \t\n   ');
        });

        await pressRow('no_signal');
        expect(services.orderService.reportIssue).not.toHaveBeenCalled();

        await pressSendReport();
        expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
        expect(services.orderService.reportIssue).toHaveBeenCalledWith({
          id: 'test-order-456',
          reason: DeliveryIssueReason.NoSignal,
          note: undefined,
        });
      });

      it('clearing a typed note re-enables the other rows so tapping one changes the pick', async () => {
        (services.orderService.reportIssue as jest.Mock).mockResolvedValue({
          data: {},
        });

        render(<ReportIssue {...defaultProps} />);

        await pressRow('other');

        const input = screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        );

        // Type note -> other rows are disabled.
        await act(async () => {
          fireEvent.changeText(input, 'Intercom broken');
        });
        await pressRow('order_handed');
        expect(
          screen.getByPlaceholderText(
            i18n.t('translations:report_note_placeholder'),
          ),
        ).toBeTruthy();

        // Clear the note -> other rows become clickable again.
        await act(async () => {
          fireEvent.changeText(input, '');
        });

        await pressRow('order_handed');
        expect(services.orderService.reportIssue).not.toHaveBeenCalled();

        await pressSendReport();
        expect(services.orderService.reportIssue).toHaveBeenCalledTimes(1);
        expect(services.orderService.reportIssue).toHaveBeenCalledWith({
          id: 'test-order-456',
          reason: DeliveryIssueReason.OrderHanded,
          note: undefined,
        });
      });
    });

    describe('Decision 66.17, refused: alert body differentiates server response from network failure', () => {
      it('when reportIssue rejects with an axios error that has a response (e.g. 404), alert body is report_refused_body, no sent view, and note stays', async () => {
        const axiosError404 = new axios.AxiosError(
          'Request failed with status code 404',
          'ERR_BAD_REQUEST',
          undefined,
          undefined,
          {
            status: 404,
            statusText: 'Not Found',
            data: { message: 'Delivery not found or no longer assigned' },
            headers: {},
            config: {} as any,
          },
        );

        (services.orderService.reportIssue as jest.Mock).mockRejectedValue(
          axiosError404,
        );

        render(<ReportIssue {...defaultProps} />);

        await pressRow('other');

        const input = screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        );
        await act(async () => {
          fireEvent.changeText(input, 'Building security denied entry');
        });

        await pressSendReport();

        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith(
          i18n.t('translations:report_failed_title'),
          i18n.t('translations:report_refused_body'),
        );
        expect(
          screen.queryByText(i18n.t('translations:report_issue_sent_title')),
        ).toBeNull();
        expect(
          screen.getByPlaceholderText(
            i18n.t('translations:report_note_placeholder'),
          ),
        ).toBeTruthy();
        expect(input.props.value).toBe('Building security denied entry');
      });

      it('when reportIssue rejects with an axios error with no response (network error), alert body is report_failed_body, no sent view, and note stays', async () => {
        const networkError = new axios.AxiosError(
          'Network Error',
          'ERR_NETWORK',
          undefined,
          undefined,
          undefined,
        );

        (services.orderService.reportIssue as jest.Mock).mockRejectedValue(
          networkError,
        );

        render(<ReportIssue {...defaultProps} />);

        await pressRow('other');

        const input = screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        );
        await act(async () => {
          fireEvent.changeText(input, 'Elevator out of order');
        });

        await pressSendReport();

        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith(
          i18n.t('translations:report_failed_title'),
          i18n.t('translations:report_failed_body'),
        );
        expect(
          screen.queryByText(i18n.t('translations:report_issue_sent_title')),
        ).toBeNull();
        expect(
          screen.getByPlaceholderText(
            i18n.t('translations:report_note_placeholder'),
          ),
        ).toBeTruthy();
        expect(input.props.value).toBe('Elevator out of order');
      });

      it('when reportIssue rejects with a plain Error (no response), alert body is report_failed_body', async () => {
        (services.orderService.reportIssue as jest.Mock).mockRejectedValue(
          new Error('Connection dropped'),
        );

        render(<ReportIssue {...defaultProps} />);

        await pressRow('wrong_address');
        await pressSendReport();

        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith(
          i18n.t('translations:report_failed_title'),
          i18n.t('translations:report_failed_body'),
        );
      });
    });

    describe('Failure log does not print the whole error object (Nit & review ruling)', () => {
      it('prints only the error message and never the whole error object', async () => {
        const sensitiveError = new Error(
          'Sensitive socket error with auth key',
        );
        (services.orderService.reportIssue as jest.Mock).mockRejectedValue(
          sensitiveError,
        );

        render(<ReportIssue {...defaultProps} />);

        await pressRow('wrong_address');
        await pressSendReport();

        expect(consoleLogSpy).toHaveBeenCalledWith(
          'Could not send the report',
          'Sensitive socket error with auth key',
        );
        expect(consoleLogSpy).not.toHaveBeenCalledWith(
          'Could not send the report',
          sensitiveError,
        );
      });

      it('prints only the axios error message and never the axios error object with request config', async () => {
        const axiosError = new axios.AxiosError(
          'Request failed with status code 500',
          'ERR_BAD_RESPONSE',
          {
            headers: { Authorization: 'Bearer sensitive-courier-token-xyz' },
          } as any,
        );
        (services.orderService.reportIssue as jest.Mock).mockRejectedValue(
          axiosError,
        );

        render(<ReportIssue {...defaultProps} />);

        await pressRow('wrong_address');
        await pressSendReport();

        expect(consoleLogSpy).toHaveBeenCalledWith(
          'Could not send the report',
          'Request failed with status code 500',
        );
        expect(consoleLogSpy).not.toHaveBeenCalledWith(
          'Could not send the report',
          axiosError,
        );
      });
    });
  });

  describe('Keyboard padding on Android as well as iOS (row 114)', () => {
    const originalOS = Platform.OS;

    afterEach(() => {
      Platform.OS = originalOS;
    });

    it('uses behavior "padding" on KeyboardAvoidingView on Android as well as iOS', () => {
      try {
        Platform.OS = 'android';
        const androidRender = render(<ReportIssue {...defaultProps} />);
        const androidKav = androidRender.UNSAFE_getByType(KeyboardAvoidingView);
        expect(androidKav.props.behavior).toBe('padding');
        androidRender.unmount();

        Platform.OS = 'ios';
        const iosRender = render(<ReportIssue {...defaultProps} />);
        const iosKav = iosRender.UNSAFE_getByType(KeyboardAvoidingView);
        expect(iosKav.props.behavior).toBe('padding');
        iosRender.unmount();
      } finally {
        Platform.OS = originalOS;
      }
    });
  });
});
