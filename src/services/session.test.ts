import axios, {
  AxiosError,
  AxiosHeaders,
  InternalAxiosRequestConfig,
} from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as dialog from './dialog';
import {
  saveSession,
  refreshSession,
  endExpiredSession,
  clearRiderDataOnPhone,
  onResponseError,
  installSessionRefresh,
} from './session';
import { resetSessionStoreForTests } from './sessionStore';
import {
  clearDeclineFailed,
  isDeclineFailed,
  markDeclineFailed,
  offerKeyOf,
} from './offerPush/answeredOffers';
import { queryClient } from './queryClient';
import { StackActions } from '@react-navigation/native';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import { cancelAllOfferAlerts } from './offerPush/offerAlert';
import i18n from '@app/localization/i18n';

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return {
    ...actual,
    post: jest.fn(),
  };
});
jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Puts a readable login in the phone's storage by hand, as an app from before spec 0118 left it, and empties the
// copy the app keeps in memory, as a new start of the app does. Without an access token the app sees no login
// at all (spec 0118, "Half a login"), so both are always stored.
const storedLogin = async (accessToken: string, refreshToken: string) => {
  await AsyncStorage.multiSet([
    ['token', accessToken],
    ['refreshToken', refreshToken],
  ]);
  resetSessionStoreForTests();
};

