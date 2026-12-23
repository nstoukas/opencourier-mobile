import React from 'react';
import { ScrollView } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import '@app/localization/i18n';
import { ShiftDays } from './ShiftDays';

// Spec 0092 (AC-3): the strip of days.
describe('ShiftDays', () => {
  const days = ['2026-11-02', '2026-11-03', '2026-11-04'];
  const counts: Record<string, number> = { '2026-11-03': 1, '2026-11-04': 2 };
  const onChoose = jest.fn();

  const strip = (chosen: string) => (
    <ShiftDays
      days={days}
      countOf={day => counts[day] ?? 0}
      chosen={chosen}
      onChoose={onChoose}
    />
  );

  beforeEach(() => jest.clearAllMocks());

  it('is one sideways row of buttons, each with the short day and its number', () => {
    render(strip('2026-11-03'));

    expect(screen.UNSAFE_getByType(ScrollView).props.horizontal).toBe(true);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.getByText('Mo')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('Tu')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('says the whole date and how many shifts it has to a screen reader', () => {
    render(strip('2026-11-03'));

    expect(
      screen.getByLabelText('Monday 2 Nov, No shifts on this day.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Tuesday 3 Nov, 1 shift')).toBeTruthy();
    expect(screen.getByLabelText('Wednesday 4 Nov, 2 shifts')).toBeTruthy();
  });

  it('marks the chosen day alone', () => {
    render(strip('2026-11-03'));

    expect(
      days.map(
        day =>
          screen.getByTestId(`shift-day-${day}`).props.accessibilityState
            .selected,
      ),
    ).toEqual([false, true, false]);
  });

  it('a day with no shift can be tapped all the same', () => {
    render(strip('2026-11-03'));

    fireEvent.press(screen.getByTestId('shift-day-2026-11-02'));
    expect(onChoose).toHaveBeenCalledWith('2026-11-02');
  });

  it('brings the first chosen day into view once, and never again', () => {
    const { rerender, UNSAFE_getByType } = render(strip('2026-11-04'));
    const scrollTo = jest.fn();
    UNSAFE_getByType(ScrollView).instance.scrollTo = scrollTo;
    const laidOut = (day: string, x: number) =>
      fireEvent(screen.getByTestId(`shift-day-${day}`), 'layout', {
        nativeEvent: { layout: { x } },
      });

    laidOut('2026-11-02', 16);
    expect(scrollTo).not.toHaveBeenCalled();
    laidOut('2026-11-04', 400);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0].x).toBeGreaterThan(0);

    rerender(strip('2026-11-02'));
    laidOut('2026-11-02', 16);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});
