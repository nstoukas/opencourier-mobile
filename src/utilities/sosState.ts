// Spec 0093 (AC-1): the one thing the SOS screen says is happening. The order matters: the first that is
// true wins, and "your position is shared" is said only when nothing speaks against it.
export type SosState =
  | 'closedByCoop'
  | 'noSignal'
  | 'alerting'
  | 'alertedNoLocation'
  | 'alertedWaiting'
  | 'alertedFinding'
  | 'alerted';

type Facts = {
  closedByCoop: boolean;
  // The server has the start of this SOS.
  alerted: boolean;
  // How the last send ended: no answer at all, or an answer that it must be tried again.
  noSignal: boolean;
  mustRetry: boolean;
  // Positions not sent yet are kept on the phone.
  pointsWaiting: boolean;
  // The app may read the exact position and the phone's switch is on.
  hasLocation: boolean;
  // The phone has found its position since the app started.
  hasFix: boolean;
};

export const sosStateOf = (facts: Facts): SosState => {
  if (facts.closedByCoop) {
    return 'closedByCoop';
  }
  if (!facts.alerted) {
    return facts.noSignal ? 'noSignal' : 'alerting';
  }
  if (!facts.hasLocation) {
    return 'alertedNoLocation';
  }
  if (facts.pointsWaiting && (facts.noSignal || facts.mustRetry)) {
    return 'alertedWaiting';
  }
  return facts.hasFix ? 'alerted' : 'alertedFinding';
};
