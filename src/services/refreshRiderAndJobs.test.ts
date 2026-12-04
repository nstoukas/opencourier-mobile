import { QueryClient } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import { refreshJobsThenRider } from './refreshRiderAndJobs';

// Spec 0066 (row 209, AC-6 & review): reading jobs before the rider prevents a Last call
// accept (which sets status to Offline) from briefly stopping background tracking before the
// new job arrives in cache.
describe('refreshJobsThenRider (spec 0066, row 209, AC-6)', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    // gcTime: Infinity prevents a React Query timer from keeping the Jest worker alive.
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      },
    });
  });

  afterEach(() => {
    queryClient.clear();
    jest.restoreAllMocks();
  });

  it('invalidates inProgressOrders first and waits for it to finish before invalidating user', async () => {
    const order: string[] = [];
    let resolveJobs!: () => void;
    let resolveUser!: () => void;

    jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockImplementation((filters: any) => {
        const key = filters?.queryKey?.[0];
        order.push(key);
        if (key === QueryKeys.inProgressOrders) {
          return new Promise<void>(resolve => {
            resolveJobs = resolve;
          });
        }
        return new Promise<void>(resolve => {
          resolveUser = resolve;
        });
      });

    let finished = false;
    const promise = refreshJobsThenRider(queryClient).then(() => {
      finished = true;
    });

    // Only inProgressOrders has been requested; user must wait until jobs finish
    expect(order).toEqual([QueryKeys.inProgressOrders]);
    expect(finished).toBe(false);

    resolveJobs();
    await Promise.resolve();
    await Promise.resolve();

    // Now user is requested, and the returned promise still awaits it
    expect(order).toEqual([QueryKeys.inProgressOrders, QueryKeys.user]);
    expect(finished).toBe(false);

    resolveUser();
    await promise;
    expect(finished).toBe(true);
  });

  it('rejects and skips user invalidation when inProgressOrders invalidation fails', async () => {
    const calls: string[] = [];
    jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockImplementation((filters: any) => {
        const key = filters?.queryKey?.[0];
        calls.push(key);
        return Promise.reject(new Error('Jobs refresh failed'));
      });

    await expect(refreshJobsThenRider(queryClient)).rejects.toThrow(
      'Jobs refresh failed',
    );
    expect(calls).toEqual([QueryKeys.inProgressOrders]);
  });
});
