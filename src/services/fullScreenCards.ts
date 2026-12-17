import { useEffect, useSyncExternalStore } from 'react';

// Review of spec 0078 slice 4: which of Home's full screen job cards (a cancelled job, a job taken away) cover the
// screen right now. The one time privacy notice lives outside Home, in the router, so it reads this to never open on
// top of one, the moment a held job is cancelled or taken away.
const showing = new Set<string>();
const listeners = new Set<() => void>();

const setFullScreenCard = (name: string, isShowing: boolean): void => {
  if (isShowing === showing.has(name)) {
    return;
  }
  if (isShowing) {
    showing.add(name);
  } else {
    showing.delete(name);
  }
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// A card says whether it covers the screen; it stops counting when it goes away.
export const useReportFullScreenCard = (
  name: string,
  isShowing: boolean,
): void => {
  useEffect(() => {
    setFullScreenCard(name, isShowing);
    return () => setFullScreenCard(name, false);
  }, [name, isShowing]);
};

// True while any of the cards covers the screen. `useSyncExternalStore` reads a store that lives outside React and
// redraws when it changes.
export const useFullScreenCardShowing = (): boolean =>
  useSyncExternalStore(subscribe, () => showing.size > 0);
