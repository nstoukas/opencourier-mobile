import {
  SosHold,
  SosRecord,
  clearSos,
  clearSosUnlessWaiting,
  dropSentSosPoints,
  dropSosDelivery,
  loadSosRecords,
  markSosStarted,
} from './sosStore';
import { setSosClosedByCoop } from './sosClosed';
import { clearDialerFailed } from './sosDialer';
import { SOS_NOT_ACTIVE_CODE, SosAnswer, SosService } from './sosService';

// Spec 0022. Sends what this rider's SOS still owes the server, in the only
// order that keeps the record whole: the start first (so the incident exists),
// then the positions taken while it was active, oldest first, then the
// rider's "I'm safe" or "False alarm" (AC-5, AC-6).

// The most positions in one request (the server refuses more).
export const SOS_POINTS_PER_REQUEST = 120;

// The oldest age the server takes for a tap or a position: 7 days. An older
// one is sent as 7 days rather than refused, so a start kept a week without
// signal still reaches the co-op instead of being tried forever (row 73
// review). The server puts no point before the SOS's start anyway.
export const SOS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Row 341: how long the server may say nothing about an active SOS before the
// phone asks. While positions go out, their answers say it. With the location
// off there are none, and the SOS screen would say "alerted" for hours after
// the co-op closed it. A constant, not a co-op setting, like the send pace.
export const SOS_ASK_AFTER_MS = 30 * 1000;

// When the server last answered about an SOS that goes on, by the phone's clock.
// In memory only: after a restart the phone asks at once.
let lastHeard: { incidentId: string; at: number } | undefined;

// How long ago `then` was by the phone's clock, within what the server takes.
const ageOf = (now: number, then: number): number =>
  Math.min(SOS_MAX_AGE_MS, Math.max(0, now - then));

// What one send round ended with:
// - 'idle': nothing to send, or everything went;
// - 'noSignal': a request got no answer; what waits is sent next round;
// - 'retry': the server could not take it now (a server error, too many
//   requests, a login being renewed); sent next round;
// - 'ended': the rider ended it, here or on another phone, and the server
//   knows: the SOS is cleared;
// - 'endedByCoop': the server says the SOS is closed and the rider did not end
//   it here: an admin closed it. Its waiting positions are dropped.
export type SosSendOutcome =
  | 'idle'
  | 'noSignal'
  | 'retry'
  | 'ended'
  | 'endedByCoop';

// A status the phone should try again later.
const isTryAgain = (answer: SosAnswer<unknown>): boolean =>
  answer.kind === 'error' &&
  (answer.httpStatus === 401 ||
    answer.httpStatus === 408 ||
    answer.httpStatus === 429 ||
    answer.httpStatus >= 500);

const waitOutcome = (answer: SosAnswer<unknown>): SosSendOutcome =>
  answer.kind === 'none' ? 'noSignal' : 'retry';

let sending: Promise<SosSendOutcome> | null = null;

// How the last round ended, for the SOS screen's line ("No signal: your
// position is saved and will be sent"). Memory only.
let lastOutcome: SosSendOutcome = 'idle';
const outcomeListeners = new Set<() => void>();

export const getLastSosOutcome = (): SosSendOutcome => lastOutcome;

// The shape React's useSyncExternalStore expects.
export const subscribeSosOutcome = (listener: () => void): (() => void) => {
  outcomeListeners.add(listener);
  return () => {
    outcomeListeners.delete(listener);
  };
};

const setLastOutcome = (outcome: SosSendOutcome) => {
  if (outcome !== lastOutcome) {
    lastOutcome = outcome;
    outcomeListeners.forEach(listener => listener());
  }
};

// What the SOS screen says about the last SOS: gone at a new hold, a logout and a session's end.
export const clearSosNotices = (): void => {
  setLastOutcome('idle');
  setSosClosedByCoop(false);
  clearDialerFailed();
};

// One round for this rider. A call while a round runs joins it.
// `currentCourierId` is asked before each request: if another rider (or
// nobody) is logged in by then, the round stops, so nothing goes out with
// someone else's login. `now` is the phone's clock (only differences of it
// are sent).
export const sendSos = (
  courierId: string,
  api: SosService,
  currentCourierId: () => string | undefined,
  now: () => number = Date.now,
): Promise<SosSendOutcome> => {
  if (!sending) {
    sending = round(courierId, api, currentCourierId, now)
      .then(outcome => {
        setLastOutcome(outcome);
        return outcome;
      })
      .finally(() => {
        sending = null;
      });
  }
  return sending;
};

