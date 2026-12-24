import { PIN_MAX_ACCURACY_METRES } from '@app/hooks/useMoveDropoffPin';
import { ACCURACY_FLOOR_METRES } from '@app/utilities/arrival';

// Row 374: while waiting the app itself asks for a position good to about 100 m, so only a clearly worse one is weak.
const ROUGH_WEAK_METRES = 150;
const ROUGH_GOOD_METRES = 100;

// Spec 0084 (AC-15): weak past 50 m, good again at 30 m, or past 150 m and good at 100 m for a fix asked for rough.
// Two limits, so the notice doesn't blink around one. Between them the last answer stays. A fix with no accuracy never
// warns.
export const isSignalWeak = (
  wasWeak: boolean,
  accuracyMetres: number | null,
  askedRough = false,
): boolean => {
  if (accuracyMetres === null) {
    return false;
  }
  if (
    accuracyMetres > (askedRough ? ROUGH_WEAK_METRES : PIN_MAX_ACCURACY_METRES)
  ) {
    return true;
  }
  return (
    wasWeak &&
    accuracyMetres > (askedRough ? ROUGH_GOOD_METRES : ACCURACY_FLOOR_METRES)
  );
};

// "80 m off": rounded up to the next 10, so it never says less than the phone does.
export const metresOff = (accuracyMetres: number): number =>
  Math.ceil(accuracyMetres / 10) * 10;
