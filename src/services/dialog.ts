import { useSyncExternalStore } from 'react';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';

// Spec 0086 (AC-17 to AC-19): the app's own question box, called from anywhere like React Native's
// `Alert.alert`. In memory only. `DialogHost` draws the oldest one; the others wait their turn.
export type DialogButton = {
  text: string;
  onPress?: () => void;
  // `cancel` is the way out: Android's back and a tap outside press it. `destructive` is drawn red. `quiet`
  // looks like the way out but is not: the thing the app would rather the rider did not pick.
  // `online` and `lastCall` are the green and the yellow of those two statuses.
  tone?: 'cancel' | 'destructive' | 'quiet' | 'online' | 'lastCall';
};

export type Dialog = {
  // Over the title.
  icon?: PhosphorIcon;
  title?: string;
  body?: string;
  // Left out: one "OK" that only closes.
  buttons?: DialogButton[];
  // Runs when the rider goes back or taps outside and no button is the way out.
  onDismiss?: () => void;
};

export type OpenDialog = Dialog & { id: number };

let queue: OpenDialog[] = [];
let lastId = 0;
const listeners = new Set<() => void>();

const change = (next: OpenDialog[]) => {
  queue = next;
  listeners.forEach(listener => listener());
};

export const showDialog = (dialog: Dialog): void => {
  // A double tap on what opened it must not ask the same thing twice.
  if (
    queue.some(open => open.title === dialog.title && open.body === dialog.body)
  ) {
    return;
  }
  lastId += 1;
  change([...queue, { ...dialog, id: lastId }]);
};

// Takes the dialog away, then runs what was chosen, so a choice can open the next one. False when it was
// already gone: a second tap runs nothing.
const closeThen = (id: number, action?: () => void): boolean => {
  if (queue[0]?.id !== id) {
    return false;
  }
  change(queue.slice(1));
  action?.();
  return true;
};

export const pressDialogButton = (id: number, button: DialogButton): boolean =>
  closeThen(id, button.onPress);

export const dismissDialog = (dialog: OpenDialog): boolean => {
  const wayOut = dialog.buttons?.find(button => button.tone === 'cancel');
  return closeThen(dialog.id, wayOut ? wayOut.onPress : dialog.onDismiss);
};

// The rider logged out, or another one logs in: old questions go, and none of their answers run.
export const clearDialogs = (): void => {
  if (queue.length > 0) {
    change([]);
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useOpenDialog = (): OpenDialog | null =>
  useSyncExternalStore(subscribe, () => queue[0] ?? null);
