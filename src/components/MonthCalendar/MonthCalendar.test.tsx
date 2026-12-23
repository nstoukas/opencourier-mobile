import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import '@app/localization/i18n';
import { Icon } from '@app/components/Icon/Icon';
import { MonthCalendar } from './MonthCalendar';

describe('MonthCalendar (spec 0042, AC-7)', () => {
  const defaultProps = {
    month: '2026-11',
    selected: ['2026-11-20'],
    marked: new Set(['2026-11-18', '2026-11-20']),
    minDate: '2026-09-20',
    maxDate: '2026-11-20',
    onPick: jest.fn(),
    onMonthChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders Monday first in weekday headers', () => {
    render(<MonthCalendar {...defaultProps} />);

    // Weekdays row contains headers Mo, Tu, We, Th, Fr, Sa, Su
    expect(screen.getByText('Mo')).toBeTruthy();
    expect(screen.getByText('Su')).toBeTruthy();
  });

  it('displays the month header', () => {
    render(<MonthCalendar {...defaultProps} />);
    expect(screen.getByText('November 2026')).toBeTruthy();
  });

  it('enables pressing days between minDate and maxDate and calls onPick', () => {
    const onPick = jest.fn();
    render(<MonthCalendar {...defaultProps} onPick={onPick} />);

    const dayButton = screen.getByTestId('calendar-day-2026-11-18');
    expect(dayButton.props.accessibilityState.disabled).toBe(false);

    fireEvent.press(dayButton);
    expect(onPick).toHaveBeenCalledWith('2026-11-18');
  });

  it('disables days after maxDate and days before minDate', () => {
    render(
      <MonthCalendar
        {...defaultProps}
        month="2026-09"
        minDate="2026-09-20"
        maxDate="2026-11-20"
      />,
    );

    // Sep 19 is before minDate (2026-09-20) -> disabled
    const dayBeforeReach = screen.getByTestId('calendar-day-2026-09-19');
    expect(dayBeforeReach.props.accessibilityState.disabled).toBe(true);

    // Sep 20 is on minDate -> enabled
    const reachDay = screen.getByTestId('calendar-day-2026-09-20');
    expect(reachDay.props.accessibilityState.disabled).toBe(false);
  });

  it('disables days after maxDate (today)', () => {
    render(
      <MonthCalendar {...defaultProps} month="2026-11" maxDate="2026-11-20" />,
    );

    // Nov 21 is after today -> disabled
    const dayAfterToday = screen.getByTestId('calendar-day-2026-11-21');
    expect(dayAfterToday.props.accessibilityState.disabled).toBe(true);

    // Nov 20 is today -> enabled
    const todayButton = screen.getByTestId('calendar-day-2026-11-20');
    expect(todayButton.props.accessibilityState.disabled).toBe(false);
  });

  it('stops forward arrow at current month (maxDate) and backward arrow at reach month (minDate)', () => {
    const onMonthChange = jest.fn();

    // 1. In current month (2026-11), maxDate is 2026-11-20 -> cannot go forward!
    const { rerender } = render(
      <MonthCalendar
        {...defaultProps}
        month="2026-11"
        minDate="2026-09-20"
        maxDate="2026-11-20"
        onMonthChange={onMonthChange}
      />,
    );

    const nextBtn = screen.getByTestId('calendar-next');
    expect(nextBtn.props.accessibilityState.disabled).toBe(true);

    const prevBtn = screen.getByTestId('calendar-previous');
    expect(prevBtn.props.accessibilityState.disabled).toBe(false);

    fireEvent.press(prevBtn);
    expect(onMonthChange).toHaveBeenCalledWith('2026-10');

    // 2. In reach month (2026-09), minDate is 2026-09-20 -> cannot go backward (month-01 > minDate is false)!
    rerender(
      <MonthCalendar
        {...defaultProps}
        month="2026-09"
        minDate="2026-09-20"
        maxDate="2026-11-20"
        onMonthChange={onMonthChange}
      />,
    );

    const prevBtnAtReach = screen.getByTestId('calendar-previous');
    expect(prevBtnAtReach.props.accessibilityState.disabled).toBe(true);

    const nextBtnAtReach = screen.getByTestId('calendar-next');
    expect(nextBtnAtReach.props.accessibilityState.disabled).toBe(false);

    fireEvent.press(nextBtnAtReach);
    expect(onMonthChange).toHaveBeenCalledWith('2026-10');
  });

  it('marks selected day with selected state', () => {
    render(<MonthCalendar {...defaultProps} selected={['2026-11-20']} />);

    const selectedBtn = screen.getByTestId('calendar-day-2026-11-20');
    expect(selectedBtn.props.accessibilityState.selected).toBe(true);

    const unselectedBtn = screen.getByTestId('calendar-day-2026-11-19');
    expect(unselectedBtn.props.accessibilityState.selected).toBe(false);
  });

  it('fills every picked day with primary, a whole week too (spec 0090, AC-2)', () => {
    render(
      <MonthCalendar
        {...defaultProps}
        selected={['2026-11-16', '2026-11-17']}
      />,
    );

    const fill = (date: string) =>
      StyleSheet.flatten(screen.getByTestId(`calendar-day-${date}`).props.style)
        .backgroundColor;
    // `primary` of the light theme.
    expect(fill('2026-11-16')).toBe(require('@app/styles/theme').color.primary);
    expect(fill('2026-11-17')).toBe(require('@app/styles/theme').color.primary);
    expect(fill('2026-11-18')).toBeUndefined();
  });

  it('says "work" to a screen reader on a day with a dot, and on no other (spec 0090, AC-2)', () => {
    render(
      <MonthCalendar {...defaultProps} marked={new Set(['2026-11-17'])} />,
    );

    const label = (date: string) =>
      screen.getByTestId(`calendar-day-${date}`).props.accessibilityLabel;
    expect(label('2026-11-17')).toBe('Tuesday 17 November, work');
    expect(label('2026-11-18')).toBe('Wednesday 18 November');
  });

  it('says «εργασία» in Greek', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    render(
      <MonthCalendar {...defaultProps} marked={new Set(['2026-11-17'])} />,
    );

    const label = (date: string) =>
      screen.getByTestId(`calendar-day-${date}`).props.accessibilityLabel;
    expect(label('2026-11-17')).toMatch(/, εργασία$/);
    expect(label('2026-11-18')).not.toMatch(/εργασία/);
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it('renders visible dot on marked days and hidden dot on unmarked days', () => {
    render(
      <MonthCalendar {...defaultProps} marked={new Set(['2026-11-20'])} />,
    );

    const markedDayBtn = screen.getByTestId('calendar-day-2026-11-20');
    const unmarkedDayBtn = screen.getByTestId('calendar-day-2026-11-19');

    const markedDot = markedDayBtn.findByType(View);
    const unmarkedDot = unmarkedDayBtn.findByType(View);

    const markedDotStyle = StyleSheet.flatten(markedDot.props.style);
    const unmarkedDotStyle = StyleSheet.flatten(unmarkedDot.props.style);

    expect(unmarkedDotStyle.backgroundColor).toBe('transparent');
    expect(markedDotStyle.backgroundColor).not.toBe('transparent');
  });

  // Spec 0082 (row 306): `input` is never a text or disabled-arrow colour; disabled arrows and
  // disabled day numbers use muted-foreground (#62615f) at half strength (opacity 0.5).
  describe('disabled arrows and day labels (spec 0082, row 306)', () => {
    const MUTED_FOREGROUND = '#62615f';
    const FOREGROUND = '#393938';

    // Reads the Icon tone, its rendered SVG colour, and its flattened wrapper opacity inside an arrow button.
    const readArrowIcon = (testID: string) => {
      const arrow = screen.getByTestId(testID);
      const icon = arrow.findByType(Icon);
      const wrapperView = icon.findAllByType(View)[0];
      const wrapperStyle = StyleSheet.flatten(wrapperView.props.style) ?? {};
      const svgNode = icon.find(
        node =>
          node.props.svgElement === 'Svg' ||
          node.props.testID?.startsWith('phosphor-'),
      );
      return {
        tone: icon.props.tone,
        glyphColor: svgNode.props.color,
        opacity: wrapperStyle.opacity,
      };
    };

    it('renders a disabled forward arrow muted (#62615f) at half strength and an enabled back arrow foreground at full strength', () => {
      render(
        <MonthCalendar
          {...defaultProps}
          month="2026-11"
          minDate="2026-09-20"
          maxDate="2026-11-20"
        />,
      );

      const next = readArrowIcon('calendar-next');
      expect(next.tone).toBe('muted-foreground');
      expect(next.glyphColor).toBe(MUTED_FOREGROUND);
      expect(next.opacity).toBe(0.5);

      const prev = readArrowIcon('calendar-previous');
      expect(prev.tone).toBe('foreground');
      expect(prev.glyphColor).toBe(FOREGROUND);
      expect(prev.opacity).toBeUndefined();
    });

    it('renders a disabled backward arrow muted (#62615f) at half strength and an enabled forward arrow foreground at full strength', () => {
      render(
        <MonthCalendar
          {...defaultProps}
          month="2026-09"
          minDate="2026-09-20"
          maxDate="2026-11-20"
        />,
      );

      const prev = readArrowIcon('calendar-previous');
      expect(prev.tone).toBe('muted-foreground');
      expect(prev.glyphColor).toBe(MUTED_FOREGROUND);
      expect(prev.opacity).toBe(0.5);

      const next = readArrowIcon('calendar-next');
      expect(next.tone).toBe('foreground');
      expect(next.glyphColor).toBe(FOREGROUND);
      expect(next.opacity).toBeUndefined();
    });

    it('renders disabled day numbers in muted-foreground (#62615f) at half strength, never input (#8f8d88)', () => {
      render(
        <MonthCalendar
          {...defaultProps}
          month="2026-11"
          maxDate="2026-11-20"
        />,
      );

      const disabledDay = screen.getByTestId('calendar-day-2026-11-21');
      const disabledText = disabledDay.findByType(Text);
      const flatStyle = StyleSheet.flatten(disabledText.props.style);

      expect(flatStyle.color).toBe(MUTED_FOREGROUND);
      expect(flatStyle.opacity).toBe(0.5);
    });
  });
});
