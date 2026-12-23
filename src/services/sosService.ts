import axios from 'axios';
import { UClient } from './Client';

// Spec 0022. A rider's own SOS on the co-op's backend (`courier/v1/sos`).

// The state the server reports: active (the phone shares its position),
// awaiting close (the rider ended it, an admin has not closed it yet), closed.
export type SosIncidentState = 'ACTIVE' | 'AWAITING_CLOSE' | 'CLOSED';

export type SosIncident = {
  id: string;
  state: SosIncidentState;
  deliveryId: string | null;
  startedAt: string;
};

export type SosPointToSend = {
  latitude: number;
  longitude: number;
  accuracyMetres?: number;
  // How long before sending the phone took the fix, in milliseconds.
  ageMs: number;
};

// The error codes the server sends with a 409: the SOS is no longer active
// (points after it ended), or an admin already closed it.
export const SOS_NOT_ACTIVE_CODE = 'SOS_NOT_ACTIVE';
export const SOS_CLOSED_CODE = 'SOS_CLOSED';

// The question about an SOS's state waits less than other requests: an "I'm
// safe" tapped meanwhile goes out only after it.
export const SOS_STATE_TIMEOUT_MS = 3000;

// What came back from one request: the server's answer, an error status with
// its code, or nothing at all (no signal, a timeout, or an answer that is not
// the server's own: a Wi-Fi login page answers for any address, row 350).
export type SosAnswer<T> =
  | { kind: 'ok'; result: T }
  | { kind: 'error'; httpStatus: number; code?: string }
  | { kind: 'none' };

// Turns a request into an answer the sender can sort, never a thrown error.
// The server's error body looks like { error: true, result: [{ code, ... }] },
// and always holds a code. An error without one did not come from the server.
const answerOf = async <T>(
  request: () => Promise<T>,
): Promise<SosAnswer<T>> => {
  try {
    return { kind: 'ok', result: await request() };
  } catch (error) {
    // `axios.isAxiosError` tells TypeScript that `error` has `response` below.
    if (axios.isAxiosError(error) && error.response) {
      const result = error.response.data?.result;
      const code =
        Array.isArray(result) && typeof result[0]?.code === 'string'
          ? (result[0].code as string)
          : undefined;
      if (code) {
        return { kind: 'error', httpStatus: error.response.status, code };
      }
    }
    return { kind: 'none' };
  }
};

const isSosState = (state: unknown): state is SosIncidentState =>
  state === 'ACTIVE' || state === 'AWAITING_CLOSE' || state === 'CLOSED';

// `is SosIncident` tells TypeScript that a value that passes is an incident.
const isSosIncident = (value: any): value is SosIncident =>
  typeof value?.id === 'string' && isSosState(value.state);

// An answer that should hold an incident. A 200 that holds none (a Wi-Fi login
// page answers 200 to anything) counts as no answer: read as the server's, it
// would drop an SOS the co-op never got (row 345 review).
const incidentAnswerOf = async (
  request: () => Promise<SosIncident>,
): Promise<SosAnswer<SosIncident>> => {
  const answer = await answerOf(request);
  return answer.kind !== 'ok' || isSosIncident(answer.result)
    ? answer
    : { kind: 'none' };
};

export interface SosService {
  start: (body: {
    clientId: string;
    tapAgeMs: number;
    deliveryId?: string;
  }) => Promise<SosAnswer<SosIncident>>;
  // The rider's active SOS, or null. Throws when the server did not say (no
  // signal, or an answer that is not its own); asked at launch, and again then.
  getActive: () => Promise<SosIncident | null>;
  // What the server says about this very SOS now (row 341). An answer that is
  // not the server's own shape (a Wi-Fi login page answers 200 to anything)
  // counts as no answer.
  getState: (incidentId: string) => Promise<SosAnswer<SosIncidentState>>;
  sendPoints: (
    incidentId: string,
    points: SosPointToSend[],
  ) => Promise<SosAnswer<{ accepted: number }>>;
  end: (
    incidentId: string,
    kind: 'safe' | 'falseAlarm',
    tapAgeMs: number,
  ) => Promise<SosAnswer<SosIncident>>;
}

const sosService = (client: UClient): SosService => {
  const start: SosService['start'] = body =>
    incidentAnswerOf(async () => (await client.post('sos', body)).data.result);

  const getActive = async (): Promise<SosIncident | null> => {
    const { data } = await client.get('sos/active');
    // The server says "none" with an empty body, which arrives as ''.
    if (data === '' || data?.result === null) {
      return null;
    }
    if (!isSosIncident(data?.result)) {
      throw new Error('Not the server that answered sos/active');
    }
    return data.result;
  };

  const getState: SosService['getState'] = async incidentId => {
    const answer = await answerOf(
      async () =>
        (
          await client.get(`sos/${incidentId}`, {
            timeout: SOS_STATE_TIMEOUT_MS,
          })
        ).data,
    );
    if (answer.kind !== 'ok') {
      return answer;
    }
    const state = answer.result?.result?.state;
    return isSosState(state) ? { kind: 'ok', result: state } : { kind: 'none' };
  };

  const sendPoints: SosService['sendPoints'] = async (incidentId, points) => {
    const answer = await answerOf(
      async () =>
        (
          await client.post(`sos/${incidentId}/points`, { points })
        ).data,
    );
    if (answer.kind !== 'ok') {
      return answer;
    }
    // Sent only when the server counts what it took. Anything else is no
    // answer, so the phone keeps the positions and sends them again.
    const accepted = answer.result?.result?.accepted;
    return typeof accepted === 'number'
      ? { kind: 'ok', result: { accepted } }
      : { kind: 'none' };
  };

  const end: SosService['end'] = (incidentId, kind, tapAgeMs) =>
    incidentAnswerOf(
      async () =>
        (
          await client.post(
            `sos/${incidentId}/${kind === 'safe' ? 'safe' : 'false-alarm'}`,
            { tapAgeMs },
          )
        ).data.result,
    );

  return { start, getActive, getState, sendPoints, end };
};

export default sosService;
