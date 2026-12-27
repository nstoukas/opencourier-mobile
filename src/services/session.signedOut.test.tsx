import React from 'react';
import axios, {
  AxiosError,
  AxiosHeaders,
  InternalAxiosRequestConfig,
} from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { DialogHost } from '@app/components/DialogHost/DialogHost';
import * as dialog from './dialog';
import {
  addJobSteps,
  getOutboxItems,
  resetOutboxForTests,
  waitingCount,
} from './jobStepOutbox';
import { queryClient } from './queryClient';
import { onResponseError, saveSession } from './session';
import { resetSessionStoreForTests } from './sessionStore';

// Only the renewal goes through `axios.post`; the tests decide what the server answers to it.
jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return { ...actual, post: jest.fn() };
});
jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0117 (AC-9): a phone that was signed out from another phone is refused with 401 and the code
// SIGNED_OUT, at its next request and at the renewal that follows. It goes to Log in and says once
// "You were signed out", "Log in again." Job steps waiting on the phone stay (spec 0009).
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

describe('session: this phone was signed out from another one (spec 0117, AC-9)', () => {
  let mockHttp: any;
  let showDialog: jest.SpyInstance;
  let view: ReturnType<typeof render>;
  const renewal = axios.post as jest.Mock;

  const body = (status: number, code?: string, message?: string) =>
    code
      ? { error: true, result: [{ code, message, statusCode: status }] }
      : {};

  // A request of the rider's that the server answered 401, with the server's code in its answer.
  const refusedRequest = (
    code: string | undefined = 'SIGNED_OUT',
    url = 'courier/orders',
  ): AxiosError => {
    const headers = new AxiosHeaders();
    headers.set('Authorization', 'Bearer ended-token');
    const config = { url, headers } as InternalAxiosRequestConfig;
    const error = new Error('Request failed with status 401') as AxiosError;
    error.config = config;
    error.response = {
      status: 401,
      data: body(401, code, 'You were signed out. Log in again.'),
      statusText: 'Unauthorized',
      headers: {},
      config,
    };
    return error;
  };

  // What the server answers to the renewal.
  const refusedRenewal = (status: number, code?: string, message?: string) => {
    const error = new Error(`Refresh ${status}`) as AxiosError;
    error.response = { status, data: body(status, code, message) } as any;
    return error;
  };
  const SIGNED_OUT_RENEWAL = () =>
    refusedRenewal(401, 'SIGNED_OUT', 'You were signed out. Log in again.');

  // The dialogs asked for, as title and body.
  const said = () =>
    showDialog.mock.calls.map(([{ title, body: words }]) => ({
      title,
      body: words,
    }));

  const expectSessionEnded = async () => {
    expect(await AsyncStorage.getItem('token')).toBeNull();
    expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
    expect(mockHttp.defaults.headers.common.Authorization).toBeUndefined();
  };

  // The dialog ignores a tap in its first 300 ms (spec 0086), so the clock is moved past it.
  const pressOk = async () => {
    const later = Date.now() + 1000;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
    await act(async () => {
      fireEvent.press(view.getByText('OK'));
    });
    clock.mockRestore();
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    renewal.mockReset();
    dialog.clearDialogs();
    resetOutboxForTests();
    await AsyncStorage.clear();
    // A login, so what an earlier test was told does not silence this one.
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await storedLogin('ended-token', 'ended-refresh');
    mockHttp = jest.fn();
    mockHttp.defaults = {
      baseURL: 'http://localhost:3000/api/courier/v1/',
      headers: {
        common: { Authorization: 'Bearer ended-token' } as Record<
          string,
          string | undefined
        >,
      },
    };
    showDialog = jest.spyOn(dialog, 'showDialog');
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
    view = render(<DialogHost />);
  });

  afterEach(async () => {
    cleanup();
    dialog.clearDialogs();
    jest.restoreAllMocks();
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
  });

  it('a request refused with SIGNED_OUT, whose renewal is refused with it too, ends the session and says "You were signed out", "Log in again."', async () => {
    renewal.mockRejectedValueOnce(SIGNED_OUT_RENEWAL());
    const request = refusedRequest();

    await act(async () => {
      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
    });

    // The renewal was tried once, with the refresh token this phone had.
    expect(renewal).toHaveBeenCalledTimes(1);
    expect(renewal.mock.calls[0][0]).toBe(
      'http://localhost:3000/api/courier/v1/auth/refresh-tokens',
    );
    expect(renewal.mock.calls[0][2].headers).toEqual({
      'x-refresh-token': 'ended-refresh',
    });
    expect(said()).toEqual([
      { title: 'You were signed out', body: 'Log in again.' },
    ]);
    await expectSessionEnded();
    // The refused request is not sent again.
    expect(mockHttp).not.toHaveBeenCalled();
    // And the rider reads it.
    expect(view.getByText('You were signed out')).toBeTruthy();
    expect(view.getByText('Log in again.')).toBeTruthy();
  });

  it('the renewal alone refused with SIGNED_OUT (the request itself named no reason) says the same', async () => {
    renewal.mockRejectedValueOnce(SIGNED_OUT_RENEWAL());
    const request = refusedRequest(undefined);

    await act(async () => {
      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
    });

    expect(said()).toEqual([
      { title: 'You were signed out', body: 'Log in again.' },
    ]);
    await expectSessionEnded();
  });

  it('says it in Greek', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    renewal.mockRejectedValueOnce(SIGNED_OUT_RENEWAL());
    const request = refusedRequest();

    await act(async () => {
      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
    });

    expect(said()).toEqual([
      { title: 'Αποσυνδεθήκατε', body: 'Συνδεθείτε ξανά.' },
    ]);
  });

  it('does not say the words of a changed password or of an expired login', async () => {
    renewal.mockRejectedValueOnce(SIGNED_OUT_RENEWAL());
    const request = refusedRequest();

    await act(async () => {
      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
    });

    const words = said()
      .map(({ title, body: text }) => `${title} ${text}`)
      .join(' ');
    expect(words).not.toMatch(/password|email|expired|deactivated/i);
    expect(view.queryByText(/password/i)).toBeNull();
  });

  describe('said once', () => {
    it('several requests refused together: one renewal, one dialog, and one OK empties the screen', async () => {
      renewal.mockRejectedValue(SIGNED_OUT_RENEWAL());
      const requests = [refusedRequest(), refusedRequest(), refusedRequest()];

      await act(async () => {
        const answers = await Promise.allSettled(
          requests.map(request => onResponseError(mockHttp)(request)),
        );
        expect(answers.map(answer => answer.status)).toEqual([
          'rejected',
          'rejected',
          'rejected',
        ]);
      });

      expect(renewal).toHaveBeenCalledTimes(1);
      expect(view.getAllByText('You were signed out')).toHaveLength(1);
      await pressOk();
      // It was not queued a second or third time behind the first.
      expect(view.queryByTestId('dialog')).toBeNull();
      await expectSessionEnded();
    });

    it('requests refused one after the other: still one dialog, and after OK a later refusal says nothing', async () => {
      renewal.mockRejectedValue(SIGNED_OUT_RENEWAL());

      for (let i = 0; i < 3; i += 1) {
        const request = refusedRequest();
        await act(async () => {
          await expect(onResponseError(mockHttp)(request)).rejects.toBe(
            request,
          );
        });
      }

      expect(view.getAllByText('You were signed out')).toHaveLength(1);
      await pressOk();
      expect(view.queryByTestId('dialog')).toBeNull();

      // A request that was on its way comes back refused after the rider read the notice.
      const late = refusedRequest();
      await act(async () => {
        await expect(onResponseError(mockHttp)(late)).rejects.toBe(late);
      });
      expect(view.queryByTestId('dialog')).toBeNull();
    });

    it('a first refusal that named no reason, then one with SIGNED_OUT: the reason is still said', async () => {
      renewal.mockRejectedValueOnce(refusedRenewal(401));
      const first = refusedRequest(undefined);
      await act(async () => {
        await expect(onResponseError(mockHttp)(first)).rejects.toBe(first);
      });
      // A second renewal, as from a request that still held the old tokens, is refused with the reason.
      await storedLogin('saved-access', 'ended-refresh');
      renewal.mockRejectedValueOnce(SIGNED_OUT_RENEWAL());
      const second = refusedRequest();
      await act(async () => {
        await expect(onResponseError(mockHttp)(second)).rejects.toBe(second);
      });

      expect(said()).toContainEqual({
        title: 'You were signed out',
        body: 'Log in again.',
      });
    });
  });

  it('the job steps waiting on the phone stay in the outbox (spec 0009, AC-8)', async () => {
    await addJobSteps([
      {
        courierId: 'courier-1',
        deliveryId: 'delivery-1',
        step: 'picked_up',
        tappedAt: 1_800_000_000_000,
        restaurantName: 'Volos Test Kitchen',
      },
      {
        courierId: 'courier-1',
        deliveryId: 'delivery-1',
        step: 'delivered',
        tappedAt: 1_800_000_060_000,
        restaurantName: 'Volos Test Kitchen',
      },
    ]);
    expect(await waitingCount('courier-1')).toBe(2);
    renewal.mockRejectedValueOnce(SIGNED_OUT_RENEWAL());
    const request = refusedRequest();

    await act(async () => {
      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
    });

    await expectSessionEnded();
    expect(await waitingCount('courier-1')).toBe(2);
    expect(getOutboxItems().map(item => [item.step, item.state])).toEqual([
      ['picked_up', 'waiting'],
      ['delivered', 'waiting'],
    ]);
    // Also in what the phone stores, so they are there after the app is closed and at the next login.
    resetOutboxForTests();
    expect(await waitingCount('courier-1')).toBe(2);
  });

  it('a renewal that got no answer (no signal, 500) ends nothing, even with the code in the request', async () => {
    for (const failure of [
      new Error('Network Error') as AxiosError,
      refusedRenewal(500, 'SIGNED_OUT'),
    ]) {
      renewal.mockRejectedValueOnce(failure);
      const request = refusedRequest();

      await act(async () => {
        await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
      });

      expect(showDialog).not.toHaveBeenCalled();
      expect(await AsyncStorage.getItem('refreshToken')).toBe('ended-refresh');
    }
  });

  // The two older reasons keep their own words (spec 0051, AC-9).
  it.each([
    [
      'ACCOUNT_DEACTIVATED',
      'Your account was deactivated by the co-op. Call the co-op.',
      {
        title: 'Your account was deactivated',
        body: 'Your account was deactivated by the co-op. Call the co-op.',
      },
    ],
    [
      'CREDENTIALS_CHANGED',
      "the server's own sentence, which is not shown",
      {
        title: 'Please log in again',
        body: 'Your password or login email was changed. Log in again.',
      },
    ],
  ])('%s is still said in its own words', async (code, message, words) => {
    renewal.mockRejectedValueOnce(refusedRenewal(401, code, message));
    const request = refusedRequest(code);

    await act(async () => {
      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
    });

    expect(said()).toEqual([words]);
    await expectSessionEnded();
  });

  // Spec 0117 (AC-11): the last call of a logout. A 401 from it has nothing to renew and nothing to tell.
  describe('a 401 from auth/logout', () => {
    it.each([
      ['with no code', undefined],
      ['with SIGNED_OUT', 'SIGNED_OUT'],
    ])(
      '%s: no renewal, no dialog, and the tokens are left for the logout to remove',
      async (_name, code) => {
        const request = refusedRequest(code, 'auth/logout');

        await act(async () => {
          await expect(onResponseError(mockHttp)(request)).rejects.toBe(
            request,
          );
        });

        expect(renewal).not.toHaveBeenCalled();
        expect(mockHttp).not.toHaveBeenCalled();
        expect(showDialog).not.toHaveBeenCalled();
        expect(view.queryByTestId('dialog')).toBeNull();
        expect(await AsyncStorage.getItem('token')).toBe('ended-token');
        expect(await AsyncStorage.getItem('refreshToken')).toBe(
          'ended-refresh',
        );
      },
    );

    it('another path that only starts the same way is renewed as always', async () => {
      renewal.mockResolvedValueOnce({
        data: {
          result: {
            session: { accessToken: 'renewed', refreshToken: 'renewed-r' },
          },
        },
      });
      mockHttp.mockResolvedValue({ status: 200, data: 'retried' });
      const request = refusedRequest(undefined, 'auth/logout-history');

      await act(async () => {
        await onResponseError(mockHttp)(request);
      });

      expect(renewal).toHaveBeenCalledTimes(1);
    });
  });
});
