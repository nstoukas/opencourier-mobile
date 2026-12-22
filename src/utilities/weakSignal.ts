import { PIN_MAX_ACCURACY_METRES } from '@app/hooks/useMoveDropoffPin';
import { ACCURACY_FLOOR_METRES } from '@app/utilities/arrival';

// Spec 0084 (AC-15): weak past 50 m, good again at 30 m. Two limits, so the notice doesn't blink
// around one. Between them the last answer stays. A fix with no accuracy never warns.
export const isSignalWeak = (
  wasWeak: boolean,
  accuracyMetres: number | null,
): boolean => {
  if (accuracyMetres === null) {
    return false;
  }
  if (accuracyMetres > PIN_MAX_ACCURACY_METRES) {
    return true;
  }
  return wasWeak && accuracyMetres > ACCURACY_FLOOR_METRES;
};

// "80 m off": rounded up to the next 10, so it never says less than the phone does.
export const metresOff = (accuracyMetres: number): number =>
  Math.ceil(accuracyMetres / 10) * 10;
