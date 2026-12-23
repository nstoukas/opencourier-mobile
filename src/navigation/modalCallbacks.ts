import { UserStatus } from '@app/types/types';

// Row 237 (test round F14): what a modal does when the rider confirms, kept here rather than in its
// navigation params. React Navigation wants params to be plain data (it can save and restore them),
// and warned in development, over the Go online swipe, about the functions Home and the old side menu
// passed. One modal of each kind is open at a time, so the screen that opens it sets its action
// just before, and the modal reads the newest one.

type StatusConfirm = (status: UserStatus) => void | Promise<void>;
let statusConfirm: StatusConfirm | null = null;

/** Sets what the status confirm (UserStatusModal) runs on its main button. */
export const setStatusConfirm = (action: StatusConfirm): void => {
  statusConfirm = action;
};

/** Runs the status confirm's action once, then forgets it. */
export const runStatusConfirm = (status: UserStatus): void => {
  const action = statusConfirm;
  statusConfirm = null;
  action?.(status);
};

// For tests only.
export const resetModalCallbacksForTests = (): void => {
  statusConfirm = null;
};
