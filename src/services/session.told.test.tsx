import React from 'react';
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
});
