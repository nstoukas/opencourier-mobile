import axios, {
  AxiosError,
  AxiosHeaders,
  InternalAxiosRequestConfig,
} from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as dialog from './dialog';
import { endExpiredSession, onResponseError, saveSession } from './session';
import { queryClient } from './queryClient';
import i18n from '@app/localization/i18n';

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return { ...actual, post: jest.fn() };
});
jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0051 (AC-9): when a renewal is refused with ACCOUNT_DEACTIVATED or CREDENTIALS_CHANGED, the app
// ends the session and tells the rider the reason in the app's dialog (spec 0093, AC-13), instead of the
// general words. Any other refused renewal keeps the general words.
describe('session: a renewal refused with a named reason (spec 0051, AC-9)', () => {
  let mockHttp: any;
  let dialogSpy: jest.SpyInstance;
  let resetQueriesSpy: jest.SpyInstance;

  const DEACTIVATED_SENTENCE =
    'Your account was deactivated by the co-op. If you think this is a mistake, call the co-op on +30 24210 12345.';

  // A request the server answered 401, sent with the rider's token.
  const refusedRequest = (): AxiosError => {
    const headers = new AxiosHeaders();
    headers.set('Authorization', 'Bearer current-token');
    const config = {
      url: 'courier/orders',
      headers,
    } as InternalAxiosRequestConfig;
    const error = new Error('Request failed with status 401') as AxiosError;
    error.config = config;
    error.response = {
      status: 401,
      data: {},
      statusText: 'Unauthorized',
      headers: {},
      config,
    };
    return error;
  };

  // The renewal's own refusal, as the backend words it.
  const refusedRenewal = (status: number, code?: string, message?: string) => {
    const error = new Error(`Refresh ${status}`) as AxiosError;
    error.response = {
      status,
      data: code
        ? { error: true, result: [{ code, message, statusCode: status }] }
        : {},
    } as any;
    return error;
  };

  const renewalRefusedWith = async (refusal: AxiosError) => {
    await AsyncStorage.setItem('token', 'stale-token');
    await AsyncStorage.setItem('refreshToken', 'stale-refresh');
    mockHttp.defaults.headers.common.Authorization = 'Bearer stale-token';
    (axios.post as jest.Mock).mockRejectedValueOnce(refusal);
    const request = refusedRequest();
    await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
  };

  const expectSessionEnded = async () => {
    expect(await AsyncStorage.getItem('token')).toBeNull();
    expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
    expect(mockHttp.defaults.headers.common.Authorization).toBeUndefined();
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    // A login, so what an earlier test was told does not silence this one.
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await AsyncStorage.clear();
    mockHttp = jest.fn() as any;
    mockHttp.defaults = {
      baseURL: 'http://localhost:3000/api/courier/v1/',
      headers: { common: {} as Record<string, string | undefined> },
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

  const deactivated = () => ({
    title: i18n.t('translations:session_deactivated_title'),
    body: DEACTIVATED_SENTENCE,
  });
  const credentials = () => ({
    title: 'Please log in again',
    body: 'Your password or login email was changed. Log in again.',
  });

  it("ACCOUNT_DEACTIVATED: ends the session and says so in the server's own sentence", async () => {
    await renewalRefusedWith(
      refusedRenewal(401, 'ACCOUNT_DEACTIVATED', DEACTIVATED_SENTENCE),
    );

    expect(dialogSpy.mock.calls).toEqual([[deactivated()]]);
    await expectSessionEnded();
    // The request is not sent again.
    expect(mockHttp).not.toHaveBeenCalled();
  });

  it("CREDENTIALS_CHANGED: ends the session and says so in the app's words", async () => {
    await renewalRefusedWith(
      refusedRenewal(
        401,
        'CREDENTIALS_CHANGED',
        "the server's own sentence, which is not shown",
      ),
    );

    expect(dialogSpy.mock.calls).toEqual([[credentials()]]);
    await expectSessionEnded();
  });

  it.each([
    [
      '401 with code UNAUTHORIZED',
      refusedRenewal(401, 'UNAUTHORIZED', 'Unauthorized'),
    ],
    [
      '401 with code JWT_EXPIRED',
      refusedRenewal(401, 'JWT_EXPIRED', 'Unauthorized'),
    ],
    [
      '403 with code FORBIDDEN',
      refusedRenewal(403, 'FORBIDDEN', 'Invalid refresh token'),
    ],
    ['401 with no body', refusedRenewal(401)],
  ])(
    'any other refusal (%s) keeps the general words',
    async (_name, refusal) => {
      await renewalRefusedWith(refusal);

      expect(dialogSpy).toHaveBeenCalledTimes(1);
      expect(dialogSpy).toHaveBeenCalledWith({
        title: i18n.t('translations:session_ended_title'),
        body: i18n.t('translations:session_ended_body'),
      });
      await expectSessionEnded();
    },
  );

  it('a renewal that failed without being refused (500, no answer) ends nothing and shows nothing', async () => {
    for (const refusal of [
      refusedRenewal(500, 'ACCOUNT_DEACTIVATED', DEACTIVATED_SENTENCE),
      new Error('Network Error') as AxiosError,
    ]) {
      await AsyncStorage.setItem('token', 'kept-token');
      await AsyncStorage.setItem('refreshToken', 'kept-refresh');
      (axios.post as jest.Mock).mockRejectedValueOnce(refusal);
      const request = refusedRequest();

      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);

      expect(dialogSpy).not.toHaveBeenCalled();
      expect(await AsyncStorage.getItem('refreshToken')).toBe('kept-refresh');
    }
  });

  it('a rider with no refresh token saved gets the general words', async () => {
    const request = refusedRequest();

    await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);

    expect(dialogSpy).toHaveBeenCalledWith({
      title: i18n.t('translations:session_ended_title'),
      body: i18n.t('translations:session_ended_body'),
    });
  });

  describe('endExpiredSession', () => {
    it('given a reason, says it and nothing else; the rider data on the phone is still cleared', async () => {
      await AsyncStorage.setItem('token', 'stale-token');
      await AsyncStorage.setItem('refreshToken', 'stale-refresh');

      await endExpiredSession(mockHttp, {
        kind: 'deactivated',
        message: DEACTIVATED_SENTENCE,
      });

      expect(dialogSpy.mock.calls).toEqual([[deactivated()]]);
      expect(resetQueriesSpy).toHaveBeenCalledTimes(1);
      await expectSessionEnded();
    });

    it("a deactivated account with no sentence from the server falls back to the app's own words", async () => {
      await endExpiredSession(mockHttp, {
        kind: 'deactivated',
        message: null,
      });

      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'Your account was deactivated',
        body: 'Your account was deactivated by the co-op. If you think this is a mistake, contact the co-op.',
      });
    });

    it('changed credentials never say a deactivated sentence, even if one came along', async () => {
      await endExpiredSession(mockHttp, {
        kind: 'credentials',
        message: DEACTIVATED_SENTENCE,
      });

      expect(dialogSpy.mock.calls).toEqual([[credentials()]]);
    });

    it('given no reason, says the general words', async () => {
      await endExpiredSession(mockHttp);

      expect(dialogSpy).toHaveBeenCalledWith({
        title: i18n.t('translations:session_ended_title'),
        body: i18n.t('translations:session_ended_body'),
      });
    });
  });

  // Spec 0093 (AC-13): several requests can be refused one after the other.
  describe('said once until the next login', () => {
    const end = (notice?: Parameters<typeof endExpiredSession>[1]) =>
      endExpiredSession(mockHttp, notice);

    it('the general words are said once, however many requests were refused', async () => {
      await end();
      await end();
      await end();

      expect(dialogSpy).toHaveBeenCalledTimes(1);
    });

    it('a reason that comes after the general words is still said, once', async () => {
      await end();
      await end({ kind: 'credentials', message: null });
      await end({ kind: 'deactivated', message: DEACTIVATED_SENTENCE });
      await end();

      expect(dialogSpy.mock.calls.map(call => call[0].title)).toEqual([
        'Please log in again',
        'Please log in again',
      ]);
      expect(dialogSpy.mock.calls[1][0]).toEqual(credentials());
    });

    it('after a reason, neither it nor the general words are said again', async () => {
      await end({ kind: 'deactivated', message: DEACTIVATED_SENTENCE });
      await end();
      await end({ kind: 'deactivated', message: DEACTIVATED_SENTENCE });

      expect(dialogSpy.mock.calls).toEqual([[deactivated()]]);
    });

    it('the next login makes the next end be told again', async () => {
      await end({ kind: 'credentials', message: null });
      await saveSession('access', 'refresh', mockHttp);
      await end({ kind: 'credentials', message: null });

      expect(dialogSpy).toHaveBeenCalledTimes(2);
    });
  });
});
