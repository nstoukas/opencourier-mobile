import { useSyncExternalStore } from 'react';
import { Linking } from 'react-native';

// The EU emergency number (decision 73.3). Android lets no app call an
// emergency number itself, so the dialer opens with it typed and the rider
// taps Call. `tel:` needs no permission.
export const EMERGENCY_DIAL_URL = 'tel:112';

// True when the last try did not open the dialer (spec 0093, AC-5). Kept here and not in the SOS screen,
// because the first try, right after the hold, may fail before that screen is drawn. In memory only.
let failed = false;
const listeners = new Set<() => void>();

const setFailed = (value: boolean) => {
  if (value !== failed) {
    failed = value;
    listeners.forEach(listener => listener());
  }
};

// Opens the phone's dialer with 112 typed (spec 0022, AC-3).
export const dialEmergency = (): void => {
  setFailed(false);
  Linking.openURL(EMERGENCY_DIAL_URL).catch(error => {
    console.log('Could not open the dialer', error);
    setFailed(true);
  });
};

// A new rider, or a new hold.
export const clearDialerFailed = (): void => setFailed(false);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// `useSyncExternalStore` redraws the component whenever the value above changes.
export const useDialerFailed = (): boolean =>
  useSyncExternalStore(subscribe, () => failed);
