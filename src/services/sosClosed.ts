import { useSyncExternalStore } from 'react';

// Spec 0093 (AC-6): true from the moment the co-op closed this rider's SOS until the rider was told. The
// sender sets it; the SOS screen, or the dialog when that screen is not in front, says it. In memory only.
let closed = false;
const listeners = new Set<() => void>();

export const setSosClosedByCoop = (value: boolean): void => {
  if (value !== closed) {
    closed = value;
    listeners.forEach(listener => listener());
  }
};

export const getSosClosedByCoop = (): boolean => closed;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useSosClosedByCoop = (): boolean =>
  useSyncExternalStore(subscribe, getSosClosedByCoop);
