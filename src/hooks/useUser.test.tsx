import * as dialog from '@app/services/dialog';
import i18n from '@app/localization/i18n';
import React from 'react';
import { AxiosError } from 'axios';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import useUser from './useUser';

const mockSetUserStatus = jest.fn();
const mockSetDeliverySettings = jest.fn();
const mockGetUser = jest.fn();

jest.mock('@app/services/service', () => ({
  services: {
    userService: {
      getUser: () => mockGetUser(),
      setUserStatus: (...args: any[]) => mockSetUserStatus(...args),
      setDeliverySettings: (...args: any[]) => mockSetDeliverySettings(...args),
      setUserLocation: jest.fn(),
    },
  },
}));

function UserHookHost({
  onRender,
}: {
  onRender: (hook: ReturnType<typeof useUser>) => void;
}) {
  const hook = useUser();
  onRender(hook);
  return null;
}

describe('useUser (M5)', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ id: 'courier-1', status: 'ONLINE' });
    mockSetUserStatus.mockResolvedValue({});
    mockSetDeliverySettings.mockResolvedValue({});
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('updateStatus calls setUserStatus with only the status, preventing react-query context from leaking into options (M5)', async () => {
    let hookResult: ReturnType<typeof useUser> | undefined;

    const root = renderer.create(
      <QueryClientProvider client={queryClient}>
        <UserHookHost
          onRender={h => {
            hookResult = h;
          }}
        />
      </QueryClientProvider>,
    );

    await act(async () => {
      hookResult?.updateStatus('OFFLINE');
      await Promise.resolve();
    });

    expect(mockSetUserStatus).toHaveBeenCalledTimes(1);
    // Explicitly verify only 1 argument was passed: status string, no options or react-query context
    expect(mockSetUserStatus.mock.calls[0]).toHaveLength(1);
    expect(mockSetUserStatus.mock.calls[0][0]).toBe('OFFLINE');
    root.unmount();
  });

  // Row 435: status and delivery-setting mutations reload the rider once via invalidateQueries,
  // and `isSavingDeliverySetting` stays true until that reload resolves.
  it('a status change reads the rider once, not twice (row 435)', async () => {
    let hookResult: ReturnType<typeof useUser> | undefined;
    let root!: renderer.ReactTestRenderer;

    await act(async () => {
      root = renderer.create(
        <QueryClientProvider client={queryClient}>
          <UserHookHost
            onRender={h => {
              hookResult = h;
            }}
          />
        </QueryClientProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(mockGetUser).toHaveBeenCalledTimes(1);
    mockGetUser.mockClear();

    // Deferred reload so a duplicate refetch() would cancel and start a second call.
    let resolveReload!: (user: unknown) => void;
    mockGetUser.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveReload = resolve;
        }),
    );

    await act(async () => {
      hookResult?.updateStatus('OFFLINE');
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    expect(mockGetUser).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveReload({ id: 'courier-1', status: 'OFFLINE' });
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(hookResult?.user?.status).toBe('OFFLINE');
    root.unmount();
  });

  it('a delivery setting change reads the rider once, and isSavingDeliverySetting turns false only after that read answers (row 435)', async () => {
    mockGetUser.mockResolvedValueOnce({
      id: 'courier-1',
      status: 'ONLINE',
      deliverySetting: 'MANUAL',
    });

    let hookResult: ReturnType<typeof useUser> | undefined;
    let root!: renderer.ReactTestRenderer;

    await act(async () => {
      root = renderer.create(
        <QueryClientProvider client={queryClient}>
          <UserHookHost
            onRender={h => {
              hookResult = h;
            }}
          />
        </QueryClientProvider>,
      );
      await new Promise(resolve => setTimeout(resolve, 10));
    });
    expect(mockGetUser).toHaveBeenCalledTimes(1);
    mockGetUser.mockClear();

    let resolveReload!: (user: unknown) => void;
    mockGetUser.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveReload = resolve;
        }),
    );

    await act(async () => {
      hookResult?.updateDeliverySettings('AUTO_ACCEPT' as any);
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    // setDeliverySettings has already resolved, and the rider reload is still in flight:
    // only one getUser request started, and isSavingDeliverySetting must remain true.
    expect(mockSetDeliverySettings).toHaveBeenCalledTimes(1);
    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(hookResult?.isSavingDeliverySetting).toBe(true);

    // Once the reload answers, isSavingDeliverySetting turns false with the saved value already visible.
    await act(async () => {
      resolveReload({
        id: 'courier-1',
        status: 'ONLINE',
        deliverySetting: 'AUTO_ACCEPT',
      });
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(hookResult?.isSavingDeliverySetting).toBe(false);
    expect((hookResult?.user as any)?.deliverySetting).toBe('AUTO_ACCEPT');
    root.unmount();
  });

  // Spec 0086 (AC-20): "could not go Online" comes in the app's dialog.
  it('a refused status change is said in the app’s dialog', async () => {
    const shown = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    mockSetUserStatus.mockRejectedValueOnce(new Error('offline'));
    let hookResult: ReturnType<typeof useUser> | undefined;
    const root = renderer.create(
      <QueryClientProvider client={queryClient}>
        <UserHookHost
          onRender={h => {
            hookResult = h;
          }}
        />
      </QueryClientProvider>,
    );

    await act(async () => {
      hookResult?.updateStatus('ONLINE');
      await new Promise(resolve => setTimeout(resolve, 10));
    });

    expect(shown).toHaveBeenCalledTimes(1);
    expect(shown).toHaveBeenCalledWith({
      title: i18n.t('translations:change_failed_title'),
      body: i18n.t('translations:auth_error_other'),
    });
    shown.mockRestore();
    root.unmount();
  });

  it('no longer returns updateUserLocation (Row 67, Clause 4)', () => {
    let hookResult: ReturnType<typeof useUser> | undefined;

    function DisabledUserHookHost() {
      const hook = useUser(false);
      hookResult = hook;
      return null;
    }

    const testRenderer = renderer.create(
      <QueryClientProvider client={queryClient}>
        <DisabledUserHookHost />
      </QueryClientProvider>,
    );

    // Location updates now happen directly via services.userService.setUserLocation
    // without invalidating user queries or returning a mutation from useUser
    expect((hookResult as any)?.updateUserLocation).toBeUndefined();
    testRenderer.unmount();
  });

  // Row 403: no signal must not read as a failure of the server.
  it.each([
    [
      'no answer at all: there is no connection',
      new AxiosError('Network Error', 'ERR_NETWORK'),
      'translations:pin_no_connection',
    ],
    [
      'an answer with no sentence: the general words',
      new AxiosError('boom', 'ERR_BAD_RESPONSE', undefined, {}, {
        status: 500,
        data: {},
      } as any),
      'translations:auth_error_other',
    ],
    [
      "the server's refusal keeps its own sentence",
      new AxiosError('boom', 'ERR_BAD_REQUEST', undefined, {}, {
        status: 409,
        data: { result: [{ message: 'A sentence of the server.' }] },
      } as any),
      null,
    ],
  ])('%s', async (_name, error, key) => {
    const shown = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    mockSetUserStatus.mockRejectedValueOnce(error);
    let hookResult: ReturnType<typeof useUser> | undefined;
    const root = renderer.create(
      <QueryClientProvider client={queryClient}>
        <UserHookHost
          onRender={h => {
            hookResult = h;
          }}
        />
      </QueryClientProvider>,
    );

    await act(async () => {
      hookResult?.updateStatus('OFFLINE');
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(shown).toHaveBeenCalledWith({
      title: i18n.t('translations:change_failed_title'),
      body: key ? i18n.t(key) : 'A sentence of the server.',
    });
    shown.mockRestore();
    root.unmount();
  });
});

// Spec 0093 (AC-7): the rider is read twice at most.
describe('useUser: reading the rider with no signal', () => {
  it('is tried once more and no more, then reports the error', async () => {
    jest.clearAllMocks();
    mockGetUser.mockRejectedValue(new Error('no signal'));
    // No `retry` here: the hook's own setting is what is under test.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } },
    });
    let last: ReturnType<typeof useUser> | undefined;
    let root!: renderer.ReactTestRenderer;
    await act(async () => {
      root = renderer.create(
        <QueryClientProvider client={queryClient}>
          <UserHookHost onRender={h => (last = h)} />
        </QueryClientProvider>,
      );
    });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50));
    });

    expect(mockGetUser).toHaveBeenCalledTimes(2);
    expect(last!.isUserError).toBe(true);
    expect((last!.userError as Error).message).toBe('no signal');

    act(() => root.unmount());
    queryClient.clear();
  });
});
