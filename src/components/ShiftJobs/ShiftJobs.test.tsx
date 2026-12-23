import React from 'react';
import { Text } from 'react-native';
import {
  act,
  cleanup,
  render,
  screen,
  fireEvent,
} from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { ShiftJobs } from './ShiftJobs';
import { WorkedShift } from '@app/types/timeWorked';
import { EarningsShift } from '@app/types/earnings';

// Spec 0090 (AC-5): a shift on Earnings is its title, which opens its figures, breaks and status changes,
// with the jobs under it. These cases came from the old TimeWorkedSection tests.

// The shift with no jobs under it; `open` taps the title, where the figures now are.
const show = (shift: WorkedShift) =>
  render(<ShiftJobs shift={shift as EarningsShift}>{null}</ShiftJobs>);
const open = (shift: WorkedShift) => {
  const view = show(shift);
  fireEvent.press(screen.getByTestId('time-worked-shift'));
  return view;
};

describe('ShiftJobs (specs 0040 AC-11, 0042 AC-6, 0090 AC-5)', () => {
  const sampleShift: WorkedShift = {
    startedAt: '2026-11-20T10:00:00.000Z',
    startedBeforeRange: false,
    endedAt: '2026-11-20T13:12:00.000Z',
    onBreakSince: null,
    workSeconds: 11520, // 3h 12m
    jobSeconds: 7200, // 2h 00m
    paidWaitSeconds: 720, // 12m
    unpaidSeconds: 3600, // 1h 00m
    breaks: [
      {
        startedAt: '2026-11-20T11:00:00.000Z',
        endedAt: '2026-11-20T11:15:00.000Z',
      },
    ],
    moneyCents: 3850,
    lateMoneyCents: 0,
    centsPerHour: 1203,
    currencyCode: 'EUR',
    jobs: [],
    statusChanges: [
      {
        at: '2026-11-20T10:00:00.000Z',
        fromStatus: 'OFFLINE',
        toStatus: 'ONLINE',
        cause: 'RIDER',
        byAdmin: false,
      },
      {
        at: '2026-11-20T13:12:00.000Z',
        fromStatus: 'ONLINE',
        toStatus: 'OFFLINE',
        cause: 'ADMIN',
        byAdmin: true,
      },
      {
        at: '2026-11-20T13:15:00.000Z',
        fromStatus: 'ONLINE',
        toStatus: 'OFFLINE',
        cause: 'CUT_OFF',
        byAdmin: true,
      },
      {
        at: '2026-11-20T13:20:00.000Z',
        fromStatus: 'ONLINE',
        toStatus: 'OFFLINE',
        cause: 'CUT_OFF',
        byAdmin: false,
      },
    ],
  };

  describe('the title and what it opens', () => {
    it('the title names the times and keeps the figures folded', () => {
      show(sampleShift);

      expect(screen.getByText('Shift 12:00 to 15:12')).toBeTruthy();
      expect(screen.queryByTestId('time-worked-shift-details')).toBeNull();
      expect(screen.queryByText(/€38\.50/)).toBeNull();
      expect(screen.queryByText(/Break/)).toBeNull();
    });

    it('opened, it shows time, money, money per hour, the split and the break', () => {
      open(sampleShift);

      expect(screen.getByText('3 h 12 min · €38.50 · €12.03/h')).toBeTruthy();
      expect(
        screen.getByText(
          'Jobs 2 h 0 min · Paid waiting 12 min · Unpaid 1 h 0 min',
        ),
      ).toBeTruthy();
      expect(screen.getByText('Break 13:00 to 13:15')).toBeTruthy();
      expect(screen.queryByText(/added later/)).toBeNull();
    });

    it('an open shift reads "so far" and leaves /h out when there is none', () => {
      const openShift: WorkedShift = {
        ...sampleShift,
        endedAt: null,
        centsPerHour: null,
        breaks: [],
      };
      // Row 231: an open shift seen on a later day names its start day, so "now" is its own day here.
      const now = jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse(openShift.startedAt) + 60 * 60 * 1000);
      open(openShift);
      now.mockRestore();

      expect(screen.getByText('Shift from 12:00, so far')).toBeTruthy();
      expect(screen.getByText('3 h 12 min · €38.50')).toBeTruthy();
      expect(screen.queryByText(/\/h/)).toBeNull();
    });

    it('in Greek the titles read «Βάρδια 12:00 – 15:12» and «Βάρδια από 12:00, μέχρι στιγμής»', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      show(sampleShift);
      expect(screen.getByText('Βάρδια 12:00 – 15:12')).toBeTruthy();
      screen.unmount();

      jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse(sampleShift.startedAt) + 60 * 60 * 1000);
      show({ ...sampleShift, endedAt: null });
      expect(screen.getByText('Βάρδια από 12:00, μέχρι στιγμής')).toBeTruthy();
      cleanup();
      jest.restoreAllMocks();
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    });

    it('a screen reader hears the title as a button that is closed, then expanded', () => {
      show(sampleShift);
      const head = screen.getByRole('button');
      expect(head.props.accessibilityState.expanded).toBe(false);
      fireEvent.press(head);
      expect(screen.getByRole('button').props.accessibilityState.expanded).toBe(
        true,
      );
    });

    it('draws the jobs it is given, with the title closed or open', () => {
      render(
        <ShiftJobs shift={sampleShift as EarningsShift}>
          <Text>a job</Text>
        </ShiftJobs>,
      );
      expect(screen.getByText('a job')).toBeTruthy();
      fireEvent.press(screen.getByTestId('time-worked-shift'));
      expect(screen.getByText('a job')).toBeTruthy();
    });

    it('says "Started before these days" under the closed title when startedBeforeRange is true', () => {
      const earlierShift: WorkedShift = {
        ...sampleShift,
        startedBeforeRange: true,
      };
      show(earlierShift);

      // Seen with the title closed.
      expect(
        screen.getByText(i18n.t('translations:time_worked_started_before')),
      ).toBeTruthy();
    });

    it('renders "Added later: €X.XX" when lateMoneyCents > 0', () => {
      const lateShift: WorkedShift = {
        ...sampleShift,
        lateMoneyCents: 500,
      };
      open(lateShift);

      expect(
        screen.getByText(
          i18n.t('translations:time_worked_added_later', {
            amount: '€5.00',
          }),
        ),
      ).toBeTruthy();
    });

    it('toggles ShiftDetails on press', () => {
      show(sampleShift);

      expect(screen.queryByTestId('time-worked-shift-details')).toBeNull();

      fireEvent.press(screen.getByTestId('time-worked-shift'));
      expect(screen.getByTestId('time-worked-shift-details')).toBeTruthy();

      fireEvent.press(screen.getByTestId('time-worked-shift'));
      expect(screen.queryByTestId('time-worked-shift-details')).toBeNull();
    });

    describe('Break wording under a minute (row 120, decision 75.43)', () => {
      // Clause 1: A break under a minute (endedAt minus startedAt below 60 seconds) reads
      // "Break at HH:MM, under a minute", with HH:MM the break's start in the co-op's clock
      // (Europe/Athens), and it is still shown (never dropped).
      it('renders a break under a minute as "Break at HH:MM, under a minute" and never drops it (clause 1)', () => {
        const shiftWithShortBreak: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:35:10.000Z',
              endedAt: '2026-11-20T11:35:40.000Z', // 30s
            },
          ],
        };
        open(shiftWithShortBreak);

        // Europe/Athens is UTC+2 in November, so 11:35 UTC -> 13:35
        expect(screen.getByText('Break at 13:35, under a minute')).toBeTruthy();
        // Ensure it is not formatted with the UTC hour when run under other zones
        expect(screen.queryByText('Break at 11:35, under a minute')).toBeNull();
      });

      // Clause 2: Longer breaks (60 seconds or more) read as before: "Break HH:MM to HH:MM".
      it('renders longer breaks (60 seconds or more) as "Break HH:MM to HH:MM" (clause 2)', () => {
        const shiftWithLongBreak: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:00:00.000Z',
              endedAt: '2026-11-20T11:15:00.000Z', // 15 min
            },
          ],
        };
        open(shiftWithLongBreak);

        expect(screen.getByText('Break 13:00 to 13:15')).toBeTruthy();
        expect(screen.queryByText(/under a minute/)).toBeNull();
      });

      // Clause 3: A test fails if the same minute wording ("Break 01:35 to 01:35") comes back for a short break.
      it('fails if the same minute wording ("Break HH:MM to HH:MM") comes back for a short break (clause 3)', () => {
        const shiftWithShortBreak: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:35:10.000Z',
              endedAt: '2026-11-20T11:35:40.000Z', // 30s
            },
          ],
        };
        open(shiftWithShortBreak);

        // The old wording "Break 13:35 to 13:35" must not appear
        expect(screen.queryByText('Break 13:35 to 13:35')).toBeNull();
        expect(
          screen.queryByText(/Break \d{2}:\d{2} to \d{2}:\d{2}/),
        ).toBeNull();
        expect(screen.getByText('Break at 13:35, under a minute')).toBeTruthy();
      });

      // Edge: exactly 60 seconds counts as a normal break.
      it('treats a break of exactly 60 seconds as a normal break, not under a minute', () => {
        const shiftWith60sBreak: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:00:00.000Z',
              endedAt: '2026-11-20T11:01:00.000Z', // exactly 60_000 ms
            },
          ],
        };
        open(shiftWith60sBreak);

        expect(screen.getByText('Break 13:00 to 13:01')).toBeTruthy();
        expect(screen.queryByText('Break at 13:00, under a minute')).toBeNull();
        expect(screen.queryByText(/under a minute/)).toBeNull();
      });

      // Edge: a break of 59 seconds inside the same clock minute reads as under a minute.
      it('renders a break of 59 seconds inside the same clock minute as under a minute', () => {
        const shift59sBreak: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:35:00.000Z',
              endedAt: '2026-11-20T11:35:59.000Z', // 59s
            },
          ],
        };
        open(shift59sBreak);

        expect(screen.getByText('Break at 13:35, under a minute')).toBeTruthy();
        expect(screen.queryByText('Break 13:35 to 13:35')).toBeNull();
      });

      // Edge: a short break that crosses a minute boundary (01:35:50 to 01:36:10) still reads as under a minute.
      it('renders a short break that crosses a minute boundary as under a minute', () => {
        const shiftCrossingMinute: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:35:50.000Z',
              endedAt: '2026-11-20T11:36:10.000Z', // 20s
            },
          ],
        };
        open(shiftCrossingMinute);

        expect(screen.getByText('Break at 13:35, under a minute')).toBeTruthy();
        expect(screen.queryByText('Break 13:35 to 13:36')).toBeNull();
      });

      // Edge: a zero length break (start equals end) reads as under a minute.
      it('renders a zero length break (start equals end) as under a minute', () => {
        const shiftZeroLength: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:35:00.000Z',
              endedAt: '2026-11-20T11:35:00.000Z', // 0s
            },
          ],
        };
        open(shiftZeroLength);

        expect(screen.getByText('Break at 13:35, under a minute')).toBeTruthy();
        expect(screen.queryByText('Break 13:35 to 13:35')).toBeNull();
      });

      it('renders both normal and short breaks when a shift has multiple breaks', () => {
        const shiftWithBoth: WorkedShift = {
          ...sampleShift,
          breaks: [
            {
              startedAt: '2026-11-20T11:00:00.000Z',
              endedAt: '2026-11-20T11:15:00.000Z', // 15m
            },
            {
              startedAt: '2026-11-20T11:35:10.000Z',
              endedAt: '2026-11-20T11:35:40.000Z', // 30s
            },
          ],
        };
        open(shiftWithBoth);

        expect(screen.getByText('Break 13:00 to 13:15')).toBeTruthy();
        expect(screen.getByText('Break at 13:35, under a minute')).toBeTruthy();
      });
    });
  });

  describe('status changes', () => {
    it('renders status changes with time, from/to status, and cause', () => {
      open(sampleShift);

      expect(
        screen.getByText(i18n.t('translations:time_worked_details_status')),
      ).toBeTruthy();

      expect(
        screen.getByText(
          i18n.t('translations:time_worked_status_line', {
            time: '12:00',
            from: i18n.t('translations:time_worked_status_OFFLINE'),
            to: i18n.t('translations:time_worked_status_ONLINE'),
            cause: i18n.t('translations:time_worked_cause_RIDER'),
          }),
        ),
      ).toBeTruthy();

      expect(
        screen.getByText(
          i18n.t('translations:time_worked_status_line', {
            time: '15:15',
            from: i18n.t('translations:time_worked_status_ONLINE'),
            to: i18n.t('translations:time_worked_status_OFFLINE'),
            cause: i18n.t('translations:time_worked_cause_CUT_OFF_ADMIN'),
          }),
        ),
      ).toBeTruthy();
    });
  });
});
