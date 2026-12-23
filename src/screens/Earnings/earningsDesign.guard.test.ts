import fs from 'fs';
import path from 'path';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';

// Spec 0090 (AC-21, AC-23): a scan of the source, so it fails the moment an old piece comes back on the
// screens of this row, or the payout screen and the old parts return.

const src = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(src, file), 'utf-8');

const FILES = [
  'screens/Earnings/Earnings.tsx',
  'screens/EarningsDelivery/EarningsDelivery.tsx',
  'screens/Statements/Statements.tsx',
  'components/PeriodPicker/PeriodPicker.tsx',
  'components/EarningsSummary/EarningsSummary.tsx',
  'components/ShiftJobs/ShiftJobs.tsx',
  'components/EarningsRow/EarningsRow.tsx',
  'components/CoopWeek/CoopWeek.tsx',
  'components/LoadingBlocks/LoadingBlocks.tsx',
  'components/PayLines/PayLines.tsx',
  'components/JobTimeline/JobTimeline.tsx',
  'components/ReviewBox/ReviewBox.tsx',
  'components/WhyYouSection/WhyYouSection.tsx',
  'components/MonthCalendar/MonthCalendar.tsx',
  'components/MonthCalendar/MonthCalendar.styles.ts',
];

describe('spec 0090 guard', () => {
  it.each(FILES)('%s uses no old colour, gradient, Back or alert', file => {
    const code = read(file);
    expect(code).not.toMatch(/\bColors\b/);
    expect(code).not.toMatch(/Gradient/);
    expect(code).not.toMatch(/BackNavButton/);
    expect(code).not.toMatch(/Alert\.alert/);
    // A colour comes from a token, never written out.
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  it.each([
    'screens/PayoutActivity',
    'components/NoPayoutActivity',
    'components/StatementsSection',
    'components/TimeWorkedSection',
  ])('%s is gone', folder => {
    expect(fs.existsSync(path.join(src, folder))).toBe(false);
  });

  it.each([
    ['en', en],
    ['el', el],
  ])('the payout words are gone in %s', (_language, words) => {
    for (const key of [
      'payout_activity',
      'no_payout_activity',
      'no_payout_activity_more',
    ]) {
      expect(Object.keys(words)).not.toContain(key);
    }
  });
});
