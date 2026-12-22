// Spec 0085 (AC-9, AC-11): the red box on the offer.
import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import '@app/localization/i18n';
import { color } from '@app/styles/theme';
import { AnswerProblem } from '@app/services/offerAnswerResult';
import { OfferAnswerError } from './OfferAnswerError';

describe('OfferAnswerError (spec 0085, AC-9, AC-11)', () => {
  let announce: jest.SpyInstance;

  beforeEach(() => {
    announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    announce.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // A new object each time, as each failure is: the box remembers the last one it read out.
  let problem: AnswerProblem;
  beforeEach(() => {
    problem = {
      offerKeys: ['a@1'],
      title: 'Your answer was not sent',
      line: 'Hold the button again.',
    };
  });

  it('shows the title and the line in a red box', () => {
    const screen = render(<OfferAnswerError problem={problem} />);

    expect(screen.getByText('Your answer was not sent')).toBeTruthy();
    expect(screen.getByText('Hold the button again.')).toBeTruthy();
    const box = StyleSheet.flatten(
      screen.getByTestId('offer-answer-error').props.style,
    );
    expect(box.borderColor).toBe(color.destructive);
    expect(box.backgroundColor).toBe(color['destructive-soft']);
  });

  it('is read out once when it appears, and again only for a new failure', () => {
    const screen = render(<OfferAnswerError problem={problem} />);
    screen.rerender(<OfferAnswerError problem={problem} />);

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(
      'Your answer was not sent. Hold the button again.',
    );

    screen.rerender(<OfferAnswerError problem={{ ...problem }} />);
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('does not read the same failure again when the box is drawn anew (paging away and back)', () => {
    render(<OfferAnswerError problem={problem} />).unmount();

    render(<OfferAnswerError problem={problem} />);

    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('reads the title alone when there is no line', () => {
    render(<OfferAnswerError problem={{ offerKeys: [], title: 'Refused' }} />);

    expect(announce).toHaveBeenCalledWith('Refused');
  });
});
