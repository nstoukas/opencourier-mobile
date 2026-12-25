import React from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import type { ShiftOccurrence } from '@app/services/shifts/shiftsApi';
import { color } from '@app/styles/theme';
import { DayShift } from './DayShift';

// Spec 0092 (AC-4): one shift of the chosen day: the first of Booked, a swap, places left, Full.
const HOURS = '19:00\u00a0–\u00a023:00';

describe('DayShift', () => {
  const onBook = jest.fn();
  const onTake = jest.fn();
  const show = (
    over: Partial<ShiftOccurrence> = {},
    props: { busy?: boolean; asked?: boolean } = {},
  ) =>
    render(
      <DayShift
        occurrence={{
          shiftSlotId: 'slot-fri',
          date: '2026-11-06',
          startsAt: '2026-11-06T17:00:00.000Z',
          endsAt: '2026-11-06T21:00:00.000Z',
          startTime: '19:00',
          endTime: '23:00',
          riderCap: 3,
          placesTaken: 0,
          myBookingId: null,
          openSwap: null,
          ...over,
        }}
        busy={props.busy ?? false}
        asked={props.asked ?? false}
        onBook={onBook}
        onTake={onTake}
      />,
    );

  beforeEach(() => jest.clearAllMocks());

  it('places left: says how many, with Book', () => {
    show({ placesTaken: 1 });

    expect(screen.getByText(HOURS)).toBeTruthy();
    expect(screen.getByText('2 places left')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(`Book, ${HOURS}`));
    expect(onBook).toHaveBeenCalledTimes(1);
    expect(onTake).not.toHaveBeenCalled();
  });

  it('one place left', () => {
    show({ placesTaken: 2 });
    expect(screen.getByText('1 place left')).toBeTruthy();
  });

  it.each([
    ['full', 3],
    ['with places free too', 1],
  ])('a swap offered on a shift %s: Take shift, never Book', (_name, taken) => {
    show({ placesTaken: taken, openSwap: { bookingId: 'swap-9' } });

    expect(screen.getByText('Offered for a swap')).toBeTruthy();
    expect(screen.queryByText(/places? left/)).toBeNull();
    expect(screen.queryByText('Book')).toBeNull();
    fireEvent.press(screen.getByLabelText(`Take shift, ${HOURS}`));
    expect(onTake).toHaveBeenCalledWith('swap-9');
    expect(onBook).not.toHaveBeenCalled();
  });

  it.each([
    ['as it is', {}],
    ['with a swap on it', { openSwap: { bookingId: 'swap-9' } }],
    ['and full', { placesTaken: 3 }],
  ])("the rider's own shift %s: Booked, no button", (_name, over) => {
    show({ myBookingId: 'mine-1', ...over });

    expect(screen.getByText('Booked')).toBeTruthy();
    expect(screen.queryByText('Full')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['all places taken', { placesTaken: 3 }],
    ['a cap lowered below the places taken', { riderCap: 2, placesTaken: 3 }],
  ])('%s: Full, no button', (_name, over) => {
    show(over);

    expect(screen.getByText('Full')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is off while the co-op answers, and spins when it was the one pressed', () => {
    show({}, { busy: true, asked: true });

    const button = screen.getByRole('button');
    expect(button.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(button);
    expect(onBook).not.toHaveBeenCalled();
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeTruthy();
  });

  it('is off without a spinner when another was pressed', () => {
    show({}, { busy: true });

    expect(screen.getByRole('button').props.accessibilityState.disabled).toBe(
      true,
    );
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  });

  // Spec 0111 (AC-11, AC-20, AC-23): closed dates and notes on a shift.
  describe('closed dates and date notes (spec 0111)', () => {
    const textValues = () =>
      screen.UNSAFE_getAllByType(Text).map(node => String(node.props.children));

    afterEach(async () => {
      if (i18n.language !== 'en') {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it.each([
      ['en', 'Closed'],
      ['el', 'Κλειστή'],
    ])(
      'closed shift in %s: shows hours, "%s", the note as typed, quiet tag and no button',
      async (language, closedWord) => {
        await act(async () => {
          await i18n.changeLanguage(language);
        });
        // The note stays verbatim in whichever language the admin typed it (AC-11).
        show({
          riderCap: 0,
          placesTaken: 0,
          closed: true,
          note: 'Christmas — no dispatch',
        });

        expect(screen.getByText(HOURS)).toBeTruthy();
        const tag = screen.getByText(closedWord);
        expect(tag).toBeTruthy();
        expect(screen.getByText('Christmas — no dispatch')).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();

        const tagStyle = StyleSheet.flatten(tag.props.style);
        expect(tagStyle.backgroundColor).toBe(color.secondary);
        expect(tagStyle.borderColor).toBe(color.secondary);
        expect(tagStyle.backgroundColor).not.toBe(color['success-soft']);
      },
    );

    it.each([
      ['places are free', { riderCap: 3, placesTaken: 0 }],
      ['there is an open swap', { openSwap: { bookingId: 'swap-9' } }],
      ['the rider has booked it', { myBookingId: 'mine-1' }],
    ])(
      'closed shift still shows Closed with quiet tag and no button when %s',
      (_caseName, over) => {
        show({ ...over, closed: true, note: 'Public holiday' });

        const tag = screen.getByText('Closed');
        expect(tag).toBeTruthy();
        expect(screen.getByText('Public holiday')).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.queryByText('Booked')).toBeNull();
        expect(screen.queryByText('Full')).toBeNull();
        expect(screen.queryByText('Offered for a swap')).toBeNull();
        expect(screen.queryByText(/places? left/)).toBeNull();

        // Even when the rider booked it, a closed shift uses the quiet tag, not the green of Booked.
        const tagStyle = StyleSheet.flatten(tag.props.style);
        expect(tagStyle.backgroundColor).toBe(color.secondary);
        expect(tagStyle.borderColor).toBe(color.secondary);
        expect(tagStyle.backgroundColor).not.toBe(color['success-soft']);
      },
    );

    it('an open booked shift keeps the green tag (contrast with closed)', () => {
      show({ myBookingId: 'mine-1', closed: false });
      const tagStyle = StyleSheet.flatten(
        screen.getByText('Booked').props.style,
      );
      expect(tagStyle.backgroundColor).toBe(color['success-soft']);
      expect(tagStyle.borderColor).toBe(color.success);
    });

    it('closed shift with no note shows only hours and Closed', () => {
      show({ riderCap: 0, placesTaken: 0, closed: true, note: null });
      expect(textValues()).toEqual([HOURS, 'Closed']);
    });

    it('open shift with a note shows the note alongside Book', () => {
      show({ placesTaken: 1, closed: false, note: 'Extra riders welcome' });

      expect(screen.getByText('2 places left')).toBeTruthy();
      expect(screen.getByText('Extra riders welcome')).toBeTruthy();
      fireEvent.press(screen.getByLabelText(`Book, ${HOURS}`));
      expect(onBook).toHaveBeenCalledTimes(1);
    });

    it('open shift with a note and an open swap shows the note alongside Take shift', () => {
      show({
        placesTaken: 3,
        openSwap: { bookingId: 'swap-9' },
        closed: false,
        note: 'Rain cover',
      });

      expect(screen.getByText('Offered for a swap')).toBeTruthy();
      expect(screen.getByText('Rain cover')).toBeTruthy();
      fireEvent.press(screen.getByLabelText(`Take shift, ${HOURS}`));
      expect(onTake).toHaveBeenCalledWith('swap-9');
    });

    it('open Full row with a note shows Full and the note, no button', () => {
      show({ placesTaken: 3, closed: false, note: 'Full for the festival' });

      expect(screen.getByText('Full')).toBeTruthy();
      expect(screen.getByText('Full for the festival')).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
    });

    it('open Booked row with a note shows Booked and the note, no button', () => {
      show({
        myBookingId: 'mine-1',
        closed: false,
        note: 'Meet at central square',
      });

      expect(screen.getByText('Booked')).toBeTruthy();
      expect(screen.getByText('Meet at central square')).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
    });

    it('open rows without a note show nothing extra', () => {
      const { rerender } = show({ placesTaken: 1 });
      expect(textValues()).toEqual([HOURS, '2 places left', 'Book']);

      rerender(
        <DayShift
          occurrence={{
            shiftSlotId: 'slot-fri',
            date: '2026-11-06',
            startsAt: '2026-11-06T17:00:00.000Z',
            endsAt: '2026-11-06T21:00:00.000Z',
            startTime: '19:00',
            endTime: '23:00',
            riderCap: 3,
            placesTaken: 3,
            myBookingId: null,
            openSwap: null,
            note: null,
          }}
          busy={false}
          asked={false}
          onBook={onBook}
          onTake={onTake}
        />,
      );
      expect(textValues()).toEqual([HOURS, 'Full']);
    });

    it('old data with closed and note omitted reads as open', () => {
      show({ placesTaken: 1 });
      expect(screen.queryByText('Closed')).toBeNull();
      expect(screen.getByText('2 places left')).toBeTruthy();
      expect(screen.getByLabelText(`Book, ${HOURS}`)).toBeTruthy();
    });
  });
});
