import { useSyncExternalStore } from 'react';

// Spec 0087 (AC-11 to AC-13): the newest thing the rider finished, said once on Home. In memory only, and
// never a count or a total.
export type DoneNotice = {
  kind: 'delivered' | 'food-returned' | 'food-note-sent';
  deliveryId: string;
  // The job's own stored pay, once the server has said it.
  pay?: { cents: number; currencyCode: string };
};

let notice: DoneNotice | null = null;
const listeners = new Set<() => void>();

export const setDoneNotice = (next: DoneNotice | null): void => {
  notice = next;
  listeners.forEach(listener => listener());
};

export const clearDoneNotice = (): void => setDoneNotice(null);

// The pay came. Nothing when the rider closed the notice meanwhile, or a newer one took its place.
export const addDonePay = (
  deliveryId: string,
  pay: { cents: number; currencyCode: string },
): void => {
  if (
    notice?.kind === 'delivered' &&
    notice.deliveryId === deliveryId &&
    pay.cents > 0
  ) {
    setDoneNotice({ ...notice, pay });
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDoneNotice = (): DoneNotice | null =>
  useSyncExternalStore(subscribe, () => notice);
