// Spec 0085 (AC-2): the time left of an offer, on the cards and the alert.
import React from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { act, cleanup, render } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { color } from '@app/styles/theme';
import { OfferTimer } from './OfferTimer';

describe('OfferTimer (spec 0085, AC-2)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(async () => {
    cleanup();
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  type Screen = ReturnType<typeof render>;

  const barStyle = (screen: Screen) =>
    StyleSheet.flatten(screen.getByTestId('offer-timer-bar').props.style);
  const share = (screen: Screen) => parseFloat(String(barStyle(screen).width));
  const tick = (millis: number) => {
    act(() => {
      jest.advanceTimersByTime(millis);
    });
  };

  it('says the seconds left over a bar with the same share, on a muted track', () => {
    const screen = render(
      <OfferTimer millisRemaining={56000} totalMillis={60000} />,
    );

    expect(screen.getByText('Ends in 56 s')).toBeTruthy();
    expect(share(screen)).toBeCloseTo((56 / 60) * 100, 1);
    expect(barStyle(screen).height).toBe(8);
    expect(barStyle(screen).backgroundColor).toBe(color.success);
    // The first view above the bar that clips it is the track.
    let track = screen.getByTestId('offer-timer-bar').parent!;
    while (StyleSheet.flatten(track.props.style)?.overflow !== 'hidden') {
      track = track.parent!;
    }
    expect(StyleSheet.flatten(track.props.style)).toMatchObject({
      height: 8,
      backgroundColor: color.muted,
    });
  });

  it('counts down each second', () => {
    const screen = render(
      <OfferTimer millisRemaining={56000} totalMillis={60000} />,
    );

    tick(1000);
    expect(screen.getByText('Ends in 55 s')).toBeTruthy();
    tick(2000);
    expect(screen.getByText('Ends in 53 s')).toBeTruthy();
  });

  it('shrinks evenly to nothing at the deadline', () => {
    const timing = jest.spyOn(Animated, 'timing');
    render(<OfferTimer millisRemaining={56000} totalMillis={60000} />);

    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0]![1]).toMatchObject({
      toValue: 0,
      duration: 56000,
      easing: Easing.linear,
    });
  });

  it.each([
    [55001, 'Ends in 56 s'],
    [55000, 'Ends in 55 s'],
    [1, 'Ends in 1 s'],
    [119000, 'Ends in 119 s'],
    [119001, 'Ends in 2 min'],
    [120000, 'Ends in 2 min'],
    [121000, 'Ends in 3 min'],
  ])(
    'rounds %i ms up to "%s" (whole minutes from 120 s)',
    (millis, expected) => {
      const screen = render(
        <OfferTimer millisRemaining={millis} totalMillis={180000} />,
      );

      expect(screen.getByText(expected)).toBeTruthy();
    },
  );

  it.each([
    [16000, 'success'],
    [15001, 'success'],
    [15000, 'warning'],
    [14000, 'warning'],
  ] as const)('with %i ms left the bar is %s', (millis, tone) => {
    const screen = render(
      <OfferTimer millisRemaining={millis} totalMillis={60000} />,
    );

    expect(barStyle(screen).backgroundColor).toBe(color[tone]);
  });

  it('turns yellow while counting, at 15 seconds', () => {
    const screen = render(
      <OfferTimer millisRemaining={17000} totalMillis={60000} />,
    );

    tick(1000);
    expect(barStyle(screen).backgroundColor).toBe(color.success);
    tick(1000);
    expect(screen.getByText('Ends in 15 s')).toBeTruthy();
    expect(barStyle(screen).backgroundColor).toBe(color.warning);
  });

  it('stays at 0 past the deadline, never negative', () => {
    const screen = render(
      <OfferTimer millisRemaining={2000} totalMillis={60000} />,
    );

    tick(10000);

    expect(screen.getByText('Ends in 0 s')).toBeTruthy();
    expect(screen.queryByText(/-/)).toBeNull();
  });

  it('keeps the end it first had, however often the card is drawn again', () => {
    const screen = render(
      <OfferTimer millisRemaining={56000} totalMillis={60000} />,
    );
    tick(10000);

    screen.rerender(<OfferTimer millisRemaining={56000} totalMillis={60000} />);
    tick(1000);

    expect(screen.getByText('Ends in 45 s')).toBeTruthy();
  });

  it.each([null, 0])(
    'draws an empty bar when the whole length is %s',
    total => {
      const screen = render(
        <OfferTimer millisRemaining={30000} totalMillis={total} />,
      );

      expect(screen.getByText('Ends in 30 s')).toBeTruthy();
      expect(share(screen)).toBe(0);
    },
  );

  it('never draws the bar fuller than whole', () => {
    const screen = render(
      <OfferTimer millisRemaining={70000} totalMillis={60000} />,
    );

    expect(share(screen)).toBe(100);
  });

  it.each([
    [25000, 'Waiting less than 1 min'],
    [180000, 'Waiting 3 min'],
    [239999, 'Waiting 3 min'],
  ])('with no deadline and %i ms waited says "%s", no bar', (waited, words) => {
    const screen = render(
      <OfferTimer
        millisRemaining={null}
        totalMillis={null}
        millisWaited={waited}
      />,
    );

    expect(screen.getByTestId('offer-waiting').props.children).toBe(words);
    expect(screen.queryByTestId('offer-timer-bar')).toBeNull();
  });

  it('draws nothing with neither a deadline nor a waited time', () => {
    const screen = render(
      <OfferTimer millisRemaining={null} totalMillis={null} />,
    );

    expect(screen.toJSON()).toBeNull();
  });

  it('words the time in Greek', async () => {
    await i18n.changeLanguage('el');

    expect(
      render(
        <OfferTimer millisRemaining={56000} totalMillis={60000} />,
      ).getByText('Λήγει σε 56 δευτ.'),
    ).toBeTruthy();
    expect(
      render(
        <OfferTimer millisRemaining={180000} totalMillis={180000} />,
      ).getByText('Λήγει σε 3 λεπτά'),
    ).toBeTruthy();
  });

  it('stops growing at 1.6 times the letter size (AC-14)', () => {
    const screen = render(
      <OfferTimer millisRemaining={56000} totalMillis={60000} />,
    );

    expect(screen.getByText('Ends in 56 s').props.maxFontSizeMultiplier).toBe(
      1.6,
    );
    const waiting = render(
      <OfferTimer
        millisRemaining={null}
        totalMillis={null}
        millisWaited={1000}
      />,
    );
    expect(
      waiting.getByTestId('offer-waiting').props.maxFontSizeMultiplier,
    ).toBe(1.6);
  });
});
