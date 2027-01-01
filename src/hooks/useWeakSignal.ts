import { useRef, useSyncExternalStore } from 'react';
import { getLatestFix, subscribeLatestFix } from '@app/services/latestFix';
import { isSignalWeak, metresOff } from '@app/utilities/weakSignal';

// How many metres off the phone's position may be while its signal is weak, or null while it is good.
// The screen draws again only when this answer changes, not for each new position (row 435).
export const useWeakSignal = (): number | null => {
  const weak = useRef(false);
  // React may ask for the answer more than once per position. That is safe: asked twice about the same
  // position, `isSignalWeak` answers the same.
  return useSyncExternalStore(subscribeLatestFix, () => {
    const fix = getLatestFix();
    const accuracy = fix?.accuracyMetres ?? null;
    weak.current = isSignalWeak(weak.current, accuracy, fix?.askedRough);
    return weak.current && accuracy !== null ? metresOff(accuracy) : null;
  });
};