// Every SOS kept for this rider, oldest first. One that is ended goes all the
// way (start, positions, end) before the next one's start, so the server
// never takes a new start while the last one is still active (it would answer
// with that one). A round that must wait stops there; the outcome is the
// newest SOS's.
const round = async (
  courierId: string,
  api: SosService,
  currentCourierId: () => string | undefined,
  now: () => number,
): Promise<SosSendOutcome> => {
  const loggedIn = () => currentCourierId() === courierId;
  const clientIds = (await loadSosRecords(courierId)).map(
    record => record.clientId,
  );
  let outcome: SosSendOutcome = 'idle';
  for (const clientId of clientIds) {
    if (!loggedIn()) {
      return 'idle';
    }
    outcome = await sendOne({
      courierId,
      clientId,
      api,
      loggedIn,
      now,
      find: async () =>
        (
          await loadSosRecords(courierId)
        ).find(record => record.clientId === clientId),
    });
    if (outcome === 'noSignal' || outcome === 'retry') {
      return outcome;
    }
  }
  return outcome;
};

// The one SOS a round is sending, and what the steps below need for it.
type OneSos = {
  courierId: string;
  clientId: string;
  api: SosService;
  loggedIn: () => boolean;
  now: () => number;
  // Reads the record again: the rider may tap or hold while a request is out.
  find: () => Promise<SosRecord | undefined>;
};

// The server says this SOS is over, and not by this phone (row 345): closed
// by the co-op, or ended by the rider on another phone. Only the first is
// said to be the co-op's. Undefined when the rider ended it here or held
// again in the meantime: then there is still something to send.
const endedElsewhere = async (
  { courierId, clientId }: OneSos,
  state: 'AWAITING_CLOSE' | 'CLOSED',
): Promise<SosSendOutcome | undefined> => {
  const closed = state === 'CLOSED';
  let gone = false;
  await clearSosUnlessWaiting(courierId, clientId, () => {
    gone = true;
    if (closed) {
      // Marked just before it goes, so the SOS screen knows why, and never for one that stays.
      setSosClosedByCoop(true);
    }
  });
  if (!gone) {
    return undefined;
  }
  return closed ? 'endedByCoop' : 'ended';
};

// The start, then a hold made again while the SOS was shared. Undefined once
// the server has answered both: the round goes on.
const sendStarts = async (sos: OneSos): Promise<SosSendOutcome | undefined> => {
  const { courierId, clientId, api, loggedIn, now, find } = sos;
  for (;;) {
    const record = await find();
    if (!record || !loggedIn()) {
      return 'idle';
    }
    const hold: SosHold | undefined = record.incidentId ? record.again : record;
    if (!hold) {
      return undefined;
    }
    const sentAt = now();
    const answer = await api.start({
      clientId: hold.clientId,
      tapAgeMs: ageOf(sentAt, hold.heldAt),
      ...(hold.deliveryId ? { deliveryId: hold.deliveryId } : {}),
    });
    if (answer.kind === 'ok') {
      const incident = answer.result;
      // A retried start whose SOS has ended since: nothing is shared for it any
      // more, unless something of the rider's still waits.
      if (incident.state !== 'ACTIVE') {
        const outcome = await endedElsewhere(sos, incident.state);
        if (outcome) {
          return outcome;
        }
      }
      await markSosStarted(courierId, clientId, incident.id, hold.clientId);
      if (incident.state === 'ACTIVE') {
        lastHeard = { incidentId: incident.id, at: now() };
      }
      continue;
    }
    if (answer.kind === 'error' && !isTryAgain(answer) && hold.deliveryId) {
      // The job is no longer the rider's (404) or the server will not take
      // it: the SOS itself must still go, so send it again without the job.
      await dropSosDelivery(courierId, clientId, hold.clientId);
      continue;
    }
    // Never dropped: an SOS start waits until the server has it.
    return waitOutcome(answer);
  }
};

