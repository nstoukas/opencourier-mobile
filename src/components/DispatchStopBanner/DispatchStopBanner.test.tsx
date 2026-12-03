import React from 'react';
import { cleanup, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { DispatchStopBanner } from './DispatchStopBanner';
import { useDispatchState } from '@app/hooks/useDispatchState';
import { styles } from './DispatchStopBanner.styles';
import { dispatchStopSentence } from '@app/utilities/dispatchStopSentence';

jest.mock('@app/hooks/useDispatchState', () => ({
  useDispatchState: jest.fn(),
}));

describe('DispatchStopBanner (spec 0014 AC-7, review fix af6d39c)', () => {
  const mockCurrent = {
    reason: 'HEAT' as const,
    startsAt: '2026-11-01T10:00:00Z',
    endsAt: '2026-11-01T15:00:00Z',
    message: 'Dispatch is stopped until 17:00 (heat).',
  };

  const mockNext = {
    reason: 'STORM' as const,
    startsAt: '2026-11-01T18:00:00Z',
    endsAt: null,
    message: 'Dispatch stops today 18:00 (storm).',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing when data is undefined or has neither current nor next stop', () => {
    (useDispatchState as jest.Mock).mockReturnValue({ data: undefined });
    const { toJSON, rerender } = render(<DispatchStopBanner />);
    expect(toJSON()).toBeNull();
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();

    (useDispatchState as jest.Mock).mockReturnValue({
      data: { current: null, next: null },
    });
    rerender(<DispatchStopBanner />);
    expect(toJSON()).toBeNull();
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
  });

  it('with current stop: renders "Dispatch stopped", current.message, and alert role', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: {
        current: mockCurrent,
        next: null,
      },
    });

    render(<DispatchStopBanner />);

    const banner = screen.getByTestId('dispatch-stop-banner');
    expect(banner).toBeTruthy();
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(
      screen.getByText('Dispatch is stopped until 17:00 (heat).'),
    ).toBeTruthy();

    const card = banner.children[0] as any;
    expect(card.props.accessibilityRole).toBe('alert');
    // Card uses stopped style
    expect(card.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining(styles.stopped)]),
    );
  });

  it('with only next stop: renders "Dispatch stops soon", next.message, and text role', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: {
        current: null,
        next: mockNext,
      },
    });

    render(<DispatchStopBanner />);

    const banner = screen.getByTestId('dispatch-stop-banner');
    expect(banner).toBeTruthy();
    expect(screen.getByText('Dispatch stops soon')).toBeTruthy();
    expect(
      screen.getByText('Dispatch stops today 18:00 (storm).'),
    ).toBeTruthy();

    const card = banner.children[0] as any;
    expect(card.props.accessibilityRole).toBe('text');
    // Card uses soon style
    expect(card.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining(styles.soon)]),
    );
  });

  it('with both current and next stops: shows current before next', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: {
        current: mockCurrent,
        next: mockNext,
      },
    });

    render(<DispatchStopBanner />);

    const banner = screen.getByTestId('dispatch-stop-banner');
    expect(banner).toBeTruthy();
    // Must show current stop details
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(
      screen.getByText('Dispatch is stopped until 17:00 (heat).'),
    ).toBeTruthy();
    const card = banner.children[0] as any;
    expect(card.props.accessibilityRole).toBe('alert');

    // Must NOT show next stop details
    expect(screen.queryByText('Dispatch stops soon')).toBeNull();
    expect(
      screen.queryByText('Dispatch stops today 18:00 (storm).'),
    ).toBeNull();
  });

  it('passes inFront prop to useDispatchState (defaults to true)', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: { current: mockCurrent, next: null },
    });

    // Default inFront
    const { rerender } = render(<DispatchStopBanner />);
    expect(useDispatchState).toHaveBeenLastCalledWith(true);

    // Explicit inFront = false
    rerender(<DispatchStopBanner inFront={false} />);
    expect(useDispatchState).toHaveBeenLastCalledWith(false);

    // Explicit inFront = true
    rerender(<DispatchStopBanner inFront={true} />);
    expect(useDispatchState).toHaveBeenLastCalledWith(true);
  });

  it('words the stop sentence through dispatchStopSentence in Greek and falls back on an unknown code (row 207)', async () => {
    const nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
    try {
      await i18n.changeLanguage('el');
      const codedStop = {
        ...mockCurrent,
        messageCode: 'DISPATCH_STOPPED_RIDER',
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T14:00:00Z',
        },
      };
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: codedStop, next: null },
      });

      const { rerender, unmount } = render(<DispatchStopBanner />);

      expect(screen.getByText('Παύση διανομών')).toBeTruthy();
      expect(screen.getByText(dispatchStopSentence(codedStop))).toBeTruthy();
      expect(
        screen.getByText(
          'Οι διανομές έχουν σταματήσει έως τις 17:00 (καύσωνας).',
        ),
      ).toBeTruthy();

      // Unknown code falls back to the English message even when the app is in Greek.
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: {
            ...mockCurrent,
            messageCode: 'UNKNOWN_FUTURE_CODE',
            messageParams: {},
          },
          next: null,
        },
      });
      rerender(<DispatchStopBanner />);
      expect(
        screen.getByText('Dispatch is stopped until 17:00 (heat).'),
      ).toBeTruthy();
      // Unmount before restoring language so useTranslation does not trigger an out-of-act update.
      unmount();
    } finally {
      cleanup();
      nowSpy.mockRestore();
      await i18n.changeLanguage('en');
    }
  });

  it('keeps showing the whole sentence (not the short notice body) for timed and open stops in both languages (row 207 follow-up)', async () => {
    const nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
    const timedStop = {
      ...mockCurrent,
      messageCode: 'DISPATCH_STOPPED_RIDER',
      messageParams: {
        reason: 'HEAT',
        until: '2026-07-15T14:00:00Z',
      },
    };
    const openStop = {
      ...mockCurrent,
      endsAt: null,
      message: 'Dispatch is stopped until the co-op restarts it (storm).',
      messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
      messageParams: { reason: 'STORM' },
    };

    try {
      await i18n.changeLanguage('en');
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: timedStop, next: null },
      });
      const { rerender, unmount } = render(<DispatchStopBanner />);
      expect(
        screen.getByText('Dispatch is stopped until 17:00 (heat).'),
      ).toBeTruthy();
      expect(screen.queryByText('Until 17:00 (heat)')).toBeNull();

      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: openStop, next: null },
      });
      rerender(<DispatchStopBanner />);
      expect(
        screen.getByText(
          'Dispatch is stopped until the co-op restarts it (storm).',
        ),
      ).toBeTruthy();
      expect(screen.queryByText('Until restarted (storm)')).toBeNull();

      // Unmount before changing language so useTranslation does not update outside act.
      unmount();

      await i18n.changeLanguage('el');
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: openStop, next: null },
      });
      const elRendered = render(<DispatchStopBanner />);
      expect(
        screen.getByText(
          'Οι διανομές έχουν σταματήσει μέχρι να τις ξεκινήσει ξανά ο συνεταιρισμός (καταιγίδα).',
        ),
      ).toBeTruthy();
      expect(screen.queryByText('Έως την επανέναρξη (καταιγίδα)')).toBeNull();
      elRendered.unmount();
    } finally {
      cleanup();
      nowSpy.mockRestore();
      await i18n.changeLanguage('en');
    }
  });
});
