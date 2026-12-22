import { useSyncExternalStore } from 'react';

// Spec 0084 (AC-17): the notices this rider closed with the cross. In memory only: an app start or a
// logout brings them back, and nothing about it is saved or sent.
let dismissed: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

const change = (next: ReadonlySet<string>) => {
  dismissed = next;
  listeners.forEach(listener => listener());
};

export const dismissNotice = (id: string): void =>
  change(new Set(dismissed).add(id));

export const clearDismissedNotices = (): void => change(new Set());

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDismissedNotices = (): ReadonlySet<string> =>
  useSyncExternalStore(subscribe, () => dismissed);
