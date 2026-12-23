import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { CoopWeek } from './CoopWeek';
import { CoopTotals } from '@app/types/timeWorked';

// Spec 0040 (AC-12) and spec 0090 (AC-7): "Co-op this week", this week and last week. With too few riders
// only the sentence is shown, never a figure. Moved from the old TimeWorkedSection tests.
describe('CoopWeek', () => {
  const figures = {
    weekStart: '2026-11-16',
    tooFewRiders: false as const,
    workSeconds: 152100, // 42 h 15 min
    unpaidShare: 0.25,
    centsPerHour: 1250 as number | null,
  };
  const totals: CoopTotals = {
    thisWeek: figures,
    lastWeek: { weekStart: '2026-11-09', tooFewRiders: true },
  };

  afterEach(async () => {
    screen.unmount();
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  const line = (share: string, rate: string) =>
    `42 h 15 min worked · ${share} unpaid · ${rate}`;

  it('shows the title and both weeks, the figures of one and the sentence of the other', () => {
    render(<CoopWeek totals={totals} currencyCode="EUR" />);

    expect(screen.getByTestId('coop-week-card')).toBeTruthy();
    expect(screen.getByText('Co-op this week')).toBeTruthy();
    expect(screen.getByText('This week')).toBeTruthy();
    expect(screen.getByText('Last week')).toBeTruthy();
    expect(screen.getByText(line('25%', '€12.50/h'))).toBeTruthy();
    expect(
      screen.getByText('Too few riders this week to show figures'),
    ).toBeTruthy();
  });

  it('a week with too few riders shows no figure', () => {
    render(
      <CoopWeek
        totals={{ thisWeek: totals.lastWeek, lastWeek: totals.lastWeek }}
        currencyCode="EUR"
      />,
    );

    expect(
      screen.getAllByText('Too few riders this week to show figures'),
    ).toHaveLength(2);
    expect(screen.queryByText(/unpaid|€|%/)).toBeNull();
  });

  it('shows "—" for the rate when there is none', () => {
    render(
      <CoopWeek
        totals={{
          ...totals,
          thisWeek: { ...figures, centsPerHour: null },
        }}
        currencyCode="EUR"
      />,
    );

    expect(screen.getByText(line('25%', '—'))).toBeTruthy();
  });

  it('is in Greek in Greek', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    render(<CoopWeek totals={totals} currencyCode="EUR" />);

    expect(screen.getByText('Ο συνεταιρισμός αυτή την εβδομάδα')).toBeTruthy();
    expect(screen.getByText('Αυτή η εβδομάδα')).toBeTruthy();
    expect(screen.getByText('Προηγούμενη εβδομάδα')).toBeTruthy();
  });
});
