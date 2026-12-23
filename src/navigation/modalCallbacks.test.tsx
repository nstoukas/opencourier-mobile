import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { UserStatus } from '@app/types/types';
import { RootScreen } from '@app/navigation/types';
import { StatusPopupScreen } from '@app/screens/StatusPopup/StatusPopupScreen';
import {
  resetModalCallbacksForTests,
  runStatusConfirm,
  setStatusConfirm,
} from './modalCallbacks';

// Row 237 (item 11): the status confirm's action lives in modalCallbacks, never in React Navigation
// route params, and runs at most once. Deleting a note asks with the app's dialog (spec 0091, AC-15).
describe('modalCallbacks (row 237, item 11)', () => {
  afterEach(() => {
    cleanup();
    resetModalCallbacksForTests();
  });

  describe('status confirm store', () => {
    it('runs the set action exactly once with the status; a second run does nothing', () => {
      const action = jest.fn();
      setStatusConfirm(action);

      runStatusConfirm(UserStatus.Offline);
      runStatusConfirm(UserStatus.Offline);

      expect(action).toHaveBeenCalledTimes(1);
      expect(action).toHaveBeenCalledWith(UserStatus.Offline);
    });

    it('does nothing and does not throw when no action is set', () => {
      expect(() => runStatusConfirm(UserStatus.Online)).not.toThrow();
    });

    it('replaces a previous unused action (e.g. after Cancel) so only the newest runs', () => {
      const stale = jest.fn();
      const latest = jest.fn();
      setStatusConfirm(stale);
      setStatusConfirm(latest);

      runStatusConfirm(UserStatus.LastCall);

      expect(stale).not.toHaveBeenCalled();
      expect(latest).toHaveBeenCalledTimes(1);
      expect(latest).toHaveBeenCalledWith(UserStatus.LastCall);
    });
  });

  describe('StatusPopupScreen wiring', () => {
    it('accepts plain-data params (no functions), runs the set action once and navigates back', () => {
      const onConfirm = jest.fn();
      const mockNav: any = { goBack: jest.fn() };
      const params = { status: UserStatus.Offline };
      // Params hold only plain data — no function values.
      expect(Object.values(params).some(v => typeof v === 'function')).toBe(
        false,
      );

      setStatusConfirm(onConfirm);
      render(
        <StatusPopupScreen
          navigation={mockNav}
          route={{ key: 'k', name: RootScreen.UserStatusModal, params }}
        />,
      );

      fireEvent.press(screen.getByText(i18n.t('translations:go_offline')));
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onConfirm).toHaveBeenCalledWith(UserStatus.Offline);
      expect(mockNav.goBack).toHaveBeenCalledTimes(1);

      // A second press after the action was consumed does not re-run it.
      fireEvent.press(screen.getByText(i18n.t('translations:go_offline')));
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it('Cancel goes back without running the action', () => {
      const onConfirm = jest.fn();
      const mockNav: any = { goBack: jest.fn() };

      setStatusConfirm(onConfirm);
      render(
        <StatusPopupScreen
          navigation={mockNav}
          route={{
            key: 'k',
            name: RootScreen.UserStatusModal,
            params: { status: UserStatus.Offline },
          }}
        />,
      );

      fireEvent.press(screen.getByText(i18n.t('translations:cancel')));
      expect(onConfirm).not.toHaveBeenCalled();
      expect(mockNav.goBack).toHaveBeenCalledTimes(1);
    });
  });
});
