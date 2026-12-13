import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { Note, UserStatus } from '@app/types/types';
import { RootScreen } from '@app/navigation/types';
import { StatusPopupScreen } from '@app/screens/StatusPopup/StatusPopupScreen';
import { DeleteNote } from '@app/screens/DeleteNote/DeleteNote';
import {
  resetModalCallbacksForTests,
  runNoteDeleted,
  runStatusConfirm,
  setNoteDeleted,
  setStatusConfirm,
} from './modalCallbacks';

// Row 237 (item 11): status confirm and delete-note confirm actions live in modalCallbacks,
// never in React Navigation route params, and each action runs at most once.
describe('modalCallbacks (row 237, item 11)', () => {
  const sampleNote: Note = {
    id: 'note-1',
    note: 'Ring bell twice',
    upvotes: 0,
    upvotedByMe: false,
    flaggedByMe: false,
    mine: true,
  };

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

  describe('delete note store', () => {
    it('runs the set action exactly once with the note; a second run does nothing', () => {
      const action = jest.fn();
      setNoteDeleted(action);

      runNoteDeleted(sampleNote);
      runNoteDeleted(sampleNote);

      expect(action).toHaveBeenCalledTimes(1);
      expect(action).toHaveBeenCalledWith(sampleNote);
    });

    it('does nothing and does not throw when no action is set', () => {
      expect(() => runNoteDeleted(sampleNote)).not.toThrow();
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

  describe('DeleteNote screen wiring', () => {
    it('accepts plain-data params (no functions), runs the set action once with the note and navigates back', () => {
      const onDelete = jest.fn();
      const mockNav: any = { goBack: jest.fn() };
      const params = { note: sampleNote };
      expect(Object.values(params).some(v => typeof v === 'function')).toBe(
        false,
      );

      setNoteDeleted(onDelete);
      render(
        <DeleteNote
          navigation={mockNav}
          route={{ key: 'k', name: RootScreen.DeleteNoteModal, params }}
        />,
      );

      fireEvent.press(screen.getByText(i18n.t('translations:delete')));
      expect(onDelete).toHaveBeenCalledTimes(1);
      expect(onDelete).toHaveBeenCalledWith(sampleNote);
      expect(mockNav.goBack).toHaveBeenCalledTimes(1);

      // Second press does not fire again.
      fireEvent.press(screen.getByText(i18n.t('translations:delete')));
      expect(onDelete).toHaveBeenCalledTimes(1);
    });
  });
});
