import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import * as dialog from './dialog';
import { services } from './service';
import { endExpiredSession } from './session';
import { queryClient } from './queryClient';

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0086 (AC-19): logout and session end drop every dialog, and a dropped one runs nothing.
describe('the dialogs of the last rider', () => {
  const action = jest.fn();
  const wayOut = jest.fn();
  const onDismiss = jest.fn();
  let first: dialog.OpenDialog;
  let asked: dialog.Dialog;

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
    asked = {
      title: 'Give this order back?',
      buttons: [
        { text: 'Give it back', onPress: action },
        { text: 'Keep it', tone: 'cancel', onPress: wayOut },
      ],
      onDismiss,
    };
    dialog.clearDialogs();
    dialog.showDialog(asked);
    // A second one waiting behind it (the same words again would be ignored).
    dialog.showDialog({ ...asked, body: 'The other order.' });
  });

  // Pressing a button of a dropped dialog answers false and runs nothing. The ids are handed out in
  // order, so every one asked so far is tried.
  const nothingLeft = () => {
    for (let id = 1; id <= 100; id += 1) {
      first = { ...asked, id };
      expect(dialog.pressDialogButton(id, asked.buttons![0])).toBe(false);
      expect(dialog.dismissDialog(first)).toBe(false);
    }
    expect(action).not.toHaveBeenCalled();
    expect(wayOut).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  };

  it('logout drops them all', () => {
    services.logout();
    nothingLeft();
  });

  it('session end drops them all, and says why the session ended after that (spec 0093, AC-13)', async () => {
    const http: any = jest.fn();
    http.defaults = { headers: { common: {} } };

    await endExpiredSession(http);

    const open = renderHook(() => dialog.useOpenDialog());
    expect(open.result.current?.title).toBe('Please log in again');
    expect(open.result.current?.body).toBe(
      'Your login has expired, so the app logged you out. Log in again to get orders.',
    );
    // It is the only one: once it is closed, none of the last rider's is behind it.
    act(() => {
      dialog.dismissDialog(open.result.current!);
    });
    expect(open.result.current).toBeNull();
    nothingLeft();
  });
});