// The start, positions and end of one SOS.
const sendOne = async (sos: OneSos): Promise<SosSendOutcome> => {
  const { courierId, clientId, api, loggedIn, now, find } = sos;
  const waits = await sendStarts(sos);
  if (waits) {
    return waits;
  }

  // ---- The positions ----
  for (;;) {
    const record = await find();
    if (!record?.incidentId || !loggedIn()) {
      return 'idle';
    }
    if (record.again) {
      // Held again while this round was on its way: that start goes first.
      return sendOne(sos);
    }
    if (record.points.length === 0) {
      break;
    }
    const batch = record.points.slice(0, SOS_POINTS_PER_REQUEST);
    const sentAt = now();
    const answer = await api.sendPoints(
      record.incidentId,
      batch.map(point => ({
        latitude: point.latitude,
        longitude: point.longitude,
        ...(point.accuracyMetres !== undefined
          ? { accuracyMetres: point.accuracyMetres }
          : {}),
        ageMs: ageOf(sentAt, point.takenAt),
      })),
    );
    if (answer.kind === 'ok') {
      await dropSentSosPoints(courierId, clientId, batch);
      lastHeard = { incidentId: record.incidentId, at: now() };
      continue;
    }
    if (answer.kind === 'none' || isTryAgain(answer)) {
      return waitOutcome(answer);
    }
    const notActive =
      answer.httpStatus === 409 && answer.code === SOS_NOT_ACTIVE_CODE;
    const notFound = answer.httpStatus === 404;
    if (notActive && !record.end) {
      // Over, but the refusal does not say who ended it. Ask (row 345).
      const asked = await api.getState(record.incidentId);
      if (asked.kind !== 'ok') {
        // Not known: nothing is said and nothing dropped, the next round asks again.
        return waitOutcome(asked);
      }
      if (asked.result === 'ACTIVE') {
        return 'retry';
      }
      const outcome = await endedElsewhere(sos, asked.result);
      if (outcome) {
        return outcome;
      }
      // Ended here or held again meanwhile: this loop reads the record again.
      continue;
    }
    if (notFound && !record.end) {
      // Not the server's word that it is over (row 341 reads a 404 the same way).
      return 'retry';
    }
    if (notActive || notFound) {
      // The rider's own end already landed: these can no longer be stored.
      await dropSentSosPoints(courierId, clientId, record.points);
      break;
    }
    // A 400: the server refused this batch as a whole; it is dropped, never
    // sent again (spec 0022, API table).
    await dropSentSosPoints(courierId, clientId, batch);
  }

  // ---- The rider's end ----
  let record = await find();
  if (!record?.incidentId || !loggedIn()) {
    return 'idle';
  }
  if (!record.end) {
    const asked = await askIfActive(sos, record.incidentId);
    // An "I'm safe" tapped, or a hold made, while the phone asked goes out now, not next round.
    record = await find();
    if (record?.again) {
      return sendOne(sos);
    }
    if (!record?.incidentId || !record.end || !loggedIn()) {
      return asked;
    }
  }
  const answer = await api.end(
    record.incidentId,
    record.end.kind,
    ageOf(now(), record.end.tappedAt),
  );
  if (answer.kind === 'none' || isTryAgain(answer)) {
    return waitOutcome(answer);
  }
  // Taken (or a repeat), already closed by an admin (409), or gone (404):
  // either way nothing is left to send.
  await clearSos(courierId, clientId);
  return 'ended';
};

// Row 341: nothing waits to be sent and the rider has not ended the SOS. Asks
// the server how it stands, unless it said so a moment ago. Only the server's
// own word ends it here: an error, a 404 included, leaves everything as it is.
const askIfActive = async (
  sos: OneSos,
  incidentId: string,
): Promise<SosSendOutcome> => {
  const { api, now } = sos;
  const silentFor =
    lastHeard?.incidentId === incidentId
      ? now() - lastHeard.at
      : SOS_ASK_AFTER_MS;
  // Below 0: the phone's clock was set back, so it says nothing. Ask.
  if (silentFor >= 0 && silentFor < SOS_ASK_AFTER_MS) {
    return 'idle';
  }
  const answer = await api.getState(incidentId);
  if (answer.kind === 'none') {
    // Not known: the screen stays as it is, and the next round asks again. Not
    // 'noSignal', whose words promise a saved position there may not be.
    return 'idle';
  }
  if (answer.kind === 'error') {
    // Not known either, but the server is there and can't say (an older one
    // answers 404): asked again after the same wait, not every round.
    lastHeard = { incidentId, at: now() };
    return 'idle';
  }
  if (answer.result === 'ACTIVE') {
    lastHeard = { incidentId, at: now() };
    return 'idle';
  }
  // Undefined: the rider tapped "I'm safe" or held again while the phone asked,
  // and `sendOne` sends that.
  return (await endedElsewhere(sos, answer.result)) ?? 'idle';
};

// For tests only.
export const resetSosSenderForTests = (): void => {
  sending = null;
  lastOutcome = 'idle';
  lastHeard = undefined;
  outcomeListeners.clear();
};
