import { Query } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import { shouldKeepQuery } from './queryPersistence';

// Spec 0070 (AC-6): taken away entries are saved on the phone so the card survives a restart with no signal.
describe('queryPersistence keeps takenAwayJobs (spec 0070, AC-6)', () => {
  const makeQuery = (
    key: string,
    data: unknown,
    status: 'success' | 'error' | 'pending' = 'success',
  ): Query =>
    ({ queryKey: [key], state: { status, data } } as unknown as Query);

  it("QueryKeys.takenAwayJobs is 'takenAwayJobs'", () => {
    expect(QueryKeys.takenAwayJobs).toBe('takenAwayJobs');
  });

  it('keeps takenAwayJobs when data is defined, whatever its status (including offline error)', () => {
    const payload = [
      {
        id: 'evt-1',
        deliveryId: 'cmxjdm95i00cuijayol985ujg',
        restaurantName: 'Ouzeri Volos',
        kind: 'REASSIGNED',
        payAmount: 450,
      },
    ];

    expect(
      shouldKeepQuery(makeQuery(QueryKeys.takenAwayJobs, payload, 'success')),
    ).toBe(true);
    // A failed refetch offline still holds the previous list; must not be dropped.
    expect(
      shouldKeepQuery(makeQuery(QueryKeys.takenAwayJobs, payload, 'error')),
    ).toBe(true);
    expect(
      shouldKeepQuery(makeQuery(QueryKeys.takenAwayJobs, payload, 'pending')),
    ).toBe(true);
  });

  it('drops takenAwayJobs when data is undefined', () => {
    expect(
      shouldKeepQuery(makeQuery(QueryKeys.takenAwayJobs, undefined, 'success')),
    ).toBe(false);
    expect(
      shouldKeepQuery(makeQuery(QueryKeys.takenAwayJobs, undefined, 'error')),
    ).toBe(false);
  });
});
