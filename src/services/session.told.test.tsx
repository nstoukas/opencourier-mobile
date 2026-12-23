import React from 'react';
import { Modal } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import '@app/localization/i18n';
import {
  DIALOG_GUARD_MS,
  DialogHost,
} from '@app/components/DialogHost/DialogHost';
import { clearDialogs } from './dialog';
import { queryClient } from './queryClient';
import { endExpiredSession, saveSession } from './session';

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Specs 0051 (AC-9) and 0093 (AC-13): the signed out rider reads why, in the app's dialog, and closes it.
describe('a signed out rider is told in the dialog', () => {
  const SENTENCE =
    'Your account was deactivated by the co-op. If you think this is a mistake, call the co-op on +30 24210 12345.';
  const http: any = { defaults: { headers: { common: {} } } };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(1_800_000_000_000);
    clearDialogs();
    await saveSession('a', 'r', http);
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
  });

  afterEach(() => {
    cleanup();
    clearDialogs();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("shows nothing until the session ends, then the server's words, which OK closes", async () => {
    const view = render(<DialogHost />);
    expect(view.queryByTestId('dialog')).toBeNull();

    await act(async () => {
      await endExpiredSession(http, {
        kind: 'deactivated',
        message: SENTENCE,
      });
    });

    expect(view.getByText(SENTENCE)).toBeTruthy();
    expect(view.getByRole('header').props.children).toContain(
      'Your account was deactivated',
    );
    await act(async () => {
      jest.advanceTimersByTime(DIALOG_GUARD_MS);
    });
    fireEvent.press(view.getByText('OK'));
    expect(view.queryByTestId('dialog')).toBeNull();
  });
  // Spec 0093 (AC-13): several requests are refused one after the other, and each refusal clears the old
  // dialogs. These run the real queue, each end after the one before has finished.
  describe('said once, and it stays until answered', () => {
    const REASON = { kind: 'credentials' as const, message: null };
    const PLAIN_BODY =
      'Your login has expired, so the app logged you out. Log in again to get orders.';
    const REASON_BODY =
      'Your password or login email was changed. Log in again.';
    let view: ReturnType<typeof render>;

    beforeEach(() => {
      view = render(<DialogHost />);
    });

    const end = (notice: typeof REASON | null = null) =>
      act(async () => {
        await endExpiredSession(http, notice);
      });
    const guard = () =>
      act(async () => {
        jest.advanceTimersByTime(DIALOG_GUARD_MS);
      });
    const ok = async () => {
      await guard();
      await act(async () => {
        fireEvent.press(view.getByText('OK'));
      });
    };
    const back = async () => {
      await guard();
      await act(async () => {
        view.UNSAFE_getByType(Modal).props.onRequestClose();
      });
    };
    const shown = () => view.queryByTestId('dialog');

    it.each([
      ['a reason, then the general words', REASON, null, REASON_BODY],
      ['the general words twice', null, null, PLAIN_BODY],
      ['a reason twice', REASON, REASON, REASON_BODY],
    ])(
      '%s: still on screen, and only once',
      async (_name, first, second, body) => {
        await end(first);
        await end(second);

        expect(view.getByText(body)).toBeTruthy();
        // One OK empties the screen: it was not queued twice.
        await ok();
        expect(shown()).toBeNull();
      },
    );

    it.each([
      ['OK', ok],
      ["Android's back", back],
    ])('answered with %s, a later end shows nothing', async (_name, answer) => {
      await end();
      await answer();
      expect(shown()).toBeNull();

      await end();

      expect(shown()).toBeNull();
    });

    it('the general words, then a reason: only the reason shows, and nothing after it is answered', async () => {
      await end();
      await end(REASON);

      expect(view.getByText(REASON_BODY)).toBeTruthy();
      expect(view.queryByText(PLAIN_BODY)).toBeNull();
      await ok();
      expect(shown()).toBeNull();

      await end();
      await end(REASON);
      expect(shown()).toBeNull();
    });

    it('a reason that comes after the general words were answered is still said', async () => {
      await end();
      await ok();

      await end(REASON);

      expect(view.getByText(REASON_BODY)).toBeTruthy();
    });

    it('the next login makes the next end be told again', async () => {
      await end(REASON);
      await ok();

      await act(async () => {
        await saveSession('access', 'refresh', http);
      });
      await end(REASON);

      expect(view.getByText(REASON_BODY)).toBeTruthy();
    });
  });
});
