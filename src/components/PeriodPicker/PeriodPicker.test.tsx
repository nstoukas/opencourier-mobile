import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PeriodPicker } from './PeriodPicker';

// Spec 0090 (AC-2): picking closes the calendar, and so does any other change of the period.
jest.mock('@app/hooks/useEarnings', () => ({
  useEarningsMonth: () => ({ data: undefined }),
}));

describe('PeriodPicker: the calendar closes', () => {
  const props = {
    mode: 'day' as const,
    onMode: jest.fn(),
    date: '2026-11-20',
    onDate: jest.fn(),
    reachFrom: '2026-09-20',
    today: '2026-11-20',
  };
  const calendar = () => screen.queryByTestId('earnings-calendar');
  const open = () => {
    render(<PeriodPicker {...props} />);
    fireEvent.press(screen.getByTestId('earnings-period'));
    expect(calendar()).toBeTruthy();
  };

  it.each([
    ['Day turns to Week', { mode: 'week' as const }],
    ['the date changes', { date: '2026-11-19' }],
  ])('when %s from elsewhere', (_name, change) => {
    open();

    screen.rerender(<PeriodPicker {...props} {...change} />);

    expect(calendar()).toBeNull();
  });

  it('stays open when the screen only draws again', () => {
    open();

    screen.rerender(<PeriodPicker {...props} />);

    expect(calendar()).toBeTruthy();
  });

  it('when the day already shown is picked', () => {
    open();

    fireEvent.press(screen.getByTestId('calendar-day-2026-11-20'));

    expect(calendar()).toBeNull();
  });
});
