import axios from 'axios';
import { services } from '@app/services/service';

// Row 208: a step that got no answer (no signal, or the 10 s timeout) may still have landed on the server, so the
// rider must not be told it failed until the app has asked. The rider's own jobs say it: a Leave or a hand back
// that landed takes the job off the rider, so it is no longer among them.
//   LANDED      the job is not the rider's any more: the step went through (or the job left them another way,
//               which the app shows the same, by taking the card away)
//   NOT_LANDED  the job is still the rider's: the step did not go through
//   UNKNOWN     the check got no answer either: the app cannot tell, and must not say it failed
export type NoAnswerOutcome = 'LANDED' | 'NOT_LANDED' | 'UNKNOWN';

// A proxy in front of the server that gave up waiting (502 bad gateway, 504 gateway timeout) answers for it: the
// server may still have acted (row 208 review). The backend itself never sends these two.
const GATEWAY_GAVE_UP = [502, 504];

// True when the server itself never answered: no answer at all, or only a proxy's. An answer from the server, even a
// refusal, is not this case.
export const gotNoAnswer = (error: unknown): boolean =>
  axios.isAxiosError(error) &&
  (!error.response || GATEWAY_GAVE_UP.includes(error.response.status));

// Reads the rider's jobs once and says whether the step on `orderId` landed. Never throws.
export const checkAfterNoAnswer = async (
  orderId: string,
): Promise<NoAnswerOutcome> => {
  try {
    // One page of 10 jobs; a rider holds at most two (spec 0048), so a job missing from it is really gone.
    const jobs = await services.orderService.getInProgressOrders();
    return jobs.some(job => job.id === orderId) ? 'NOT_LANDED' : 'LANDED';
  } catch (error) {
    // The message only: the whole error would print the rider's token.
    console.log('Could not check the jobs again', (error as Error)?.message);
    return 'UNKNOWN';
  }
};