describe('session service (Row 66, Clause 3)', () => {
  let mockHttp: any;
  let dialogSpy: jest.SpyInstance;
  let resetQueriesSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    // A login, so what an earlier test was told does not silence this one (spec 0093, AC-13).
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await AsyncStorage.clear();
    // The copy of the login the app keeps in memory goes too, as at a new start of the app (spec 0118).
    resetSessionStoreForTests();
    await clearDeclineFailed();

    mockHttp = jest.fn() as any;
    mockHttp.defaults = {
      baseURL: 'http://localhost:3000/api/courier/v1/',
      headers: {
        common: {} as Record<string, string | undefined>,
      },
    };
    mockHttp.interceptors = {
      response: {
        use: jest.fn(),
      },
    };

    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    resetQueriesSpy = jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
  });

  afterEach(() => {
    dialogSpy.mockRestore();
    resetQueriesSpy.mockRestore();
  });

  describe('saveSession', () => {
    it('saves both accessToken and refreshToken to AsyncStorage and sets Authorization header', async () => {
      await saveSession('new-access-token', 'new-refresh-token', mockHttp);

      expect(mockHttp.defaults.headers.common.Authorization).toBe(
        'Bearer new-access-token',
      );

      const savedToken = await AsyncStorage.getItem('token');
      const savedRefreshToken = await AsyncStorage.getItem('refreshToken');
      expect(savedToken).toBe('new-access-token');
      expect(savedRefreshToken).toBe('new-refresh-token');
    });
  });

  describe('refreshSession', () => {
    it('throws when no refresh token is saved in AsyncStorage', async () => {
      await expect(refreshSession(mockHttp)).rejects.toThrow(
        'No refresh token saved',
      );
    });

    it('makes exactly one POST to <baseURL>/auth/refresh-tokens with x-refresh-token header and saves new session', async () => {
      await storedLogin('saved-access', 'old-refresh-token');

      (axios.post as jest.Mock).mockResolvedValueOnce({
        data: {
          result: {
            session: {
              accessToken: 'renewed-access-token',
              refreshToken: 'renewed-refresh-token',
            },
          },
        },
      });

      const token = await refreshSession(mockHttp);

      expect(token).toBe('renewed-access-token');
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(axios.post).toHaveBeenCalledWith(
        'http://localhost:3000/api/courier/v1/auth/refresh-tokens',
        undefined,
        {
          headers: { 'x-refresh-token': 'old-refresh-token' },
          timeout: 10000,
        },
      );

      // Verify new tokens saved
      expect(mockHttp.defaults.headers.common.Authorization).toBe(
        'Bearer renewed-access-token',
      );
      expect(await AsyncStorage.getItem('token')).toBe('renewed-access-token');
      expect(await AsyncStorage.getItem('refreshToken')).toBe(
        'renewed-refresh-token',
      );
    });

    it('two requests failing together share ONE refresh call', async () => {
      await storedLogin('saved-access', 'shared-refresh-token');

      let resolveRefresh: (val: any) => void;
      const refreshPromise = new Promise(resolve => {
        resolveRefresh = resolve;
      });

      (axios.post as jest.Mock).mockReturnValueOnce(refreshPromise);

      // Trigger two refreshSession calls concurrently
      const call1 = refreshSession(mockHttp);
      const call2 = refreshSession(mockHttp);

      resolveRefresh!({
        data: {
          result: {
            session: {
              accessToken: 'shared-new-token',
              refreshToken: 'shared-new-refresh',
            },
          },
        },
      });

      const [res1, res2] = await Promise.all([call1, call2]);

      expect(res1).toBe('shared-new-token');
      expect(res2).toBe('shared-new-token');
      // Exactly ONE post to refresh-tokens was made
      expect(axios.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('endExpiredSession', () => {
    it('removes token and refreshToken, clears Authorization, cancels alerts, resets queries, and shows the dialog', async () => {
      await storedLogin('stale-token', 'stale-refresh');
      mockHttp.defaults.headers.common.Authorization = 'Bearer stale-token';

      await endExpiredSession(mockHttp);

      expect(await AsyncStorage.getItem('token')).toBeNull();
      expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
      expect(mockHttp.defaults.headers.common.Authorization).toBeUndefined();
      expect(cancelAllOfferAlerts).toHaveBeenCalledTimes(1);
      expect(resetQueriesSpy).toHaveBeenCalledTimes(1);

      expect(dialogSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: i18n.t('translations:session_ended_title'),
          body: i18n.t('translations:session_ended_body'),
        }),
      );
    });

    it('dispatches StackActions.replace to Auth when current route is Loading (Clause 9)', async () => {
      jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
      jest.spyOn(navigationRef, 'getCurrentRoute').mockReturnValue({
        name: RootScreen.Loading,
        key: 'loading-key',
      });
      const dispatchSpy = jest
        .spyOn(navigationRef, 'dispatch')
        .mockImplementation(() => {});

      await endExpiredSession(mockHttp);

      expect(dispatchSpy).toHaveBeenCalledWith(
        StackActions.replace(RootScreen.Auth),
      );
    });

    it('does not dispatch replace when current route is not Loading', async () => {
      jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
      jest.spyOn(navigationRef, 'getCurrentRoute').mockReturnValue({
        name: RootScreen.Main,
        key: 'main-key',
      });
      const dispatchSpy = jest
        .spyOn(navigationRef, 'dispatch')
        .mockImplementation(() => {});

      await endExpiredSession(mockHttp);

      expect(dispatchSpy).not.toHaveBeenCalled();
    });
  });

  describe('clearRiderDataOnPhone (Row 131, Point 9)', () => {
    it('empties decline failed offers from memory and storage', async () => {
      const key = offerKeyOf('del-clear-rider-data', '2026-11-23T10:00:00Z');
      markDeclineFailed(key);
      expect(isDeclineFailed(key)).toBe(true);
      expect(
        await AsyncStorage.getItem('decline_failed_offer_ids'),
      ).not.toBeNull();

      await clearRiderDataOnPhone(mockHttp);

      expect(isDeclineFailed(key)).toBe(false);
      expect(await AsyncStorage.getItem('decline_failed_offer_ids')).toBeNull();
    });
  });

  describe('onResponseError', () => {
    const makeError = (
      status: number,
      url: string,
      hasAuth = true,
      retried = false,
    ): AxiosError => {
      const headers = new AxiosHeaders();
      if (hasAuth) {
        headers.set('Authorization', 'Bearer current-token');
      }
      const config: InternalAxiosRequestConfig & { sessionRetried?: boolean } =
        {
          url,
          headers,
          sessionRetried: retried,
        } as any;

      const error = new Error(
        'Request failed with status ' + status,
      ) as AxiosError;
      error.config = config;
      error.response = {
        status,
        data: {},
        statusText: 'Unauthorized',
        headers: {},
        config,
      };
      return error;
    };

    it('retries original request once with new token when 401 occurs with Authorization', async () => {
      await storedLogin('saved-access', 'valid-refresh');

      (axios.post as jest.Mock).mockResolvedValueOnce({
        data: {
          result: {
            session: {
              accessToken: 'fresh-token',
              refreshToken: 'fresh-refresh',
            },
          },
        },
      });

      mockHttp.mockResolvedValueOnce({ data: { success: true } });

      const err = makeError(401, 'courier/orders');
      const errorHandler = onResponseError(mockHttp);

      const response = await errorHandler(err);

      expect(response).toEqual({ data: { success: true } });
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(mockHttp).toHaveBeenCalledTimes(1);
      const retriedConfig = mockHttp.mock.calls[0][0];
      expect(retriedConfig.headers.Authorization).toBe('Bearer fresh-token');
      expect(retriedConfig.sessionRetried).toBe(true);
    });

    it('does NOT refresh and rejects immediately when request url ends with auth/login or auth/refresh-tokens (even with query params) (spec 0013 AC-7)', async () => {
      await storedLogin('saved-access', 'existing-refresh-token');
      (axios.post as jest.Mock).mockResolvedValue({
        data: {
          result: {
            session: {
              accessToken: 'new-token',
              refreshToken: 'new-refresh-token',
            },
          },
        },
      });

      const errorHandler = onResponseError(mockHttp);

      for (const path of [
        'auth/login',
        'auth/login?x=1',
        'auth/refresh-tokens',
      ]) {
        const err = makeError(401, path);
        await expect(errorHandler(err)).rejects.toBe(err);
      }
      expect(axios.post).not.toHaveBeenCalled();
      expect(dialogSpy).not.toHaveBeenCalled();
    });

    it('does not treat auth/register as a session path; attempts renewal on 401 (spec 0013 AC-7)', async () => {
      await storedLogin('saved-access', 'valid-refresh-token');
      (axios.post as jest.Mock).mockResolvedValueOnce({
        data: {
          result: {
            session: {
              accessToken: 'renewed-token',
              refreshToken: 'renewed-refresh',
            },
          },
        },
      });
      mockHttp.mockResolvedValueOnce({ data: { success: true } });

      const err = makeError(401, 'auth/register');
      const errorHandler = onResponseError(mockHttp);

      const response = await errorHandler(err);
      expect(response).toEqual({ data: { success: true } });
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(mockHttp).toHaveBeenCalledTimes(1);
    });

    it('refreshes and retries when url contains auth/login as prefix but ends with something else (e.g. auth/login-history)', async () => {
      await storedLogin('saved-access', 'valid-refresh-token');
      (axios.post as jest.Mock).mockResolvedValueOnce({
        data: {
          result: {
            session: {
              accessToken: 'renewed-token',
              refreshToken: 'renewed-refresh',
            },
          },
        },
      });
      mockHttp.mockResolvedValueOnce({ data: { history: [] } });

      const err = makeError(401, 'auth/login-history');
      const errorHandler = onResponseError(mockHttp);

      const response = await errorHandler(err);
      expect(response).toEqual({ data: { history: [] } });
      expect(axios.post).toHaveBeenCalledTimes(1);
      expect(mockHttp).toHaveBeenCalledTimes(1);
      expect(mockHttp.mock.calls[0][0].headers.Authorization).toBe(
        'Bearer renewed-token',
      );
    });

    it('does NOT refresh and rejects immediately when request had no Authorization header', async () => {
      await storedLogin('saved-access', 'existing-refresh');
      const err = makeError(401, 'courier/profile', false);
      const errorHandler = onResponseError(mockHttp);

      await expect(errorHandler(err)).rejects.toBe(err);
      expect(axios.post).not.toHaveBeenCalled();
      expect(dialogSpy).not.toHaveBeenCalled();
    });

    it('does NOT retry more than once when sessionRetried is true', async () => {
      const err = makeError(401, 'courier/orders', true, true);
      const errorHandler = onResponseError(mockHttp);

      await expect(errorHandler(err)).rejects.toBe(err);
      expect(axios.post).not.toHaveBeenCalled();
    });

    it('ends session when refresh token is missing or refused with 400, 401, 403, or 404', async () => {
      // Case A: No refresh token saved
      const errA = makeError(401, 'courier/orders');
      const errorHandler = onResponseError(mockHttp);
      await expect(errorHandler(errA)).rejects.toBe(errA);
      expect(dialogSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: i18n.t('translations:session_ended_title'),
          body: i18n.t('translations:session_ended_body'),
        }),
      );

      for (const status of [400, 401, 403, 404]) {
        // The rider logs in again, so the next end is told again.
        await saveSession('a', 'r', mockHttp);
        jest.clearAllMocks();
        await storedLogin(`stale-token-${status}`, `bad-refresh-${status}`);

        const refreshErr = new Error(`Refresh ${status}`) as AxiosError;
        refreshErr.response = { status } as any;
        (axios.post as jest.Mock).mockRejectedValueOnce(refreshErr);

        const err = makeError(401, 'courier/orders');
        await expect(errorHandler(err)).rejects.toBe(err);
        expect(dialogSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            title: i18n.t('translations:session_ended_title'),
            body: i18n.t('translations:session_ended_body'),
          }),
        );
        expect(await AsyncStorage.getItem('token')).toBeNull();
        expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
      }
    });

    it('does NOT end session when refresh answers 500, 408, 429, or fails with no response', async () => {
      const errorHandler = onResponseError(mockHttp);

      for (const status of [500, 408, 429]) {
        jest.clearAllMocks();
        await storedLogin(`valid-token-${status}`, `valid-refresh-${status}`);

        const refreshErr = new Error(`Refresh ${status}`) as AxiosError;
        refreshErr.response = { status } as any;
        (axios.post as jest.Mock).mockRejectedValueOnce(refreshErr);

        const err = makeError(401, 'courier/orders');
        await expect(errorHandler(err)).rejects.toBe(err);

        // Rider stays logged in; session is NOT ended
        expect(dialogSpy).not.toHaveBeenCalled();
        expect(resetQueriesSpy).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem('refreshToken')).toBe(
          `valid-refresh-${status}`,
        );
        expect(await AsyncStorage.getItem('token')).toBe(
          `valid-token-${status}`,
        );
      }

      // No response (e.g. network error / timeout without response object)
      jest.clearAllMocks();
      await storedLogin('valid-token-no-response', 'valid-refresh-no-response');

      const networkError = new Error('Network Error');
      (axios.post as jest.Mock).mockRejectedValueOnce(networkError);

      const errNet = makeError(401, 'courier/orders');
      await expect(errorHandler(errNet)).rejects.toBe(errNet);

      // Rider stays logged in; session is NOT ended
      expect(dialogSpy).not.toHaveBeenCalled();
      expect(resetQueriesSpy).not.toHaveBeenCalled();
      expect(await AsyncStorage.getItem('refreshToken')).toBe(
        'valid-refresh-no-response',
      );
      expect(await AsyncStorage.getItem('token')).toBe(
        'valid-token-no-response',
      );
    });

    it('retries once only through real axios when custom adapter answers 401 every time', async () => {
      await storedLogin('saved-access', 'valid-refresh-token');

      (axios.post as jest.Mock).mockResolvedValue({
        data: {
          result: {
            session: {
              accessToken: 'refreshed-token',
              refreshToken: 'next-refresh-token',
            },
          },
        },
      });

      const calledTokens: string[] = [];
      const adapterMock = jest.fn((config: InternalAxiosRequestConfig) => {
        calledTokens.push(String(config.headers?.Authorization));
        const error = new AxiosError(
          'Request failed with status code 401',
          'ERR_BAD_RESPONSE',
          config,
          null,
          {
            status: 401,
            statusText: 'Unauthorized',
            headers: {},
            config,
            data: {},
          } as any,
        );
        return Promise.reject(error);
      });

      const realClient = axios.create({
        baseURL: 'http://localhost:3000/api/courier/v1/',
        adapter: adapterMock,
      });

      installSessionRefresh(realClient);

      await expect(
        realClient.get('courier/profile', {
          headers: { Authorization: 'Bearer initial-token' },
        }),
      ).rejects.toThrow('Request failed with status code 401');

      // Adapter must be called exactly twice: initial request plus one retry
      expect(adapterMock).toHaveBeenCalledTimes(2);
      expect(axios.post).toHaveBeenCalledTimes(1);

      // Verify Authorization headers for original and retry
      expect(calledTokens).toEqual([
        'Bearer initial-token',
        'Bearer refreshed-token',
      ]);
      expect((adapterMock.mock.calls[1][0] as any).sessionRetried).toBe(true);
    });
  });

  describe('installSessionRefresh', () => {
    it('registers interceptor on the http client', () => {
      installSessionRefresh(mockHttp);
      expect(mockHttp.interceptors.response.use).toHaveBeenCalledTimes(1);
    });
  });
});
