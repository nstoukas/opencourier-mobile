import React from 'react';
import {
  cleanup,
  render,
  screen,
  fireEvent,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { ShiftDetails, ShiftRow } from './TimeWorkedSection';
import { WorkedShift } from '@app/types/timeWorked';

// Row 231: a shift over midnight reads as one shift. Its head names both days, and its breaks and
// status changes carry their day when it is not the shift's start day (the co-op's day, Europe/Athens,
// UTC+2 in December). A shift inside one day reads exactly as before.

// A plain string as an exact-start pattern (the head line goes on with " · 4h10 · €…").
const startsWith = (text: string) =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( · |$)`);

// Every Text's whole string, in the order drawn.
const textsOnScreen = (): string[] => {
  const out: string[] = [];
  const walk = (node: any) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node && typeof node === 'object') {
      if (node.type === 'Text') {
        out.push(
          (node.children ?? [])
            .filter((c: unknown) => typeof c === 'string')
            .join(''),
        );
      }
      walk(node.children);
    }
  };
  walk(screen.toJSON());
  return out;
};

// Wed 2 Dec 22:00 to Thu 3 Dec 02:10, Athens.
const spanning: WorkedShift = {
  startedAt: '2026-12-02T20:00:00.000Z',
  startedBeforeRange: false,
  endedAt: '2026-12-03T00:10:00.000Z',
  onBreakSince: null,
  workSeconds: 15000, // 4h10
  jobSeconds: 7200,
  paidWaitSeconds: 0,
  unpaidSeconds: 7800,
  breaks: [
    // On the start day: Wed 23:00 to 23:15 Athens.
    {
      startedAt: '2026-12-02T21:00:00.000Z',
      endedAt: '2026-12-02T21:15:00.000Z',
    },
    // On the next day: Thu 01:00 to 01:20 Athens.
    {
      startedAt: '2026-12-02T23:00:00.000Z',
      endedAt: '2026-12-02T23:20:00.000Z',
    },
    // Under a minute, on the next day: Thu 01:40 Athens.
    {
      startedAt: '2026-12-02T23:40:00.000Z',
      endedAt: '2026-12-02T23:40:30.000Z',
    },
  ],
  moneyCents: 1200,
  lateMoneyCents: 0,
  centsPerHour: 288,
  currencyCode: 'EUR',
  jobs: [],
  // Oldest first, as the server sends them (worked-shifts.ts sorts by time).
  statusChanges: [
    {
      at: '2026-12-02T20:00:00.000Z', // Wed 22:00
      fromStatus: 'OFFLINE',
      toStatus: 'ONLINE',
      cause: 'RIDER',
      byAdmin: false,
    },
    {
      at: '2026-12-02T23:00:00.000Z', // Thu 01:00
      fromStatus: 'ONLINE',
      toStatus: 'OFFLINE',
      cause: 'RIDER',
      byAdmin: false,
    },
    {
      at: '2026-12-02T23:20:00.000Z', // Thu 01:20
      fromStatus: 'OFFLINE',
      toStatus: 'ONLINE',
      cause: 'RIDER',
      byAdmin: false,
    },
    {
      at: '2026-12-03T00:10:00.000Z', // Thu 02:10
      fromStatus: 'ONLINE',
      toStatus: 'OFFLINE',
      cause: 'ADMIN',
      byAdmin: true,
    },
  ],
};

// Wed 2 Dec 12:00 to 16:00, Athens: one day.
const oneDay: WorkedShift = {
  ...spanning,
  startedAt: '2026-12-02T10:00:00.000Z',
  endedAt: '2026-12-02T14:00:00.000Z',
  workSeconds: 14400,
  breaks: [
    {
      startedAt: '2026-12-02T11:00:00.000Z',
      endedAt: '2026-12-02T11:15:00.000Z',
    },
  ],
  statusChanges: [
    {
      at: '2026-12-02T10:00:00.000Z',
      fromStatus: 'OFFLINE',
      toStatus: 'ONLINE',
      cause: 'RIDER',
      byAdmin: false,
    },
    {
      at: '2026-12-02T14:00:00.000Z',
      fromStatus: 'ONLINE',
      toStatus: 'OFFLINE',
      cause: 'RIDER',
      byAdmin: false,
    },
  ],
};

const useGreek = async () => {
  await i18n.changeLanguage('el');
  setAppLocale('el');
};

describe('Row 231: a shift spanning days reads as one shift (TimeWorkedSection)', () => {
  afterEach(async () => {
    // Unmount first, so switching the language back redraws nothing outside act().
    cleanup();
    jest.restoreAllMocks();
    // jest.setup.js pins English; hand it back.
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  describe('ShiftRow head', () => {
    it('a shift over midnight names both days in its head (English)', () => {
      render(<ShiftRow shift={spanning} />);
      expect(
        screen.getByText(startsWith('Wed 2 Dec 22:00 to Thu 3 Dec 02:10')),
      ).toBeTruthy();
      // Never the old dayless "22:00 to 02:10".
      expect(screen.queryByText(startsWith('22:00 to 02:10'))).toBeNull();
    });

    it('a shift over midnight names both days in its head (Greek)', async () => {
      await useGreek();
      render(<ShiftRow shift={spanning} />);
      expect(
        screen.getByText(startsWith('Τετ 2 Δεκ 22:00 – Πεμ 3 Δεκ 02:10')),
      ).toBeTruthy();
      expect(screen.queryByText(startsWith('22:00 – 02:10'))).toBeNull();
    });

    it('a shift inside one day keeps its two plain clock times, in both languages', async () => {
      render(<ShiftRow shift={oneDay} />);
      expect(screen.getByText(startsWith('12:00 to 16:00'))).toBeTruthy();
      expect(screen.queryByText(/Wed 2 Dec/)).toBeNull();
      screen.unmount();

      await useGreek();
      render(<ShiftRow shift={oneDay} />);
      expect(screen.getByText(startsWith('12:00 – 16:00'))).toBeTruthy();
      expect(screen.queryByText(/Τετ 2 Δεκ/)).toBeNull();
    });

    it('an open shift seen on a later day names its start day (English and Greek)', async () => {
      const open: WorkedShift = { ...spanning, endedAt: null };
      // "Now" is Thu 3 Dec 10:00 Athens, the day after the start.
      jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse('2026-12-03T08:00:00.000Z'));
      render(<ShiftRow shift={open} />);
      expect(
        screen.getByText(startsWith('From Wed 2 Dec 22:00, still open')),
      ).toBeTruthy();
      screen.unmount();

      await useGreek();
      render(<ShiftRow shift={open} />);
      expect(
        screen.getByText(startsWith('Έναρξη Τετ 2 Δεκ 22:00, ακόμη ανοιχτή')),
      ).toBeTruthy();
    });

    it('an open shift seen on its own start day keeps the plain clock time', () => {
      const open: WorkedShift = { ...spanning, endedAt: null };
      // "Now" is Wed 2 Dec 23:30 Athens, the start day.
      jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse('2026-12-02T21:30:00.000Z'));
      render(<ShiftRow shift={open} />);
      expect(
        screen.getByText(startsWith('From 22:00, still open')),
      ).toBeTruthy();
      expect(screen.queryByText(/Wed 2 Dec/)).toBeNull();
    });
  });

  describe('ShiftRow breaks', () => {
    it('a break on a later day carries its day; one on the start day does not (English)', () => {
      render(<ShiftRow shift={spanning} />);
      expect(screen.getByText('Break 23:00 to 23:15')).toBeTruthy();
      expect(
        screen.getByText('Break Thu 3 Dec 01:00 to Thu 3 Dec 01:20'),
      ).toBeTruthy();
      expect(
        screen.getByText('Break at Thu 3 Dec 01:40, under a minute'),
      ).toBeTruthy();
      // Never the dayless line for the second day's break.
      expect(screen.queryByText('Break 01:00 to 01:20')).toBeNull();
    });

    it('a break on a later day carries its day; one on the start day does not (Greek)', async () => {
      await useGreek();
      render(<ShiftRow shift={spanning} />);
      expect(screen.getByText('Διάλειμμα 23:00 – 23:15')).toBeTruthy();
      expect(
        screen.getByText('Διάλειμμα Πεμ 3 Δεκ 01:00 – Πεμ 3 Δεκ 01:20'),
      ).toBeTruthy();
      expect(
        screen.getByText('Διάλειμμα Πεμ 3 Δεκ 01:40, κάτω από ένα λεπτό'),
      ).toBeTruthy();
    });
  });

  describe('ShiftDetails status changes', () => {
    const line = (time: string, from: string, to: string, cause: string) =>
      i18n.t('translations:time_worked_status_line', {
        time,
        from: i18n.t(`translations:time_worked_status_${from}`),
        to: i18n.t(`translations:time_worked_status_${to}`),
        cause: i18n.t(`translations:time_worked_cause_${cause}`),
      });

    it('a change on a later day carries its date, one on the start day does not (English)', () => {
      render(<ShiftDetails shift={spanning} />);
      expect(screen.getByText('22:00 Offline to Online, by you')).toBeTruthy();
      expect(
        screen.getByText('Thu 3 Dec 01:00 Online to Offline, by you'),
      ).toBeTruthy();
      expect(
        screen.getByText('Thu 3 Dec 02:10 Online to Offline, by an admin'),
      ).toBeTruthy();
      expect(screen.queryByText(/^01:00 /)).toBeNull();
    });

    it('a change on a later day carries its date, one on the start day does not (Greek)', async () => {
      await useGreek();
      render(<ShiftDetails shift={spanning} />);
      expect(
        screen.getByText('22:00 Εκτός σύνδεσης → Σε σύνδεση, από εσάς'),
      ).toBeTruthy();
      expect(
        screen.getByText(
          'Πεμ 3 Δεκ 01:00 Σε σύνδεση → Εκτός σύνδεσης, από εσάς',
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(
          'Πεμ 3 Δεκ 02:10 Σε σύνδεση → Εκτός σύνδεσης, από διαχειριστή',
        ),
      ).toBeTruthy();
    });

    it('lists the changes oldest first, each with its day where it differs', () => {
      render(<ShiftDetails shift={spanning} />);
      const shown = textsOnScreen().filter(
        text => text !== i18n.t('translations:time_worked_details_status'),
      );
      expect(shown).toEqual([
        line('22:00', 'OFFLINE', 'ONLINE', 'RIDER'),
        line('Thu 3 Dec 01:00', 'ONLINE', 'OFFLINE', 'RIDER'),
        line('Thu 3 Dec 01:20', 'OFFLINE', 'ONLINE', 'RIDER'),
        line('Thu 3 Dec 02:10', 'ONLINE', 'OFFLINE', 'ADMIN'),
      ]);
    });

    it('a shift inside one day lists its changes with plain clock times', () => {
      render(<ShiftDetails shift={oneDay} />);
      expect(screen.getByText('12:00 Offline to Online, by you')).toBeTruthy();
      expect(screen.getByText('16:00 Online to Offline, by you')).toBeTruthy();
    });

    it('the row opened shows the dated changes under the dated head', () => {
      render(<ShiftRow shift={spanning} />);
      fireEvent.press(screen.getByTestId('time-worked-shift'));
      expect(
        screen.getByText('Thu 3 Dec 01:20 Offline to Online, by you'),
      ).toBeTruthy();
    });
  });
});
