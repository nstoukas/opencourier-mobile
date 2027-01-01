import { useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { RoutePoint } from '@app/types/route';

// Spec 0018 (AC-5): the newest position this phone itself read in this run of
// the app. It lives only in memory and is never sent anywhere by this module:
// the map draws the rider from it, and a stale rider leg is hidden against it.
// The `user` cache is not used for this, because each refetch of the user puts
// the server's stored copy back, which can be days old.

let current: RoutePoint | null = null;
const listeners = new Set<() => void>();

export const setOwnPosition = (point: RoutePoint | null) => {
  current = point;
  listeners.forEach(listener => listener());
};

export const getOwnPosition = (): RoutePoint | null => current;

// Also when the app comes back to the front: the newest position is taken then.
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const appState = AppState.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    appState.remove();
  };
};

// `useSyncExternalStore` lets a screen read a value kept outside React and
// draw again whenever it changes. While nobody can see the screen (another one is
// in front, or the app is in the background) it keeps the last position it
// showed, so the screen does not draw again for nothing (row 435).
export const useOwnPosition = (inFront: boolean = true): RoutePoint | null => {
  const shown = useRef(current);
  return useSyncExternalStore(subscribe, () => {
    if (inFront && AppState.currentState !== 'background') {
      shown.current = current;
    }
    return shown.current;
  });
};
