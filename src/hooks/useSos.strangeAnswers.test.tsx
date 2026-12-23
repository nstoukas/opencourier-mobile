import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import '@app/localization/i18n';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import { resetSosSenderForTests } from '@app/services/sosSender';
import { loadSosRecord, resetSosStoreForTests } from '@app/services/sosStore';
import { SOS_ACTIVE_CHECK_RETRY_MS, useSos } from './useSos';

// Row 350: the launch check through the real service. Only the client is faked;
// `data` is what axios hands over.
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('@app/services/service', () => ({
  services: {
    sosService: jest
      .requireActual('@app/services/sosService')
      // Through functions, as `mockGet` is not there yet when this runs.
      .default({
        get: (...args: unknown[]) => mockGet(...args),
        post: (...args: unknown[]) => mockPost(...args),
      }),
  },
}));

const PAGE = '<!DOCTYPE html><html><body>Free Wi-Fi: log in</body></html>';
const active = {
  id: 'inc-1',
  state: 'ACTIVE',
  deliveryId: null,
  startedAt: '2026-12-24T10:00:00.000Z',
};
const refusedWith = (status: number, data: unknown) =>
  Object.assign(new Error('Refused'), {
    isAxiosError: true,
    response: { status, data },
  });

describe('useSos: the launch check behind a Wi-Fi login page (row 350)', () => {
  let navigateSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.useFakeTimers();
    resetSosStoreForTests();
    resetSosSenderForTests();
    await AsyncStorage.clear();
    mockGet.mockReset();
    mockPost.mockReset();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
    jest
      .spyOn(navigationRef, 'getCurrentRoute')
      .mockReturnValue({ name: 'Home', key: 'home-1' } as any);
    navigateSpy = jest
      .spyOn(navigationRef, 'navigate')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const flush = () =>
    act(async () => {
      for (let i = 0; i < 30; i++) {
        await Promise.resolve();
      }
    });
  const advance = async (ms: number) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
    await flush();
  };
  const launchChecks = () =>
    mockGet.mock.calls.filter(([path]) => path === 'sos/active').length;

  it.each<[string, () => Promise<unknown>]>([
    ['HTML as 200', () => Promise.resolve({ data: PAGE })],
    ['HTML as 400', () => Promise.reject(refusedWith(400, PAGE))],
    ['HTML as 404', () => Promise.reject(refusedWith(404, PAGE))],
  ])(
    '%s: asked again until the server answers, then the SOS goes on',
    async (_what, page) => {
      mockGet
        .mockImplementationOnce(page)
        .mockImplementationOnce(page)
        .mockResolvedValue({ data: { error: false, result: active } });

      const { result } = renderHook(() => useSos('rider-1'));
      await flush();
      expect(launchChecks()).toBe(1);
      expect(result.current).toBe(false);

      await advance(SOS_ACTIVE_CHECK_RETRY_MS);
      expect(launchChecks()).toBe(2);
      expect(navigateSpy).not.toHaveBeenCalled();

      await advance(SOS_ACTIVE_CHECK_RETRY_MS);
      expect(launchChecks()).toBe(3);
      expect((await loadSosRecord('rider-1'))?.incidentId).toBe('inc-1');
      expect(navigateSpy).toHaveBeenCalledWith(RootScreen.Sos);
      expect(result.current).toBe(true);
    },
  );

  it.each<[string, unknown]>([
    ['an empty body', ''],
    ['a null result', { error: false, result: null }],
  ])('%s: no SOS, and not asked again', async (_what, data) => {
    mockGet.mockResolvedValue({ data });

    const { result } = renderHook(() => useSos('rider-1'));
    await flush();
    await advance(SOS_ACTIVE_CHECK_RETRY_MS * 3);

    expect(launchChecks()).toBe(1);
    expect(result.current).toBe(false);
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
