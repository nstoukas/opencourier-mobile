import React from 'react';
import { ActivityIndicator } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import '@app/localization/i18n';
import type { ShiftOccurrence } from '@app/services/shifts/shiftsApi';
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
});
