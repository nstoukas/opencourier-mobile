import React from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  KeyboardEvent,
  KeyboardEventListener,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { AxiosError } from 'axios';
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
  within,
} from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { ReportProduct } from './ReportProduct';
import { services } from '@app/services/service';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { Order } from '@app/types/types';

// Mock services so orderService.reportProduct can be controlled in tests.
jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      reportProduct: jest.fn(),
    },
  },
}));

function createDeferred<T = any>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: any) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('ReportProduct screen (spec 0032, row 234)', () => {
  let alertSpy: jest.SpyInstance;
  let consoleLogSpy: jest.SpyInstance;

  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  const sampleOrder: Order = {
    id: 'del-prod-101',
    orderItems: [
      { name: 'Pork Gyros Pita', quantity: 2 },
      { name: 'Greek Salad', quantity: 1 },
      { name: 'Coca Cola 330ml', quantity: 1 },
    ],
  } as unknown as Order;

  const buildProps = (order: Order = sampleOrder): any => ({
    navigation: mockNavigation,
    route: {
      params: {
        order,
      },
    },
  });

  const getSendButton = () =>
    screen.UNSAFE_getByProps({
      title: i18n.t('translations:report_send'),
    });

  // Presses a chip by its visible label and flushes TouchableOpacity's press timer inside act().
  const pressChip = async (label: string) => {
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: label }));
      jest.runOnlyPendingTimers();
    });
  };

  // Picks a kind and item so tests for sending/errors start from a valid chosen state.
  const pickKindAndItem = async (
    kindLabel: string = i18n.t('translations:report_product_wrong'),
    itemLabel: string = 'Pork Gyros Pita',
  ) => {
    await pressChip(kindLabel);
    await pressChip(itemLabel);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Fake timers keep TouchableOpacity's press animations inside act().
    jest.useFakeTimers();
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
    alertSpy.mockRestore();
    consoleLogSpy.mockRestore();
  });

  describe('Header and navigation', () => {
    it('renders the screen title and back button', () => {
      render(<ReportProduct {...buildProps()} />);

      expect(
        screen.getByText(i18n.t('translations:report_product')),
      ).toBeTruthy();

      const backButton = screen.UNSAFE_getByType(BackNavButton);
      expect(backButton).toBeTruthy();

      act(() => {
        fireEvent.press(backButton);
        jest.runOnlyPendingTimers();
      });
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });
  });

  describe('Item listing, initial empty selection, and radio accessibility (row 234)', () => {
    it('lists kind and item chips as radios inside two radiogroups with nothing checked and Send disabled', async () => {
      render(<ReportProduct {...buildProps()} />);

      // Both chip rows are radiogroups (filter to host View nodes since UNSAFE_getAllByProps
      // matches both the View wrapper and its underlying host element).
      const radioGroups = screen
        .UNSAFE_getAllByProps({ accessibilityRole: 'radiogroup' })
        .filter(node => typeof node.type === 'string');
      expect(radioGroups).toHaveLength(2);
      expect(within(radioGroups[0]).getAllByRole('radio')).toHaveLength(2);
      expect(within(radioGroups[1]).getAllByRole('radio')).toHaveLength(4);

      // Kind chips are radios and neither is checked at open.
      const wrongRadio = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_wrong'),
      });
      const missingRadio = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_missing'),
      });
      expect(wrongRadio.props.accessibilityState).toEqual({ checked: false });
      expect(missingRadio.props.accessibilityState).toEqual({ checked: false });

      // Item chips plus Something else are radios and none is checked at open.
      const firstItemRadio = screen.getByRole('radio', {
        name: 'Pork Gyros Pita',
      });
      const secondItemRadio = screen.getByRole('radio', {
        name: 'Greek Salad',
      });
      const thirdItemRadio = screen.getByRole('radio', {
        name: 'Coca Cola 330ml',
      });
      const somethingElseRadio = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_something_else'),
      });
      expect(firstItemRadio.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(secondItemRadio.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(thirdItemRadio.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(somethingElseRadio.props.accessibilityState).toEqual({
        checked: false,
      });

      // Send button is disabled until both a kind and an item are picked.
      expect(getSendButton().props.disabled).toBe(true);
      await act(async () => {
        fireEvent.press(getSendButton());
        jest.runOnlyPendingTimers();
      });
      expect(services.orderService.reportProduct).not.toHaveBeenCalled();
    });

    it('keeps taps through the keyboard on the ScrollView (keyboardShouldPersistTaps="handled")', () => {
      render(<ReportProduct {...buildProps()} />);

      const scrollView = screen.UNSAFE_getByType(ScrollView);
      expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled');
    });

    it('leaves Something else unchecked and Send disabled when order has no items', () => {
      const orderWithoutItems = {
        ...sampleOrder,
        orderItems: [],
      } as unknown as Order;

      render(<ReportProduct {...buildProps(orderWithoutItems)} />);

      const somethingElseRadio = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_something_else'),
      });
      expect(somethingElseRadio.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(getSendButton().props.disabled).toBe(true);
    });

    it('handles orderItems being undefined gracefully with nothing checked', () => {
      const orderUndefinedItems = {
        id: 'del-no-items',
        orderItems: undefined,
      } as unknown as Order;

      render(<ReportProduct {...buildProps(orderUndefinedItems)} />);

      const somethingElseRadio = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_something_else'),
      });
      expect(somethingElseRadio.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(getSendButton().props.disabled).toBe(true);
    });

    it('opens with only Something else unchecked and does not crash when orderItems is absent or null', () => {
      // 1. orderItems completely absent from order object
      const orderWithoutItems = {
        id: 'del-absent-items',
      } as unknown as Order;

      const { unmount } = render(
        <ReportProduct {...buildProps(orderWithoutItems)} />,
      );

      const somethingElseChip = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_something_else'),
      });
      expect(somethingElseChip.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(screen.queryByText('Pork Gyros Pita')).toBeNull();
      expect(getSendButton().props.disabled).toBe(true);

      unmount();

      // 2. orderItems explicitly null
      const orderWithNullItems = {
        id: 'del-null-items',
        orderItems: null,
      } as unknown as Order;

      render(<ReportProduct {...buildProps(orderWithNullItems)} />);

      const somethingElseChipNull = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_something_else'),
      });
      expect(somethingElseChipNull.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(screen.queryByText('Pork Gyros Pita')).toBeNull();
      expect(getSendButton().props.disabled).toBe(true);
      expect(screen.queryByText(/NaN/)).toBeNull();
      expect(screen.queryByText(/02/)).toBeNull();
    });

    it('draws without crashing when orderItems is an empty object {} (row 159)', () => {
      const orderWithObjectItems = {
        id: 'del-object-items',
        orderItems: {},
      } as unknown as Order;

      render(<ReportProduct {...buildProps(orderWithObjectItems)} />);

      const somethingElseChip = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_something_else'),
      });
      expect(somethingElseChip.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(getSendButton().props.disabled).toBe(true);
      expect(screen.queryByText(/NaN/)).toBeNull();
      expect(screen.queryByText(/02/)).toBeNull();
    });

    it('draws without crashing with a mixed list of orderItems and starts with nothing checked (row 159, row 234)', () => {
      const mixedItems = [
        null,
        123,
        'junk-string',
        { price: 15 },
        { name: '' },
        { name: '   ' },
        { name: 'Pork Gyros', quantity: '2', size: 'Large' },
        { name: 'Cola Zero', quantity: '2', kind: 'DRINK', size: 5 },
        { name: 'French Fries', quantity: 'x', kind: 'SIDE' },
        { name: 'Salad', quantity: -1, kind: 'FOOD' },
      ];

      const orderWithMixedItems = {
        id: 'del-mixed-items',
        orderItems: mixedItems,
      } as unknown as Order;

      render(<ReportProduct {...buildProps(orderWithMixedItems)} />);

      // Only items with valid names appear as radio chips, and none start checked.
      const firstItemChip = screen.getByRole('radio', { name: 'Pork Gyros' });
      expect(firstItemChip.props.accessibilityState).toEqual({
        checked: false,
      });
      expect(screen.getByRole('radio', { name: 'Cola Zero' })).toBeTruthy();
      expect(screen.getByRole('radio', { name: 'French Fries' })).toBeTruthy();
      expect(screen.getByRole('radio', { name: 'Salad' })).toBeTruthy();

      // Invalid entries did not create chips.
      expect(screen.queryByText('junk-string')).toBeNull();
      expect(screen.queryByRole('radio', { name: '' })).toBeNull();

      // No NaN and no 02.
      expect(screen.queryByText(/NaN/)).toBeNull();
      expect(screen.queryByText(/02/)).toBeNull();
    });
  });

  describe('Kind and item switching', () => {
    it('allows toggling between Wrong item and Missing item with checked state following the pick', async () => {
      render(<ReportProduct {...buildProps()} />);

      const wrongRadio = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_wrong'),
      });
      const missingRadio = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_missing'),
      });

      await pressChip(i18n.t('translations:report_product_missing'));
      expect(missingRadio.props.accessibilityState).toEqual({ checked: true });
      expect(wrongRadio.props.accessibilityState).toEqual({ checked: false });

      await pressChip(i18n.t('translations:report_product_wrong'));
      expect(wrongRadio.props.accessibilityState).toEqual({ checked: true });
      expect(missingRadio.props.accessibilityState).toEqual({ checked: false });
    });

    it('allows selecting an item and switching to another item or Something else', async () => {
      render(<ReportProduct {...buildProps()} />);

      const firstItem = screen.getByRole('radio', { name: 'Pork Gyros Pita' });
      const secondItem = screen.getByRole('radio', { name: 'Greek Salad' });
      const somethingElse = screen.getByRole('radio', {
        name: i18n.t('translations:report_product_something_else'),
      });

      // Pick Greek Salad.
      await pressChip('Greek Salad');
      expect(secondItem.props.accessibilityState).toEqual({ checked: true });
      expect(firstItem.props.accessibilityState).toEqual({ checked: false });

      // Switch to Something else.
      await pressChip(i18n.t('translations:report_product_something_else'));
      expect(somethingElse.props.accessibilityState).toEqual({ checked: true });
      expect(secondItem.props.accessibilityState).toEqual({ checked: false });
    });
  });

  describe('Validation and Send button state (row 234)', () => {
    it('keeps Send disabled when only a kind is chosen, and enables it once an item is also chosen', async () => {
      render(<ReportProduct {...buildProps()} />);

      // Pick kind only -> Send stays disabled.
      await pressChip(i18n.t('translations:report_product_missing'));
      expect(getSendButton().props.disabled).toBe(true);

      await act(async () => {
        fireEvent.press(getSendButton());
        jest.runOnlyPendingTimers();
      });
      expect(services.orderService.reportProduct).not.toHaveBeenCalled();

      // Now pick an item -> Send becomes enabled.
      await pressChip('Greek Salad');
      expect(getSendButton().props.disabled).toBe(false);
    });

    it('keeps Send disabled when only an item is chosen, and enables it once a kind is also chosen', async () => {
      render(<ReportProduct {...buildProps()} />);

      // Pick item only -> Send stays disabled.
      await pressChip('Greek Salad');
      expect(getSendButton().props.disabled).toBe(true);

      await act(async () => {
        fireEvent.press(getSendButton());
        jest.runOnlyPendingTimers();
      });
      expect(services.orderService.reportProduct).not.toHaveBeenCalled();

      // Now pick a kind -> Send becomes enabled.
      await pressChip(i18n.t('translations:report_product_wrong'));
      expect(getSendButton().props.disabled).toBe(false);
    });

    it('requires a kind and a non-empty note when Something else is selected', async () => {
      render(<ReportProduct {...buildProps()} />);

      const noteInput = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );

      // Select Something else and type a note, without picking a kind yet -> still disabled.
      await pressChip(i18n.t('translations:report_product_something_else'));
      await act(async () => {
        fireEvent.changeText(
          noteInput,
          'Customer received wrong brand of drink',
        );
      });
      expect(getSendButton().props.disabled).toBe(true);

      // Pick a kind -> now enabled because note has real text.
      await pressChip(i18n.t('translations:report_product_wrong'));
      expect(getSendButton().props.disabled).toBe(false);

      // Whitespace only -> disabled.
      await act(async () => {
        fireEvent.changeText(noteInput, '     ');
      });
      expect(getSendButton().props.disabled).toBe(true);

      // Real text -> enabled.
      await act(async () => {
        fireEvent.changeText(
          noteInput,
          'Customer received wrong brand of drink',
        );
      });
      expect(getSendButton().props.disabled).toBe(false);

      // Clearing note back -> disabled.
      await act(async () => {
        fireEvent.changeText(noteInput, '');
      });
      expect(getSendButton().props.disabled).toBe(true);
    });

    it('keeps Send button enabled when a kind and a named item are selected, even with no note', async () => {
      render(<ReportProduct {...buildProps()} />);

      await pickKindAndItem();

      const noteInput = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );

      // Kind and named item picked, note empty -> enabled.
      expect(getSendButton().props.disabled).toBe(false);

      // Typing whitespace into note keeps it enabled.
      await act(async () => {
        fireEvent.changeText(noteInput, '   ');
      });
      expect(getSendButton().props.disabled).toBe(false);
    });
  });

  describe('Chosen line visibility while typing (row 234)', () => {
    it('shows "<kind> · <item>" above the note only while focused, shows only the picked half when partial, and hides it on blur', async () => {
      render(<ReportProduct {...buildProps()} />);

      const noteInput = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      const wrongLabel = i18n.t('translations:report_product_wrong');
      const somethingElseLabel = i18n.t(
        'translations:report_product_something_else',
      );

      // Focused with nothing picked yet: no chosen line, no stray dot.
      act(() => {
        fireEvent(noteInput, 'focus');
      });
      expect(screen.queryByText(/·/)).toBeNull();

      // Pick kind only while focused: shows only the kind (two matches: chip + chosen line), no dot.
      await pressChip(wrongLabel);
      expect(screen.getAllByText(wrongLabel)).toHaveLength(2);
      expect(screen.queryByText(/·/)).toBeNull();

      // Pick an item while focused: shows "<kind> · <item>".
      await pressChip('Greek Salad');
      expect(screen.getByText(`${wrongLabel} · Greek Salad`)).toBeTruthy();

      // Switch to Something else while focused: updates live to "<kind> · Something else".
      await pressChip(somethingElseLabel);
      expect(
        screen.getByText(`${wrongLabel} · ${somethingElseLabel}`),
      ).toBeTruthy();
      expect(screen.queryByText(`${wrongLabel} · Greek Salad`)).toBeNull();

      // Blur hides the chosen line.
      act(() => {
        fireEvent(noteInput, 'blur');
      });
      expect(
        screen.queryByText(`${wrongLabel} · ${somethingElseLabel}`),
      ).toBeNull();
    });

    it('does not show the chosen line before the note receives focus', async () => {
      render(<ReportProduct {...buildProps()} />);

      const missingLabel = i18n.t('translations:report_product_missing');
      await pickKindAndItem(missingLabel, 'Greek Salad');

      expect(screen.queryByText(`${missingLabel} · Greek Salad`)).toBeNull();
    });

    it('hides the chosen line when keyboardDidHide fires even without blur (row 234 review)', async () => {
      let hideHandler: KeyboardEventListener | undefined;
      const keyboardSpy = jest
        .spyOn(Keyboard, 'addListener')
        .mockImplementation((eventName, handler) => {
          if (eventName === 'keyboardDidHide') {
            hideHandler = handler;
          }
          return { remove: jest.fn() } as any;
        });

      try {
        render(<ReportProduct {...buildProps()} />);

        const wrongLabel = i18n.t('translations:report_product_wrong');
        await pickKindAndItem(wrongLabel, 'Greek Salad');

        const noteInput = screen.getByPlaceholderText(
          i18n.t('translations:report_note_placeholder'),
        );
        act(() => {
          fireEvent(noteInput, 'focus');
        });
        expect(screen.getByText(`${wrongLabel} · Greek Salad`)).toBeTruthy();

        // Android back gesture closes the keyboard without blurring the input.
        expect(hideHandler).toBeDefined();
        act(() => {
          hideHandler?.({} as KeyboardEvent);
        });
        expect(screen.queryByText(`${wrongLabel} · Greek Salad`)).toBeNull();
      } finally {
        keyboardSpy.mockRestore();
      }
    });
  });

  describe('Sending product report (Happy path)', () => {
    it('sends the exact tapped kind and item (WRONG_ITEM + first item) with undefined note when note is empty', async () => {
      (services.orderService.reportProduct as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportProduct {...buildProps()} />);

      await pickKindAndItem(
        i18n.t('translations:report_product_wrong'),
        'Pork Gyros Pita',
      );

      await act(async () => {
        fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        jest.runOnlyPendingTimers();
      });

      expect(services.orderService.reportProduct).toHaveBeenCalledTimes(1);
      expect(services.orderService.reportProduct).toHaveBeenCalledWith({
        id: 'del-prod-101',
        kind: 'WRONG_ITEM',
        itemName: 'Pork Gyros Pita',
        note: undefined,
      });

      // Row 237: says the report was sent and who sees it, with the translated back button (no hard coded OK).
      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_issue_sent_title'),
        i18n.t('translations:report_issue_sent_body'),
        [
          expect.objectContaining({
            text: i18n.t('translations:report_sent_back'),
            onPress: expect.any(Function),
          }),
        ],
      );
      expect(alertSpy.mock.calls[0][0]).toBe('Report sent');
      expect(alertSpy.mock.calls[0][1]).toBe('Dispatch sees it.');
      expect(alertSpy.mock.calls[0][2][0].text).toBe('Back to the delivery');
      expect(alertSpy.mock.calls[0][2][0].text).not.toBe('OK');

      // Pressing Back to the delivery navigates back
      const okAction = alertSpy.mock.calls[0][2][0];
      act(() => {
        okAction.onPress();
      });
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('shows the Greek sent alert with who sees it and the Greek back button (row 237)', async () => {
      (services.orderService.reportProduct as jest.Mock).mockResolvedValue({
        data: {},
      });
      await act(async () => {
        await i18n.changeLanguage('el');
      });

      try {
        render(<ReportProduct {...buildProps()} />);

        // Row 234: Send stays disabled until a kind and an item are chosen.
        await pickKindAndItem(
          i18n.t('translations:report_product_wrong'),
          'Pork Gyros Pita',
        );

        await act(async () => {
          fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        });

        expect(alertSpy).toHaveBeenCalledWith(
          'Η αναφορά στάλθηκε',
          'Τη βλέπει ο συντονισμός.',
          [
            expect.objectContaining({
              text: 'Πίσω στην παράδοση',
              onPress: expect.any(Function),
            }),
          ],
        );
      } finally {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it('sends MISSING_ITEM with the second item and trimmed note (no default WRONG_ITEM or first item)', async () => {
      (services.orderService.reportProduct as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportProduct {...buildProps()} />);

      await pickKindAndItem(
        i18n.t('translations:report_product_missing'),
        'Greek Salad',
      );

      // Type note with leading/trailing spaces.
      const noteInput = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      await act(async () => {
        fireEvent.changeText(noteInput, '   The salad was missing from bag   ');
      });

      await act(async () => {
        fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        jest.runOnlyPendingTimers();
      });

      expect(services.orderService.reportProduct).toHaveBeenCalledWith({
        id: 'del-prod-101',
        kind: 'MISSING_ITEM',
        itemName: 'Greek Salad',
        note: 'The salad was missing from bag',
      });
      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_issue_sent_title'),
        i18n.t('translations:report_issue_sent_body'),
        expect.any(Array),
      );
    });

    it('sends report with undefined itemName when Something else is selected with kind and note', async () => {
      (services.orderService.reportProduct as jest.Mock).mockResolvedValue({
        data: {},
      });

      render(<ReportProduct {...buildProps()} />);

      await pickKindAndItem(
        i18n.t('translations:report_product_wrong'),
        i18n.t('translations:report_product_something_else'),
      );

      const noteInput = screen.getByPlaceholderText(
        i18n.t('translations:report_note_placeholder'),
      );
      await act(async () => {
        fireEvent.changeText(noteInput, 'Extra tzatziki sauce was omitted');
      });

      await act(async () => {
        fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        jest.runOnlyPendingTimers();
      });

      expect(services.orderService.reportProduct).toHaveBeenCalledWith({
        id: 'del-prod-101',
        kind: 'WRONG_ITEM',
        itemName: undefined,
        note: 'Extra tzatziki sauce was omitted',
      });
      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_issue_sent_title'),
        i18n.t('translations:report_issue_sent_body'),
        expect.any(Array),
      );
    });
  });

  describe('In-flight state and duplicate submissions', () => {
    it('disables button and prevents duplicate submissions while request is in flight', async () => {
      const deferred = createDeferred();
      (services.orderService.reportProduct as jest.Mock).mockReturnValue(
        deferred.promise,
      );

      render(<ReportProduct {...buildProps()} />);
      await pickKindAndItem();

      // First tap.
      await act(async () => {
        fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        jest.runOnlyPendingTimers();
      });

      expect(services.orderService.reportProduct).toHaveBeenCalledTimes(1);
      expect(getSendButton().props.disabled).toBe(true);
      expect(getSendButton().props.isLoading).toBe(true);

      // Attempt second tap while in-flight.
      await act(async () => {
        fireEvent.press(getSendButton());
        jest.runOnlyPendingTimers();
      });
      expect(services.orderService.reportProduct).toHaveBeenCalledTimes(1);

      // Resolve the promise.
      await act(async () => {
        deferred.resolve({ data: {} });
      });

      expect(alertSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Error handling (Failure cases)', () => {
    it('shows refused alert body when server refuses with HTTP error response', async () => {
      const axiosRefusedError = new AxiosError('Conflict');
      axiosRefusedError.response = {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: {} as any,
        data: { message: 'Status conflict' },
      };

      (services.orderService.reportProduct as jest.Mock).mockRejectedValue(
        axiosRefusedError,
      );

      render(<ReportProduct {...buildProps()} />);
      await pickKindAndItem();

      await act(async () => {
        fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        jest.runOnlyPendingTimers();
      });

      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_failed_title'),
        i18n.t('translations:report_product_refused_body'),
      );
      // Rider stays on the screen so they know what happened.
      expect(mockNavigation.goBack).not.toHaveBeenCalled();
      // Button re-enabled after failure.
      expect(getSendButton().props.disabled).toBe(false);
    });

    it('shows network failure alert body when network fails without response', async () => {
      const networkError = new AxiosError('Network error');
      // No response property simulates no network / timeout.

      (services.orderService.reportProduct as jest.Mock).mockRejectedValue(
        networkError,
      );

      render(<ReportProduct {...buildProps()} />);
      await pickKindAndItem();

      await act(async () => {
        fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        jest.runOnlyPendingTimers();
      });

      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_failed_title'),
        i18n.t('translations:report_failed_body'),
      );
      expect(mockNavigation.goBack).not.toHaveBeenCalled();
      expect(getSendButton().props.disabled).toBe(false);
    });

    it('shows network failure alert body on generic non-Axios error', async () => {
      (services.orderService.reportProduct as jest.Mock).mockRejectedValue(
        new Error('Unexpected exception'),
      );

      render(<ReportProduct {...buildProps()} />);
      await pickKindAndItem();

      await act(async () => {
        fireEvent.press(screen.getByText(i18n.t('translations:report_send')));
        jest.runOnlyPendingTimers();
      });

      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:report_failed_title'),
        i18n.t('translations:report_failed_body'),
      );
      expect(mockNavigation.goBack).not.toHaveBeenCalled();
      expect(getSendButton().props.disabled).toBe(false);
    });
  });

  describe('Keyboard padding on Android as well as iOS (row 114)', () => {
    const originalOS = Platform.OS;

    afterEach(() => {
      Platform.OS = originalOS;
    });

    it('uses behavior "padding" on KeyboardAvoidingView on Android as well as iOS', () => {
      try {
        // Test Android behavior.
        Platform.OS = 'android';
        const androidRender = render(<ReportProduct {...buildProps()} />);
        const androidKav = androidRender.UNSAFE_getByType(KeyboardAvoidingView);
        expect(androidKav.props.behavior).toBe('padding');
        androidRender.unmount();

        // Test iOS behavior.
        Platform.OS = 'ios';
        const iosRender = render(<ReportProduct {...buildProps()} />);
        const iosKav = iosRender.UNSAFE_getByType(KeyboardAvoidingView);
        expect(iosKav.props.behavior).toBe('padding');
        iosRender.unmount();
      } finally {
        Platform.OS = originalOS;
      }
    });
  });

  // Spec 0082 (AC-7, row 306): unselected choice chips take a 2 px edge in the input colour (#8f8d88).
  describe('choice chip outline edges (spec 0082, AC-7)', () => {
    it('gives unselected problem-kind and product choice chips a 2 px input (#8f8d88) edge', () => {
      render(<ReportProduct {...buildProps()} />);

      const chipLabels = [
        i18n.t('translations:report_product_wrong'),
        i18n.t('translations:report_product_missing'),
        'Pork Gyros Pita',
        'Greek Salad',
        i18n.t('translations:report_product_something_else'),
      ];

      for (const label of chipLabels) {
        const chip = screen.getByRole('radio', { name: label });
        const flatStyle = StyleSheet.flatten(chip.props.style);
        expect(flatStyle.borderWidth).toBe(2);
        expect(flatStyle.borderColor).toBe('#8f8d88');
      }
    });

    it('keeps a 2 px edge on a chosen chip and switches its colour to foreground (#393938)', async () => {
      render(<ReportProduct {...buildProps()} />);

      const wrongLabel = i18n.t('translations:report_product_wrong');
      const missingLabel = i18n.t('translations:report_product_missing');
      await pressChip(wrongLabel);

      const chosenStyle = StyleSheet.flatten(
        screen.getByRole('radio', { name: wrongLabel }).props.style,
      );
      expect(chosenStyle.borderWidth).toBe(2);
      expect(chosenStyle.borderColor).toBe('#393938');

      // The other choice stays at the 2 px input edge.
      const unselectedStyle = StyleSheet.flatten(
        screen.getByRole('radio', { name: missingLabel }).props.style,
      );
      expect(unselectedStyle.borderWidth).toBe(2);
      expect(unselectedStyle.borderColor).toBe('#8f8d88');
    });
  });
});
