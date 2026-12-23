import { REASON_KEYS } from './earnings';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';

// Spec 0090 moved REASON_KEYS here from TimeWorkedSection; the words behind it are unchanged.
describe('REASON_KEYS', () => {
  it('has a key for every kind of extra pay', () => {
    expect(REASON_KEYS).toEqual({
      CANCELLATION: 'earnings_cancelled_job',
      REASSIGNMENT: 'earnings_reassigned_job',
      // Spec 0068 (AC-5): a dispatch stop payout is never worded as a reassignment.
      DISPATCH_STOP: 'earnings_dispatch_stop',
      WAITING: 'earnings_waiting',
      REMOVAL: 'earnings_removal',
      RETURN_TRIP: 'earnings_return_trip',
      REVIEW: 'earnings_review_correction',
    });
  });

  it.each([
    ['en', en],
    ['el', el],
  ])('every key is worded in %s', (_language, words) => {
    Object.values(REASON_KEYS).forEach(key =>
      expect((words as Record<string, unknown>)[key]).toBeTruthy(),
    );
  });
});
