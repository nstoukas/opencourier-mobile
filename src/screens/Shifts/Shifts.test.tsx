import React from 'react';
import { ActivityIndicator, RefreshControl, ScrollView } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import i18n from '@app/localization/i18n';
import { useShifts } from '@app/hooks/useShifts';
import * as dialog from '@app/services/dialog';
import { actOnBooking, bookShift } from '@app/services/shifts/shiftsApi';
import type {
  MyShiftBooking,
  ShiftOccurrence,
} from '@app/services/shifts/shiftsApi';
import { space } from '@app/styles/theme';
import { setAppLocale } from '@app/utilities/locale';
import { ShiftsScreen } from './Shifts';

// The screen asks whether it is in front (the drawer keeps it mounted), as Home does.
let mockIsFocused = true;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => mockIsFocused,
}));

jest.mock('@app/hooks/useShifts', () => ({
  useShifts: jest.fn(),
}));

jest.mock('@app/services/shifts/shiftsApi', () => ({
  bookShift: jest.fn(),
  actOnBooking: jest.fn(),
}));

// Spec 0027 (AC-10), in the new design (spec 0092): the rider's shifts and the next 14 days, one day at a time,
// with the actions each state allows. The server's clock here says Monday 2 November 2026, 10:00 UTC.
const SERVER_NOW = Date.parse('2026-11-02T10:00:00.000Z');
const nbsp = '\u00a0';
describe('ShiftsScreen (spec 0027, AC-10)', () => {
  let queryClient: QueryClient;
  let dialogSpy: jest.SpyInstance;
  let refetch: jest.Mock;
  const navigation = { goBack: jest.fn() } as any;

  const mine = (overrides: Partial<MyShiftBooking> = {}): MyShiftBooking => ({
    id: 'mine-1',
    shiftSlotId: 'slot-fri',
    date: '2026-11-06',
    startsAt: '2026-11-06T17:00:00.000Z',
    endsAt: '2026-11-06T21:00:00.000Z',
    startTime: '19:00',
    endTime: '23:00',
    swapOfferedAt: null,
    dropUntil: '2026-11-06T05:00:00.000Z',
    dropUntilText: '07:00 today',
    slotRemoved: false,
    ...overrides,
  });

  const occurrence = (
    shiftSlotId: string,
    date: string,
    overrides: Partial<ShiftOccurrence> = {},
  ): ShiftOccurrence => ({
    shiftSlotId,
    date,
    startsAt: `${date}T17:00:00.000Z`,
    endsAt: `${date}T21:00:00.000Z`,
    startTime: '19:00',
    endTime: '23:00',
    riderCap: 3,
    placesTaken: 0,
    myBookingId: null,
    openSwap: null,
    ...overrides,
  });

  // What the hook answers. `data` is left out by passing `data: undefined`.
  const answer = (over: Record<string, unknown>) =>
    (useShifts as jest.Mock).mockReturnValue({
      data: undefined,
      isError: false,
      shiftsOff: false,
      refetch,
      ...over,
    });
  const show = (
    myBookings: MyShiftBooking[],
    occurrences: ShiftOccurrence[],
    over: Record<string, unknown> = {},
  ) =>
    answer({
      data: {
        serverNow: '',
        myBookings,
        occurrences,
        clockOffsetMs: SERVER_NOW - Date.now(),
      },
      ...over,
    });

  const screenTree = () => (
    <QueryClientProvider client={queryClient}>
      <ShiftsScreen navigation={navigation} route={{} as any} />
    </QueryClientProvider>
  );
  const renderScreen = () => render(screenTree());

  const pick = (date: string) =>
    fireEvent.press(screen.getByTestId(`shift-day-${date}`));
  const selected = (date: string) =>
    screen.getByTestId(`shift-day-${date}`).props.accessibilityState.selected;
  // The question the app's dialog was asked to put.
  const asked = () => dialogSpy.mock.calls[0][0] as dialog.Dialog;
  const disabled = () =>
    screen
      .getAllByRole('button')
      .filter(button =>
        /^(Book|Drop|Offer swap|Take shift), /.test(
          button.props.accessibilityLabel ?? '',
        ),
      )
      .map(button => !!button.props.accessibilityState?.disabled);

  const row = (testID: string) => within(screen.getByTestId(testID));

  const refusal = (status: number, message?: string, code?: string) => {
    const error = new AxiosError('refused');
    error.response = {
      status,
      statusText: '',
      headers: {},
      config: {} as any,
      data:
        message || code
          ? { result: [{ code, message, statusCode: status }] }
          : {},
    };
    return error;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFocused = true;
    queryClient = new QueryClient({
      // gcTime Infinity schedules no garbage collection timer, so Jest can exit when the file is done.
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    refetch = jest.fn(() => Promise.resolve());
    (bookShift as jest.Mock).mockResolvedValue({ id: 'new' });
    (actOnBooking as jest.Mock).mockResolvedValue({ id: 'mine-1' });
  });

  afterEach(() => {
    dialogSpy.mockRestore();
    queryClient.clear();
  });

  it('has a Back button that goes back to More (spec 0088, AC-10)', () => {
    show([], []);
    renderScreen();
    fireEvent.press(screen.getByLabelText('Back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("shows the two parts, the rider's shifts first, by date in words", () => {
    show([mine()], [occurrence('slot-sat', '2026-11-07')]);
    renderScreen();
    const headings = screen
      .getAllByRole('header')
      .map(header => header.props.children);
    expect(headings).toEqual(['Shifts', 'Your shifts', 'Next 14 days']);
    const r = row('my-shift-mine-1');
    expect(r.getByText(`Friday 6 Nov, 19:00${nbsp}–${nbsp}23:00`)).toBeTruthy();
    expect(r.getByText(/You can drop it until .*07:00/)).toBeTruthy();
  });

  it('puts the offline records between the two parts (spec 0049)', () => {
    show([mine()], [], {
      data: {
        serverNow: '',
        myBookings: [mine()],
        occurrences: [],
        clockOffsetMs: SERVER_NOW - Date.now(),
        offlineRecords: [{ id: 'e1', sentence: 'S.', noEffect: 'N.' }],
      },
    });
    renderScreen();
    expect(
      screen.getAllByRole('header').map(header => header.props.children),
    ).toEqual([
      'Shifts',
      'Your shifts',
      'Recorded on your shifts',
      'Next 14 days',
    ]);
  });

  it('polls only while in front: passes its own focus to useShifts (row 78 review)', () => {
    show([], []);
    const { rerender } = renderScreen();
    expect(useShifts).toHaveBeenLastCalledWith(true);
    mockIsFocused = false;
    rerender(screenTree());
    expect(useShifts).toHaveBeenLastCalledWith(false);
    expect(useShifts).not.toHaveBeenCalledWith(undefined);
  });

  it('shows the empty sentences when there is nothing', () => {
    show([], []);
    renderScreen();
    expect(screen.getByText('No shifts booked.')).toBeTruthy();
    expect(screen.getByText('No shifts on the schedule.')).toBeTruthy();
  });

  describe('actions per state', () => {
    it('a booked shift: Drop and Offer swap, no Withdraw', () => {
      show([mine()], []);
      renderScreen();
      const r = row('my-shift-mine-1');
      expect(r.getByText('Drop')).toBeTruthy();
      expect(r.getByText('Offer swap')).toBeTruthy();
      expect(r.getByText('Booked')).toBeTruthy();
      expect(r.queryByText('Withdraw swap')).toBeNull();
    });

    it('an offered shift: Drop and Withdraw swap, and the offered sentence', () => {
      show([mine({ swapOfferedAt: '2026-11-02T00:00:00.000Z' })], []);
      renderScreen();
      const r = row('my-shift-mine-1');
      expect(r.getByText('Drop')).toBeTruthy();
      expect(r.getByText('Withdraw swap')).toBeTruthy();
      expect(r.queryByText('Offer swap')).toBeNull();
      expect(
        r.getByText('Offered as a swap. Another rider can take it.'),
      ).toBeTruthy();
    });

    it("a removed slot's booking: Drop only, no Offer swap", () => {
      show([mine({ slotRemoved: true })], []);
      renderScreen();
      const r = row('my-shift-mine-1');
      expect(r.getByText('Drop')).toBeTruthy();
      expect(r.queryByText('Offer swap')).toBeNull();
    });

    it("a removed slot's offered booking can still be withdrawn", () => {
      show(
        [
          mine({
            slotRemoved: true,
            swapOfferedAt: '2026-11-02T00:00:00.000Z',
          }),
        ],
        [],
      );
      renderScreen();
      expect(row('my-shift-mine-1').getByText('Withdraw swap')).toBeTruthy();
    });

    it('an occurrence the rider booked: "Booked", no button', () => {
      show(
        [],
        [occurrence('slot-fri', '2026-11-06', { myBookingId: 'mine-1' })],
      );
      renderScreen();
      pick('2026-11-06');
      const r = row('occurrence-slot-fri-2026-11-06');
      expect(r.getByText('Booked')).toBeTruthy();
      expect(r.queryByText('Book')).toBeNull();
      expect(r.queryByText('Take shift')).toBeNull();
    });

    it('an occurrence the rider booked shows no Take shift even with an open swap on it', () => {
      show(
        [],
        [
          occurrence('slot-fri', '2026-11-06', {
            myBookingId: 'mine-1',
            openSwap: { bookingId: 'swap-9' },
          }),
        ],
      );
      renderScreen();
      pick('2026-11-06');
      expect(
        row('occurrence-slot-fri-2026-11-06').queryByText('Take shift'),
      ).toBeNull();
    });

    it('an open swap: Take shift (even when full)', () => {
      show(
        [],
        [
          occurrence('slot-fri', '2026-11-06', {
            placesTaken: 3,
            openSwap: { bookingId: 'swap-9' },
          }),
        ],
      );
      renderScreen();
      const r = row('occurrence-slot-fri-2026-11-06');
      expect(r.getByText('Take shift')).toBeTruthy();
      expect(r.queryByText('Book')).toBeNull();
    });

    it('a free occurrence: Book', () => {
      show([], [occurrence('slot-fri', '2026-11-06', { placesTaken: 1 })]);
      renderScreen();
      const r = row('occurrence-slot-fri-2026-11-06');
      expect(r.getByText('Book')).toBeTruthy();
      expect(r.getByText('2 places left')).toBeTruthy();
    });

    it('a full occurrence: "Full" and no button', () => {
      show([], [occurrence('slot-fri', '2026-11-06', { placesTaken: 3 })]);
      renderScreen();
      pick('2026-11-06');
      const r = row('occurrence-slot-fri-2026-11-06');
      expect(r.getByText('Full')).toBeTruthy();
      expect(r.queryByText('Book')).toBeNull();
      expect(r.queryByText('Take shift')).toBeNull();
    });

    it('a lowered cap below the places taken still reads Full', () => {
      show(
        [],
        [occurrence('slot-fri', '2026-11-06', { riderCap: 2, placesTaken: 3 })],
      );
      renderScreen();
      pick('2026-11-06');
      expect(
        row('occurrence-slot-fri-2026-11-06').getByText('Full'),
      ).toBeTruthy();
    });
  });

  it('counts places per occurrence only: "1 place left" and "2 places left" (i18next v3 plurals)', () => {
    show(
      [],
      [
        occurrence('slot-a', '2026-11-06', { riderCap: 3, placesTaken: 2 }),
        occurrence('slot-b', '2026-11-06', { riderCap: 3, placesTaken: 1 }),
      ],
    );
    renderScreen();
    expect(
      row('occurrence-slot-a-2026-11-06').getByText('1 place left'),
    ).toBeTruthy();
    expect(
      row('occurrence-slot-b-2026-11-06').getByText('2 places left'),
    ).toBeTruthy();
    expect(i18n.t('translations:shift_places_left', { count: 1 })).toBe(
      '1 place left',
    );
    expect(i18n.t('translations:shift_places_left', { count: 5 })).toBe(
      '5 places left',
    );
  });

  describe('each action calls its route', () => {
    it('Book calls bookShift with the slot and the date', async () => {
      show([], [occurrence('slot-fri', '2026-11-13')]);
      renderScreen();
      fireEvent.press(row('occurrence-slot-fri-2026-11-13').getByText('Book'));
      await waitFor(() =>
        expect(bookShift).toHaveBeenCalledWith('slot-fri', '2026-11-13'),
      );
      expect(actOnBooking).not.toHaveBeenCalled();
    });

    it("Take shift calls take on the open swap's booking id", async () => {
      show(
        [],
        [
          occurrence('slot-fri', '2026-11-06', {
            openSwap: { bookingId: 'swap-9' },
          }),
        ],
      );
      renderScreen();
      fireEvent.press(screen.getByText('Take shift'));
      await waitFor(() =>
        expect(actOnBooking).toHaveBeenCalledWith('swap-9', 'take'),
      );
    });

    it('Offer swap calls swap', async () => {
      show([mine()], []);
      renderScreen();
      fireEvent.press(screen.getByText('Offer swap'));
      await waitFor(() =>
        expect(actOnBooking).toHaveBeenCalledWith('mine-1', 'swap'),
      );
    });

    it('Withdraw swap calls swap/withdraw', async () => {
      show([mine({ swapOfferedAt: '2026-11-02T00:00:00.000Z' })], []);
      renderScreen();
      fireEvent.press(screen.getByText('Withdraw swap'));
      await waitFor(() =>
        expect(actOnBooking).toHaveBeenCalledWith('mine-1', 'swap/withdraw'),
      );
    });

    it('reads the schedule again after a change', async () => {
      const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
      show([mine()], []);
      renderScreen();
      fireEvent.press(screen.getByText('Offer swap'));
      await waitFor(() =>
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['shifts'] }),
      );
    });
  });

  describe('Drop asks first', () => {
    it('pressing Drop shows the confirm and calls nothing yet', () => {
      show([mine()], []);
      renderScreen();
      fireEvent.press(screen.getByText('Drop'));
      expect(dialogSpy).toHaveBeenCalledTimes(1);
      expect(asked().title).toBe('Drop this shift?');
      expect(asked().body).toBe(
        `Friday 6 Nov, 19:00${nbsp}–${nbsp}23:00. Its place goes back on the schedule.`,
      );
      expect(actOnBooking).not.toHaveBeenCalled();
    });

    it('Cancel calls nothing; the Drop button in the confirm calls drop', async () => {
      show([mine()], []);
      renderScreen();
      fireEvent.press(screen.getByText('Drop'));
      const buttons = asked().buttons!;
      const cancel = buttons.find(button => button.tone === 'cancel')!;
      const confirm = buttons.find(button => button.tone === 'destructive')!;
      expect(confirm.text).toBe('Drop');
      act(() => cancel.onPress?.());
      expect(actOnBooking).not.toHaveBeenCalled();
      act(() => confirm.onPress?.());
      await waitFor(() =>
        expect(actOnBooking).toHaveBeenCalledWith('mine-1', 'drop'),
      );
    });
  });

  describe("refusals show the server's sentence", () => {
    it.each([
      'This swap was just taken.',
      'This shift just filled up.',
      'This shift can no longer be dropped. You could drop it until 07:00 today; you can still offer it as a swap.',
    ])('%s', async sentence => {
      (actOnBooking as jest.Mock).mockRejectedValue(refusal(409, sentence));
      (bookShift as jest.Mock).mockRejectedValue(refusal(409, sentence));
      show([mine()], [occurrence('slot-fri', '2026-11-13')]);
      renderScreen();
      fireEvent.press(screen.getByText('Book'));
      expect(await screen.findByTestId('shift-message')).toBeTruthy();
      expect(row('shift-message').getByText(sentence)).toBeTruthy();
      // Under the header, outside what scrolls, so it is in view wherever the page was.
      expect(row('shifts-screen').queryByTestId('shift-message')).toBeNull();
    });

    it('a 404 sentence shows too', async () => {
      (actOnBooking as jest.Mock).mockRejectedValue(
        refusal(404, 'No open swap here.'),
      );
      show(
        [],
        [
          occurrence('slot-fri', '2026-11-06', {
            openSwap: { bookingId: 'swap-9' },
          }),
        ],
      );
      renderScreen();
      fireEvent.press(screen.getByText('Take shift'));
      expect(await screen.findByText('No open swap here.')).toBeTruthy();
    });

    it("no answer from the server shows the app's own sentence", async () => {
      (actOnBooking as jest.Mock).mockRejectedValue(
        new AxiosError('Network Error'),
      );
      show([mine()], []);
      renderScreen();
      fireEvent.press(screen.getByText('Offer swap'));
      expect(
        await screen.findByText(
          "Couldn't reach the co-op. Try again when you have signal.",
        ),
      ).toBeTruthy();
    });
  });

  // Spec 0092.
  describe('the strip and the chosen day (AC-3)', () => {
    it("has the 14 days from the server's today", () => {
      show([], [occurrence('slot-fri', '2026-11-06')]);
      renderScreen();
      expect(screen.getByTestId('shift-day-2026-11-02')).toBeTruthy();
      expect(screen.getByTestId('shift-day-2026-11-15')).toBeTruthy();
      expect(screen.queryByTestId('shift-day-2026-11-01')).toBeNull();
      expect(screen.queryByTestId('shift-day-2026-11-16')).toBeNull();
    });

    it('first chooses the first day with something to book or take, and shows that day alone', () => {
      show(
        [],
        [
          occurrence('slot-a', '2026-11-04', { placesTaken: 3 }),
          occurrence('slot-b', '2026-11-06'),
          occurrence('slot-c', '2026-11-07'),
        ],
      );
      renderScreen();
      expect(selected('2026-11-06')).toBe(true);
      expect(screen.getByTestId('occurrence-slot-b-2026-11-06')).toBeTruthy();
      expect(screen.queryByTestId('occurrence-slot-c-2026-11-07')).toBeNull();
      expect(screen.getByLabelText('Friday 6 Nov, 1 shift')).toBeTruthy();
    });

    it('else today', () => {
      show([], [occurrence('slot-a', '2026-11-04', { placesTaken: 3 })]);
      renderScreen();
      expect(selected('2026-11-02')).toBe(true);
      expect(screen.getByText('No shifts on this day.')).toBeTruthy();
    });

    it('a day with no shift can be tapped and says so', () => {
      show([], [occurrence('slot-a', '2026-11-06')]);
      renderScreen();
      pick('2026-11-09');
      expect(selected('2026-11-09')).toBe(true);
      expect(screen.getByText('No shifts on this day.')).toBeTruthy();
      expect(screen.queryByText('Book')).toBeNull();
    });

    it('keeps the choice when the schedule is read again', () => {
      const list = [
        occurrence('slot-a', '2026-11-06'),
        occurrence('slot-b', '2026-11-07'),
      ];
      show([], list);
      const { rerender } = renderScreen();
      pick('2026-11-07');
      show([], list);
      rerender(screenTree());
      expect(selected('2026-11-07')).toBe(true);
    });

    it('does not move to another day when the only free shift of the first one fills', () => {
      show(
        [],
        [
          occurrence('slot-a', '2026-11-06'),
          occurrence('slot-b', '2026-11-07'),
        ],
      );
      const { rerender } = renderScreen();
      show(
        [],
        [
          occurrence('slot-a', '2026-11-06', { myBookingId: 'mine-1' }),
          occurrence('slot-b', '2026-11-07'),
        ],
      );
      rerender(screenTree());
      expect(selected('2026-11-06')).toBe(true);
    });

    it('falls back to the first choice when the chosen day has passed', () => {
      const later = [
        occurrence('slot-a', '2026-11-06'),
        occurrence('slot-b', '2026-11-09'),
      ];
      show([], later);
      const { rerender } = renderScreen();
      pick('2026-11-03');
      show([], later, {
        data: {
          serverNow: '',
          myBookings: [],
          occurrences: later,
          clockOffsetMs: SERVER_NOW + 5 * 86_400_000 - Date.now(),
        },
      });
      rerender(screenTree());
      expect(screen.queryByTestId('shift-day-2026-11-03')).toBeNull();
      expect(selected('2026-11-09')).toBe(true);
    });
  });

  describe('the chosen day (AC-4)', () => {
    it('"Offered for a swap" with Take shift comes before places left', () => {
      show(
        [],
        [
          occurrence('slot-fri', '2026-11-06', {
            placesTaken: 1,
            openSwap: { bookingId: 'swap-9' },
          }),
        ],
      );
      renderScreen();
      const r = row('occurrence-slot-fri-2026-11-06');
      expect(r.getByText('Offered for a swap')).toBeTruthy();
      expect(r.getByText('Take shift')).toBeTruthy();
      expect(r.queryByText('Book')).toBeNull();
    });

    it.each([
      ['has started', {}],
      ['had its slot removed', { slotRemoved: true }],
    ])(
      "the rider's own booking stands on its day when the shift %s and is not listed",
      (_name, over) => {
        show([mine(over)], [occurrence('slot-sat', '2026-11-07')]);
        renderScreen();
        pick('2026-11-06');
        const r = row('occurrence-slot-fri-2026-11-06');
        expect(r.getByText('Booked')).toBeTruthy();
        expect(screen.queryByText('No shifts on this day.')).toBeNull();
        expect(screen.getByLabelText('Friday 6 Nov, 1 shift')).toBeTruthy();
      },
    );

    it.each([
      ['a free one', {}],
      ['one offered for a swap', { openSwap: { bookingId: 'swap-9' } }],
    ])(
      'a saved schedule offers no button for a shift that has started: %s',
      (_name, over) => {
        show(
          [],
          [
            occurrence('slot-past', '2026-11-02', {
              startsAt: '2026-11-02T08:00:00.000Z',
              ...over,
            }),
          ],
        );
        renderScreen();
        expect(screen.queryByText('Book')).toBeNull();
        expect(screen.queryByText('Take shift')).toBeNull();
      },
    );

    it("a schedule with none at all says today's sentence, with no strip", () => {
      show([], []);
      renderScreen();
      expect(screen.getByText('No shifts on the schedule.')).toBeTruthy();
      expect(screen.queryByTestId('shift-days')).toBeNull();
      expect(screen.queryByText('No shifts on this day.')).toBeNull();
    });
  });

  describe('doing it (AC-5)', () => {
    // A request and a second read that the test answers itself.
    const held = () => {
      let resolve: (value?: unknown) => void = () => {};
      let reject: (error: unknown) => void = () => {};
      const promise = new Promise<any>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      return { promise, resolve, reject };
    };

    it('two quick taps on Book ask once', async () => {
      (bookShift as jest.Mock).mockReturnValue(held().promise);
      show([], [occurrence('slot-fri', '2026-11-06')]);
      renderScreen();
      const book = screen.getByText('Book');
      act(() => {
        fireEvent.press(book);
        fireEvent.press(book);
      });
      await act(async () => {});
      expect(bookShift).toHaveBeenCalledTimes(1);
    });

    it('all buttons are off, and the pressed one spins, until the schedule was read again', async () => {
      const request = held();
      const reread = held();
      (bookShift as jest.Mock).mockReturnValue(request.promise);
      jest
        .spyOn(queryClient, 'invalidateQueries')
        .mockReturnValue(reread.promise);
      show([mine()], [occurrence('slot-fri', '2026-11-13')]);
      renderScreen();
      expect(disabled()).toEqual([false, false, false]);

      fireEvent.press(screen.getByText('Book'));
      // The words give way to the spinner.
      await waitFor(() => expect(screen.queryByText('Book')).toBeNull());
      const spinners = () => screen.UNSAFE_queryAllByType(ActivityIndicator);
      expect(spinners()).toHaveLength(1);
      expect(
        row('occurrence-slot-fri-2026-11-13').UNSAFE_queryByType(
          ActivityIndicator,
        ),
      ).toBeTruthy();
      expect(disabled()).toEqual([true, true, true]);

      // Answered, but not read again yet.
      await act(async () => request.resolve({}));
      expect(disabled()).toEqual([true, true, true]);
      expect(spinners()).toHaveLength(1);

      await act(async () => reread.resolve());
      await waitFor(() => expect(disabled()).toEqual([false, false, false]));
      expect(spinners()).toHaveLength(0);

      // And it can be asked again.
      fireEvent.press(screen.getByText('Book'));
      await waitFor(() => expect(bookShift).toHaveBeenCalledTimes(2));
    });

    it('the refusal stays until the next try', async () => {
      (bookShift as jest.Mock).mockRejectedValueOnce(
        refusal(409, 'This shift just filled up.'),
      );
      show([], [occurrence('slot-fri', '2026-11-06')]);
      renderScreen();
      fireEvent.press(screen.getByText('Book'));
      expect(
        await screen.findByText('This shift just filled up.'),
      ).toBeTruthy();
      pick('2026-11-07');
      expect(screen.getByTestId('shift-message')).toBeTruthy();
      pick('2026-11-06');
      await waitFor(() => expect(screen.getByText('Book')).toBeTruthy());

      fireEvent.press(screen.getByText('Book'));
      expect(screen.queryByTestId('shift-message')).toBeNull();
      await waitFor(() => expect(bookShift).toHaveBeenCalledTimes(2));
    });
  });

  describe('reading it (AC-6)', () => {
    it('shows grey blocks at first', () => {
      answer({});
      renderScreen();
      expect(screen.getByTestId('loading-blocks')).toBeTruthy();
      expect(screen.queryByText(/No shifts/)).toBeNull();
    });

    it('a failed first read never says there are no shifts, and offers Try again', () => {
      answer({ isError: true });
      renderScreen();
      expect(screen.getByTestId('shifts-failed')).toBeTruthy();
      expect(screen.getByText('Could not reach the co-op')).toBeTruthy();
      expect(screen.queryByText(/No shifts/)).toBeNull();
      expect(screen.queryByText('Your shifts')).toBeNull();
      expect(screen.queryByTestId('loading-blocks')).toBeNull();
      fireEvent.press(screen.getByText('Try again'));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('a read that fails keeps the saved schedule and its buttons, under a box', () => {
      show([mine()], [occurrence('slot-fri', '2026-11-06')], {
        isError: true,
      });
      renderScreen();
      expect(screen.getByTestId('shifts-old')).toBeTruthy();
      expect(screen.getByText('Could not reach the co-op')).toBeTruthy();
      expect(screen.queryByTestId('shifts-failed')).toBeNull();
      expect(screen.getByText('Drop')).toBeTruthy();
      expect(screen.getByText('Book')).toBeTruthy();
    });

    it('shifts switched off: says so, with no grey blocks and no Try again', () => {
      answer({ shiftsOff: true });
      renderScreen();
      expect(
        screen.getByText('The co-op has switched shifts off'),
      ).toBeTruthy();
      expect(screen.queryByTestId('loading-blocks')).toBeNull();
      expect(screen.queryByText('Try again')).toBeNull();
    });

    it('shifts switched off with a saved schedule: none of it is shown', () => {
      show([mine()], [occurrence('slot-fri', '2026-11-06')], {
        shiftsOff: true,
      });
      renderScreen();
      expect(screen.getByTestId('shifts-off')).toBeTruthy();
      expect(screen.queryByText('Drop')).toBeNull();
      expect(screen.queryByText('Book')).toBeNull();
    });

    it('pull to refresh reads it again', async () => {
      show([mine()], []);
      renderScreen();
      await act(async () => {
        screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
      });
      expect(refetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('a press that fails (AC-5)', () => {
    it.each([
      {
        name: 'with no answer (no signal)',
        error: new AxiosError('Network Error'),
        off: false,
      },
      { name: 'refused by the server', error: refusal(409, 'No.'), off: true },
    ])(
      '$name, while the schedule is still being read',
      async ({ error, off }) => {
        let readDone: () => void = () => {};
        jest.spyOn(queryClient, 'invalidateQueries').mockReturnValue(
          new Promise<void>(resolve => {
            readDone = resolve;
          }),
        );
        (bookShift as jest.Mock).mockRejectedValue(error);
        show([mine()], [occurrence('slot-fri', '2026-11-13')]);
        renderScreen();

        fireEvent.press(screen.getByText('Book'));
        await screen.findByTestId('shift-message');
        await act(async () => {});
        expect(disabled()).toEqual([off, off, off]);
        // It is asked for all the same.
        expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
          queryKey: ['shifts'],
        });

        if (!off) {
          // And the next press goes.
          fireEvent.press(screen.getByText('Book'));
          await waitFor(() => expect(bookShift).toHaveBeenCalledTimes(2));
          return;
        }
        fireEvent.press(screen.getByLabelText(/^Book, /));
        await act(async () => readDone());
        await waitFor(() => expect(disabled()).toEqual([false, false, false]));
        expect(bookShift).toHaveBeenCalledTimes(1);
      },
    );
  });

  // A schedule saved on the phone can be a day old.
  describe('the first day: saved, then fresh (AC-3)', () => {
    const saved = [occurrence('slot-a', '2026-11-06')];
    const fresh = [
      occurrence('slot-b', '2026-11-04'),
      occurrence('slot-a', '2026-11-06'),
    ];
    const later = [occurrence('slot-c', '2026-11-03'), ...fresh];
    const read = (
      list: ShiftOccurrence[],
      state: { isFetchedAfterMount: boolean; isError?: boolean },
    ) => show([], list, state);
    const open = () => {
      read(saved, { isFetchedAfterMount: false });
      const view = renderScreen();
      expect(selected('2026-11-06')).toBe(true);
      return (
        list: ShiftOccurrence[],
        state: { isFetchedAfterMount: boolean; isError?: boolean },
      ) => {
        read(list, state);
        view.rerender(screenTree());
      };
    };

    it('is chosen from the saved one, then once more from the fresh one', () => {
      const then = open();
      then(fresh, { isFetchedAfterMount: true });
      expect(selected('2026-11-04')).toBe(true);

      then(later, { isFetchedAfterMount: true });
      expect(selected('2026-11-04')).toBe(true);
    });

    it('stays where the rider tapped meanwhile', () => {
      const then = open();
      pick('2026-11-09');
      then(fresh, { isFetchedAfterMount: true });
      expect(selected('2026-11-09')).toBe(true);
    });

    it('stays where a button was pressed meanwhile', async () => {
      const then = open();
      fireEvent.press(screen.getByText('Book'));
      await waitFor(() => expect(bookShift).toHaveBeenCalled());
      then(fresh, { isFetchedAfterMount: true });
      expect(selected('2026-11-06')).toBe(true);
    });

    it('does not move on a failed read, and does on the first good one after it', () => {
      const then = open();
      // What a failed read leaves: the saved schedule, though nothing new came.
      then(fresh, { isFetchedAfterMount: true, isError: true });
      expect(selected('2026-11-06')).toBe(true);

      then(fresh, { isFetchedAfterMount: true });
      expect(selected('2026-11-04')).toBe(true);
    });
  });

  describe("the drop deadline follows the server's time, not the phone's", () => {
    // Fixed far in the past and far in the future, so the real clock of the machine is on the wrong side.
    const booked = (year: string) =>
      mine({
        date: `${year}-11-06`,
        startsAt: `${year}-11-06T17:00:00.000Z`,
        dropUntil: `${year}-11-06T05:00:00.000Z`,
      });
    const at = (booking: MyShiftBooking, serverNow: string) => {
      show([booking], [], {
        data: {
          serverNow: '',
          myBookings: [booking],
          occurrences: [],
          clockOffsetMs: Date.parse(serverNow) - Date.now(),
        },
      });
      renderScreen();
      return row('my-shift-mine-1');
    };

    it('offers Drop while the server is before it, though the phone is past', () => {
      const r = at(booked('2020'), '2020-11-05T00:00:00Z');
      expect(r.getByText('Drop')).toBeTruthy();
    });

    it('offers none once the server is past it, though the phone is before', () => {
      const r = at(booked('2099'), '2099-11-06T06:00:00Z');
      expect(r.queryByText('Drop')).toBeNull();
      expect(r.getByText('Offer swap')).toBeTruthy();
    });
  });

  describe('Try again on a failed first read', () => {});

  describe('a pull after a refusal', () => {
    it('clears the refusal, and a pull that fails then says so', async () => {
      (bookShift as jest.Mock).mockRejectedValue(refusal(409, 'Full now.'));
      const list = [occurrence('slot-fri', '2026-11-06')];
      show([], list);
      const { rerender } = renderScreen();
      fireEvent.press(screen.getByText('Book'));
      await screen.findByText('Full now.');

      await act(async () => {
        screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
      });
      expect(screen.queryByTestId('shift-message')).toBeNull();

      show([], list, { isError: true });
      rerender(screenTree());
      expect(screen.getByTestId('shifts-old')).toBeTruthy();
    });
  });

  // Spec 0111 (AC-11, AC-20, AC-21): closed dates on the Shifts screen and the SHIFT_CLOSED refusal.
  describe('closed dates (spec 0111)', () => {
    afterEach(async () => {
      if (i18n.language !== 'en') {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it.each([
      ['en', 'This shift is closed on that date.'],
      ['el', 'Η βάρδια είναι κλειστή εκείνη την ημέρα.'],
    ])(
      'a refused booking with SHIFT_CLOSED shows the sentence in %s',
      async (language, expectedSentence) => {
        await act(async () => {
          await i18n.changeLanguage(language);
        });
        (bookShift as jest.Mock).mockRejectedValue(
          refusal(409, 'This shift is closed on that date.', 'SHIFT_CLOSED'),
        );
        show([], [occurrence('slot-fri', '2026-11-06')]);
        renderScreen();

        fireEvent.press(
          row('occurrence-slot-fri-2026-11-06').getByRole('button'),
        );
        expect(await screen.findByTestId('shift-message')).toBeTruthy();
        expect(row('shift-message').getByText(expectedSentence)).toBeTruthy();
      },
    );

    it('a refused swap action with SHIFT_CLOSED shows the sentence in the app language', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      (actOnBooking as jest.Mock).mockRejectedValue(
        refusal(409, 'This shift is closed on that date.', 'SHIFT_CLOSED'),
      );
      show(
        [],
        [
          occurrence('slot-fri', '2026-11-06', {
            openSwap: { bookingId: 'swap-9' },
          }),
        ],
      );
      renderScreen();

      fireEvent.press(
        row('occurrence-slot-fri-2026-11-06').getByRole('button'),
      );
      expect(
        await screen.findByText('Η βάρδια είναι κλειστή εκείνη την ημέρα.'),
      ).toBeTruthy();
    });

    it('skips a day whose only shift is closed, and puts back a closed booking with Closed and its note', () => {
      const closedBooking = mine({
        id: 'mine-closed',
        shiftSlotId: 'slot-fri',
        date: '2026-11-06',
        slotRemoved: true,
        dropUntil: '2026-11-06T17:00:00.000Z',
        dateClosed: true,
        dateNote: 'Christmas',
      });
      show(
        [closedBooking],
        [
          occurrence('slot-thu', '2026-11-05', {
            closed: true,
            note: 'Holiday',
          }),
          occurrence('slot-sat', '2026-11-07'),
        ],
      );
      renderScreen();

      // Skips 2026-11-05 (closed) and opens on 2026-11-07 (open with free places).
      expect(selected('2026-11-07')).toBe(true);

      // In Your shifts: Closed, note, Drop only (no Offer swap).
      const myRow = row('my-shift-mine-closed');
      expect(myRow.getByText('Closed')).toBeTruthy();
      expect(myRow.getByText('Christmas')).toBeTruthy();
      expect(myRow.getByText('Drop')).toBeTruthy();
      expect(myRow.queryByText('Offer swap')).toBeNull();

      // Pick the removed booking's day: shiftsOfDay put it back with closed and note.
      pick('2026-11-06');
      const dayRow = row('occurrence-slot-fri-2026-11-06');
      expect(dayRow.getByText('Closed')).toBeTruthy();
      expect(dayRow.getByText('Christmas')).toBeTruthy();
      expect(dayRow.queryByRole('button')).toBeNull();
    });
    it('shows a date note in Your shifts on an open booked shift and on an open swap offer', () => {
      show(
        [
          mine({
            id: 'mine-booked',
            dateClosed: false,
            dateNote: 'Festival traffic near the port',
          }),
          mine({
            id: 'mine-swap',
            date: '2026-11-07',
            startsAt: '2026-11-07T17:00:00.000Z',
            endsAt: '2026-11-07T21:00:00.000Z',
            dropUntil: '2026-11-07T05:00:00.000Z',
            swapOfferedAt: '2026-11-02T00:00:00.000Z',
            dateClosed: false,
            dateNote: 'Rain gear advised',
          }),
        ],
        [],
      );
      renderScreen();

      const bookedRow = row('my-shift-mine-booked');
      expect(bookedRow.getByText('Booked')).toBeTruthy();
      expect(
        bookedRow.getByText('Festival traffic near the port'),
      ).toBeTruthy();
      expect(bookedRow.getByText(/You can drop it until/)).toBeTruthy();

      const swapRow = row('my-shift-mine-swap');
      expect(
        swapRow.getByText('Offered as a swap. Another rider can take it.'),
      ).toBeTruthy();
      expect(swapRow.getByText('Rain gear advised')).toBeTruthy();
      expect(swapRow.queryByText(/You can drop it until/)).toBeNull();
    });
  });

  // Spec 0111 (AC-16, AC-20, AC-21): dropping a closed shift, a removed slot, or an over-limit shift must not claim
  // its place goes back on the schedule.
  describe('drop confirmation wording (spec 0111, AC-16, AC-20, AC-21)', () => {
    const useLanguage = async (language: 'en' | 'el') => {
      // Switch both i18next and moment so day/month names match the language on screen.
      setAppLocale(language);
      await act(async () => {
        await i18n.changeLanguage(language);
      });
    };

    afterEach(async () => {
      await useLanguage('en');
    });

    describe.each([
      {
        language: 'en' as const,
        title: 'Drop this shift?',
        dropLabel: 'Drop',
        shiftLabel: `Friday 6 Nov, 19:00${nbsp}–${nbsp}23:00`,
        backOnSchedule: 'Its place goes back on the schedule.',
      },
      {
        language: 'el' as const,
        title: 'Αποδέσμευση από αυτή τη βάρδια;',
        dropLabel: 'Αποδέσμευση',
        shiftLabel: `Παρασκευή 6 Νοε, 19:00${nbsp}–${nbsp}23:00`,
        backOnSchedule: 'Η θέση της επιστρέφει στο πρόγραμμα.',
      },
    ])(
      'in $language',
      ({ language, title, dropLabel, shiftLabel, backOnSchedule }) => {
        beforeEach(async () => {
          await useLanguage(language);
        });

        const pressDropAndConfirm = async () => {
          fireEvent.press(row('my-shift-mine-1').getByText(dropLabel));
          expect(dialogSpy).toHaveBeenCalledTimes(1);
          expect(asked().title).toBe(title);
          expect(actOnBooking).not.toHaveBeenCalled();

          const buttons = asked().buttons!;
          const cancel = buttons.find(button => button.tone === 'cancel')!;
          const confirm = buttons.find(
            button => button.tone === 'destructive',
          )!;
          expect(confirm.text).toBe(dropLabel);

          // Cancelling must not drop the shift.
          act(() => cancel.onPress?.());
          expect(actOnBooking).not.toHaveBeenCalled();

          // Confirming drops it.
          act(() => confirm.onPress?.());
          await waitFor(() =>
            expect(actOnBooking).toHaveBeenCalledWith('mine-1', 'drop'),
          );
        };

        it('an ordinary booking says its place goes back on the schedule, and confirming drops it', async () => {
          show([mine({ dateClosed: false, slotRemoved: false })], []);
          renderScreen();

          await pressDropAndConfirm();
          expect(asked().body).toBe(`${shiftLabel}. ${backOnSchedule}`);
        });

        it('a closed date names the shift without saying its place goes back, and confirming still drops it', async () => {
          show(
            [
              mine({
                dateClosed: true,
                slotRemoved: false,
                dropUntil: '2026-11-06T17:00:00.000Z',
              }),
            ],
            [],
          );
          renderScreen();

          await pressDropAndConfirm();
          expect(asked().body).toBe(shiftLabel);
          expect(asked().body).not.toContain(backOnSchedule);
        });

        it('a removed weekly slot names the shift without saying its place goes back, and confirming still drops it', async () => {
          show([mine({ dateClosed: false, slotRemoved: true })], []);
          renderScreen();

          await pressDropAndConfirm();
          expect(asked().body).toBe(shiftLabel);
          expect(asked().body).not.toContain(backOnSchedule);
        });

        it('a booking that is both closed and from a removed slot names the shift alone and still drops', async () => {
          show(
            [
              mine({
                dateClosed: true,
                slotRemoved: true,
                dropUntil: '2026-11-06T17:00:00.000Z',
              }),
            ],
            [],
          );
          renderScreen();

          await pressDropAndConfirm();
          expect(asked().body).toBe(shiftLabel);
          expect(asked().body).not.toContain(backOnSchedule);
        });

        it.each([4, 3])(
          'an over-limit shift (%i booked, limit 2) names the shift alone and still drops',
          async placesTaken => {
            show(
              [mine({ dateClosed: false, slotRemoved: false })],
              [
                occurrence('slot-fri', '2026-11-06', {
                  myBookingId: 'mine-1',
                  riderCap: 2,
                  placesTaken,
                }),
              ],
            );
            renderScreen();

            await pressDropAndConfirm();
            expect(asked().body).toBe(shiftLabel);
            expect(asked().body).not.toContain(backOnSchedule);
          },
        );

        it.each([
          ['exactly full (2 booked, limit 2)', 2],
          ['under the limit (1 booked, limit 2)', 1],
        ])(
          'a shift %s says its place goes back on the schedule',
          async (_label, placesTaken) => {
            show(
              [mine({ dateClosed: false, slotRemoved: false })],
              [
                occurrence('slot-fri', '2026-11-06', {
                  myBookingId: 'mine-1',
                  riderCap: 2,
                  placesTaken,
                }),
              ],
            );
            renderScreen();

            await pressDropAndConfirm();
            expect(asked().body).toBe(`${shiftLabel}. ${backOnSchedule}`);
          },
        );

        it('another shift over its limit does not remove the sentence for this one', async () => {
          show(
            [mine({ dateClosed: false, slotRemoved: false })],
            [
              occurrence('slot-other', '2026-11-07', {
                myBookingId: 'other-booking',
                riderCap: 2,
                placesTaken: 4,
              }),
              occurrence('slot-fri', '2026-11-06', {
                myBookingId: 'mine-1',
                riderCap: 2,
                placesTaken: 2,
              }),
            ],
          );
          renderScreen();

          await pressDropAndConfirm();
          expect(asked().body).toBe(`${shiftLabel}. ${backOnSchedule}`);
        });
      },
    );

    it('a refused drop on an over-limit shift shows the server refusal', async () => {
      (actOnBooking as jest.Mock).mockRejectedValue(
        refusal(409, 'This shift can no longer be dropped.'),
      );
      show(
        [mine({ dateClosed: false, slotRemoved: false })],
        [
          occurrence('slot-fri', '2026-11-06', {
            myBookingId: 'mine-1',
            riderCap: 2,
            placesTaken: 4,
          }),
        ],
      );
      renderScreen();

      fireEvent.press(row('my-shift-mine-1').getByText('Drop'));
      expect(asked().body).toBe(`Friday 6 Nov, 19:00${nbsp}–${nbsp}23:00`);
      const confirm = asked().buttons!.find(
        button => button.tone === 'destructive',
      )!;
      act(() => confirm.onPress?.());

      expect(await screen.findByTestId('shift-message')).toBeTruthy();
      expect(
        row('shift-message').getByText('This shift can no longer be dropped.'),
      ).toBeTruthy();
    });

    it('a refused drop on a closed shift shows the server refusal', async () => {
      (actOnBooking as jest.Mock).mockRejectedValue(
        refusal(409, 'This shift has already started.'),
      );
      show(
        [
          mine({
            dateClosed: true,
            slotRemoved: false,
            dropUntil: '2026-11-06T17:00:00.000Z',
          }),
        ],
        [],
      );
      renderScreen();

      fireEvent.press(row('my-shift-mine-1').getByText('Drop'));
      const confirm = asked().buttons!.find(
        button => button.tone === 'destructive',
      )!;
      act(() => confirm.onPress?.());

      expect(await screen.findByTestId('shift-message')).toBeTruthy();
      expect(
        row('shift-message').getByText('This shift has already started.'),
      ).toBeTruthy();
    });
  });

  // Spec 0092 (AC-3): the day strip brings the settled day into view on saved and fresh reads, never on a tap.
  describe('scrolling the day strip when the first day settles (spec 0092, AC-3)', () => {
    const saved = [occurrence('slot-a', '2026-11-06')];
    const freshOtherDay = [
      occurrence('slot-a', '2026-11-06', { closed: true }),
      occurrence('slot-b', '2026-11-10'),
    ];
    const freshSameDay = [
      occurrence('slot-a', '2026-11-06'),
      occurrence('slot-b', '2026-11-10'),
    ];

    // The horizontal ScrollView inside ShiftDays (distinct from the screen's own vertical ScrollView).
    const stripScroll = () =>
      screen
        .UNSAFE_getAllByType(ScrollView)
        .find(node => node.props.testID === 'shift-days')!.instance;

    // Layout does not fire automatically in Jest, and a remounted ShiftDays creates a new ScrollView instance;
    // attaching the same spy to whichever instance is mounted catches scrollTo calls on both old and new strips.
    const laidOut = (scrollTo: jest.Mock, date: string, x: number) => {
      const current = stripScroll();
      if (current.scrollTo !== scrollTo) {
        current.scrollTo = scrollTo;
      }
      fireEvent(screen.getByTestId(`shift-day-${date}`), 'layout', {
        nativeEvent: { layout: { x } },
      });
    };

    const openWith = (
      list: ShiftOccurrence[],
      state: { isFetchedAfterMount: boolean; isError?: boolean },
    ) => {
      show([], list, state);
      const view = renderScreen();
      return (
        next: ShiftOccurrence[],
        nextState: { isFetchedAfterMount: boolean; isError?: boolean },
        clockOffsetMs = SERVER_NOW - Date.now(),
      ) => {
        answer({
          data: {
            serverNow: '',
            myBookings: [],
            occurrences: next,
            clockOffsetMs,
          },
          ...nextState,
        });
        view.rerender(screenTree());
      };
    };

    it('scrolls to the new day when the fresh schedule settles on another day', () => {
      const scrollTo = jest.fn();
      const update = openWith(saved, { isFetchedAfterMount: false });

      expect(selected('2026-11-06')).toBe(true);
      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenLastCalledWith({
        x: 260 - space['4'],
        animated: false,
      });

      // Fresh schedule closes 2026-11-06, so the screen settles on 2026-11-10 instead.
      update(freshOtherDay, { isFetchedAfterMount: true });
      expect(selected('2026-11-10')).toBe(true);
      expect(selected('2026-11-06')).toBe(false);

      // Layout of a non-chosen day does not scroll; layout of the new settled day scrolls it into view.
      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenLastCalledWith({
        x: 520 - space['4'],
        animated: false,
      });
    });

    it('does not scroll again or redraw the strip when the fresh schedule gives the same day', () => {
      const scrollTo = jest.fn();
      const update = openWith(saved, { isFetchedAfterMount: false });

      expect(selected('2026-11-06')).toBe(true);
      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      const firstStrip = stripScroll();

      update(freshSameDay, { isFetchedAfterMount: true });
      expect(selected('2026-11-06')).toBe(true);
      expect(stripScroll() === firstStrip).toBe(true);

      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    it('never scrolls or redraws the strip when the rider taps another day', () => {
      const scrollTo = jest.fn();
      openWith(freshSameDay, { isFetchedAfterMount: true });

      expect(selected('2026-11-06')).toBe(true);
      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      const firstStrip = stripScroll();

      pick('2026-11-10');
      expect(selected('2026-11-10')).toBe(true);

      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(stripScroll() === firstStrip).toBe(true);
    });

    it('keeps a tapped day chosen without scrolling or redrawing when the fresh schedule arrives', () => {
      const scrollTo = jest.fn();
      const update = openWith(saved, { isFetchedAfterMount: false });

      expect(selected('2026-11-06')).toBe(true);
      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      const firstStrip = stripScroll();

      // Rider taps another day before the fresh schedule arrives.
      pick('2026-11-09');
      expect(selected('2026-11-09')).toBe(true);

      // Fresh schedule would have settled on 2026-11-10, but the rider's tap must hold.
      update(freshOtherDay, { isFetchedAfterMount: true });
      expect(selected('2026-11-09')).toBe(true);

      laidOut(scrollTo, '2026-11-09', 440);
      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(stripScroll() === firstStrip).toBe(true);
    });

    it('does not re-scroll on a failed refresh, and scrolls when the first good read settles on a new day', () => {
      const scrollTo = jest.fn();
      const update = openWith(saved, { isFetchedAfterMount: false });

      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      const firstStrip = stripScroll();

      // A failed refresh keeps the saved schedule without settling again.
      update(freshOtherDay, { isFetchedAfterMount: true, isError: true });
      expect(selected('2026-11-06')).toBe(true);
      expect(stripScroll() === firstStrip).toBe(true);
      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);

      // The next successful refresh settles on the new day and brings it into view.
      update(freshOtherDay, { isFetchedAfterMount: true, isError: false });
      expect(selected('2026-11-10')).toBe(true);
      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenLastCalledWith({
        x: 520 - space['4'],
        animated: false,
      });
    });

    it('does not scroll again on later refreshes after the fresh schedule already settled', () => {
      const scrollTo = jest.fn();
      const update = openWith(saved, { isFetchedAfterMount: false });
      laidOut(scrollTo, '2026-11-06', 260);

      update(freshOtherDay, { isFetchedAfterMount: true });
      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(2);
      const afterFresh = stripScroll();

      // Another refresh adds an earlier bookable day, which must not move or re-scroll the strip.
      update([occurrence('slot-c', '2026-11-03'), ...freshOtherDay], {
        isFetchedAfterMount: true,
      });
      expect(selected('2026-11-10')).toBe(true);
      expect(stripScroll() === afterFresh).toBe(true);
      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(2);
    });

    it('scrolls to the fallback day when a tapped day leaves the 14-day strip', () => {
      const scrollTo = jest.fn();
      const update = openWith(freshSameDay, { isFetchedAfterMount: true });
      laidOut(scrollTo, '2026-11-06', 260);
      expect(scrollTo).toHaveBeenCalledTimes(1);

      pick('2026-11-03');
      expect(selected('2026-11-03')).toBe(true);

      // Server clock advances 5 days so 2026-11-03 and 2026-11-06 have passed; 2026-11-10 is now first.
      update(
        freshSameDay,
        { isFetchedAfterMount: true },
        SERVER_NOW + 5 * 86_400_000 - Date.now(),
      );
      expect(selected('2026-11-10')).toBe(true);
      laidOut(scrollTo, '2026-11-10', 180);
      expect(scrollTo).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenLastCalledWith({
        x: 180 - space['4'],
        animated: false,
      });
    });

    it('redraws and scrolls back to the still-present first day when a tapped today leaves at midnight, then stays put on taps and refreshes', () => {
      // 21:55 UTC is 23:55 Athens (2026-11-02); 22:05 UTC is 00:05 Athens (2026-11-03).
      const beforeMidnight = Date.parse('2026-11-02T21:55:00.000Z');
      const afterMidnight = Date.parse('2026-11-02T22:05:00.000Z');
      const laterSameNight = Date.parse('2026-11-02T22:15:00.000Z');
      // App's own first day is 8 days ahead (2026-11-10), which stays on the strip after midnight.
      const eightDaysAhead = [occurrence('slot-b', '2026-11-10')];

      const scrollTo = jest.fn();
      answer({
        data: {
          serverNow: '',
          myBookings: [],
          occurrences: eightDaysAhead,
          clockOffsetMs: beforeMidnight - Date.now(),
        },
        isFetchedAfterMount: true,
      });
      const view = renderScreen();
      const updateAt = (
        next: ShiftOccurrence[],
        serverTimeMs: number,
        isError = false,
      ) => {
        answer({
          data: {
            serverNow: '',
            myBookings: [],
            occurrences: next,
            clockOffsetMs: serverTimeMs - Date.now(),
          },
          isFetchedAfterMount: true,
          isError,
        });
        view.rerender(screenTree());
      };

      expect(selected('2026-11-10')).toBe(true);
      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenLastCalledWith({
        x: 520 - space['4'],
        animated: false,
      });
      const initialStrip = stripScroll();

      // Rider taps today (2026-11-02): must not redraw or scroll.
      pick('2026-11-02');
      expect(selected('2026-11-02')).toBe(true);
      expect(stripScroll() === initialStrip).toBe(true);
      laidOut(scrollTo, '2026-11-02', 16);
      expect(scrollTo).toHaveBeenCalledTimes(1);

      // Still before midnight on the server's clock (23:59 Athens): today is still on the strip.
      updateAt(eightDaysAhead, Date.parse('2026-11-02T21:59:00.000Z'));
      expect(selected('2026-11-02')).toBe(true);
      expect(stripScroll() === initialStrip).toBe(true);

      // Past midnight on the server's clock: 2026-11-02 leaves the strip, while 2026-11-10 stays on it.
      updateAt(eightDaysAhead, afterMidnight);
      expect(screen.queryByTestId('shift-day-2026-11-02')).toBeNull();
      expect(selected('2026-11-10')).toBe(true);
      const redrawnStrip = stripScroll();
      expect(redrawnStrip).not.toBe(initialStrip);

      // The redrawn strip scrolls to the app's day when it lays out.
      laidOut(scrollTo, '2026-11-10', 460);
      expect(scrollTo).toHaveBeenCalledTimes(2);
      expect(scrollTo).toHaveBeenLastCalledWith({
        x: 460 - space['4'],
        animated: false,
      });

      // A later refresh while back on the app's day neither redraws nor scrolls again.
      updateAt(eightDaysAhead, laterSameNight);
      expect(selected('2026-11-10')).toBe(true);
      expect(stripScroll() === redrawnStrip).toBe(true);
      laidOut(scrollTo, '2026-11-10', 460);
      expect(scrollTo).toHaveBeenCalledTimes(2);

      // After that, tapping another day neither scrolls nor redraws the strip.
      pick('2026-11-05');
      expect(selected('2026-11-05')).toBe(true);
      expect(stripScroll() === redrawnStrip).toBe(true);
      laidOut(scrollTo, '2026-11-05', 160);
      expect(scrollTo).toHaveBeenCalledTimes(2);

      // A later refresh (even with a new shift or an error) keeps the tapped day and neither scrolls nor redraws.
      updateAt(
        [occurrence('slot-c', '2026-11-04'), ...eightDaysAhead],
        Date.parse('2026-11-02T22:25:00.000Z'),
      );
      expect(selected('2026-11-05')).toBe(true);
      expect(stripScroll() === redrawnStrip).toBe(true);
      laidOut(scrollTo, '2026-11-05', 160);
      expect(scrollTo).toHaveBeenCalledTimes(2);

      updateAt(eightDaysAhead, Date.parse('2026-11-02T22:30:00.000Z'), true);
      expect(selected('2026-11-05')).toBe(true);
      expect(stripScroll() === redrawnStrip).toBe(true);
      laidOut(scrollTo, '2026-11-05', 160);
      expect(scrollTo).toHaveBeenCalledTimes(2);
    });

    it('redraws and scrolls back to the same first day again if a second midnight drops the next tapped today', () => {
      const day1BeforeMidnight = Date.parse('2026-11-02T21:55:00.000Z');
      const day2AfterMidnight = Date.parse('2026-11-02T22:05:00.000Z');
      const day3AfterMidnight = Date.parse('2026-11-03T22:05:00.000Z');
      const eightDaysAhead = [occurrence('slot-b', '2026-11-10')];

      const scrollTo = jest.fn();
      answer({
        data: {
          serverNow: '',
          myBookings: [],
          occurrences: eightDaysAhead,
          clockOffsetMs: day1BeforeMidnight - Date.now(),
        },
        isFetchedAfterMount: true,
      });
      const view = renderScreen();
      const advanceTo = (serverTimeMs: number) => {
        answer({
          data: {
            serverNow: '',
            myBookings: [],
            occurrences: eightDaysAhead,
            clockOffsetMs: serverTimeMs - Date.now(),
          },
          isFetchedAfterMount: true,
        });
        view.rerender(screenTree());
      };

      laidOut(scrollTo, '2026-11-10', 520);
      expect(scrollTo).toHaveBeenCalledTimes(1);

      // First midnight: 2026-11-02 leaves the strip.
      pick('2026-11-02');
      advanceTo(day2AfterMidnight);
      const afterFirstMidnight = stripScroll();
      laidOut(scrollTo, '2026-11-10', 460);
      expect(scrollTo).toHaveBeenCalledTimes(2);

      // Rider taps the new today (2026-11-03); second midnight drops it too.
      pick('2026-11-03');
      advanceTo(day3AfterMidnight);
      expect(screen.queryByTestId('shift-day-2026-11-03')).toBeNull();
      expect(selected('2026-11-10')).toBe(true);
      expect(stripScroll() === afterFirstMidnight).toBe(false);
      laidOut(scrollTo, '2026-11-10', 400);
      expect(scrollTo).toHaveBeenCalledTimes(3);
      expect(scrollTo).toHaveBeenLastCalledWith({
        x: 400 - space['4'],
        animated: false,
      });
    });
  });
});
