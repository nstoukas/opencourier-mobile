import { act, cleanup, renderHook } from '@testing-library/react-native';
import { useReportSetAsideJob, useSetAsideJobs } from './setAsideJobs';

// Spec 0084 (AC-18): CancelledJobCard and TakenAwayJobCard report their set-aside job here so
// Home's MapNotices can show it and reopen the card on tap.
describe('setAsideJobs store (spec 0084, AC-18)', () => {
  afterEach(() => {
    // Unmount every reporter so the module store is empty for the next test (row 158).
    cleanup();
  });

  it('publishes a set-aside job while mounted, updates it, and removes it when cleared or unmounted', () => {
    const open = jest.fn();
    const reader = renderHook(() => useSetAsideJobs());
    expect(reader.result.current).toEqual([]);

    const reporter = renderHook(
      ({ job }) => useReportSetAsideJob(job),
      {
        initialProps: {
          job: {
            kind: 'job-cancelled' as const,
            id: 'del-1',
            title: 'Job cancelled',
            line: 'Bring the food back to Ouzeri, then tap here.',
            open,
          } as Parameters<typeof useReportSetAsideJob>[0],
        },
      },
    );

    expect(reader.result.current).toHaveLength(1);
    expect(reader.result.current[0]).toMatchObject({
      kind: 'job-cancelled',
      id: 'del-1',
      title: 'Job cancelled',
    });

    // Tapping the notice invokes the open callback.
    reader.result.current[0].open();
    expect(open).toHaveBeenCalledTimes(1);

    // Passing null removes it from the store.
    act(() => {
      reporter.rerender({ job: null });
    });
    expect(reader.result.current).toEqual([]);

    // Reporting again and unmounting cleans up too.
    act(() => {
      reporter.rerender({
        job: {
          kind: 'job-cancelled',
          id: 'del-2',
          title: 'Job cancelled',
          line: 'Tap here to see it.',
          open,
        },
      });
    });
    expect(reader.result.current).toHaveLength(1);

    act(() => {
      reporter.unmount();
    });
    expect(reader.result.current).toEqual([]);
  });

  it('keeps both job-cancelled and job-taken-away entries simultaneously without overwriting each other', () => {
    const reader = renderHook(() => useSetAsideJobs());

    renderHook(() =>
      useReportSetAsideJob({
        kind: 'job-cancelled',
        id: 'del-c1',
        title: 'Job cancelled',
        line: 'Tap here to see it.',
        open: jest.fn(),
      }),
    );

    renderHook(() =>
      useReportSetAsideJob({
        kind: 'job-taken-away',
        id: 'evt-t1',
        title: 'Given to another rider',
        line: 'Burger Volos · #985ujg',
        open: jest.fn(),
      }),
    );

    expect(reader.result.current.map(j => j.kind)).toEqual([
      'job-cancelled',
      'job-taken-away',
    ]);
  });
});
