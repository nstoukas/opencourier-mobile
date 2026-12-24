// Spec 0070 (row 225). A job this rider held was taken away: an admin gave it to another rider, or a dispatch stop
// returned it to waiting. The app shows a full screen card in the cancelled card's look with what happened and what the
// co-op pays for it. Nothing here decides pay: the server reads it from the payout row.
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidImportance } from '@notifee/react-native';
import i18next from 'i18next';
import { client } from '@app/services/Client';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { notificationText } from '@app/utilities/notificationText';
import {
  addId,
  CANCELLED_JOBS_CHANNEL_ID,
  CANCELLED_VIBRATION,
  ensureCancelledChannel,
  readIds,
} from '@app/services/cancelledJobs/cancelledJobs';
import { SMALL_ICON } from '@app/services/notifications/smallIcon';

export type TakenAwayKind = 'REASSIGNED' | 'DISPATCH_STOP';

// What `GET deliveries/taken-away` answers for each taking away: nothing about the customer, the admin's note or the
// rider it went to.
export type TakenAwayJob = {
  // The act's event id: one entry per taking away.
  id: string;
  deliveryId: string;
  orderReference: string | null;
  restaurantName: string;
  kind: TakenAwayKind;
  takenAt: string;
  // Taken after pickup (only a Reassign can): the rider still has the food.
  pickedUp: boolean;
  // Cents as paid; null when no payout was recorded (then "ask dispatch").
  payAmount: number | null;
  currencyCode: string;
};

export const fetchTakenAwayJobs = async (): Promise<TakenAwayJob[]> => {
  const { data } = await client.get('deliveries/taken-away');
  // Every response is wrapped by the backend as { error, result }.
  return data.result.data;
};

// The entry the card shows now: the newest one not closed with OK.
export const takenAwayNeedingAttention = (
  jobs: TakenAwayJob[] | undefined,
  acknowledged: Set<string>,
): TakenAwayJob | undefined => jobs?.find(job => !acknowledged.has(job.id));

// AC-1: what happened, in the fewest words.
export const takenAwayTitle = (job: Pick<TakenAwayJob, 'kind'>): string =>
  job.kind === 'DISPATCH_STOP'
    ? i18next.t('translations:taken_away_stop')
    : i18next.t('translations:taken_away_reassigned');

// AC-2: the pay line. Its own keys: on the cancelled card a null pay means "still being written", here "ask dispatch".
export const takenAwayPayText = (
  job: Pick<TakenAwayJob, 'payAmount' | 'currencyCode'>,
): string =>
  job.payAmount === null
    ? i18next.t('translations:taken_away_pay_ask')
    : i18next.t('translations:taken_away_pay', {
        amount: formatCurrencyFromCents(job.payAmount, job.currencyCode),
      });

// --- Kept on the phone: which entries were alerted, and which closed with OK (24 h, like cancelled jobs) ---

const ALERTED_KEY = 'takenAwayJobsAlerted';
const ACKNOWLEDGED_KEY = 'takenAwayJobsAcknowledged';

export const loadTakenAwayAcknowledged = async (
  now = Date.now(),
): Promise<Set<string>> =>
  new Set(Object.keys(await readIds(ACKNOWLEDGED_KEY, now)));

export const acknowledgeTakenAway = (id: string, now = Date.now()) =>
  addId(ACKNOWLEDGED_KEY, id, now);

// AC-9: a Reassign raises the alert once per entry, on the cancelled jobs channel. A dispatch stop's entries raise none
// (the stop's own notice already rang); they are remembered as alerted all the same. Returns the ids it alerted.
export const alertNewTakenAway = async (
  jobs: Pick<TakenAwayJob, 'id' | 'kind' | 'restaurantName'>[],
  now = Date.now(),
): Promise<string[]> => {
  const alerted = await readIds(ALERTED_KEY, now);
  const fresh = jobs.filter(job => alerted[job.id] === undefined);
  if (fresh.length === 0) {
    return [];
  }
  const ringing = fresh.filter(job => job.kind === 'REASSIGNED');
  if (ringing.length > 0) {
    await ensureCancelledChannel();
  }
  for (const job of ringing) {
    await notifee.displayNotification({
      id: `taken-away-${job.id}`,
      title: takenAwayTitle(job),
      // The restaurant's name is outside text: escaped on Android (row 105).
      body: notificationText(job.restaurantName),
      android: {
        smallIcon: SMALL_ICON,
        channelId: CANCELLED_JOBS_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        vibrationPattern: CANCELLED_VIBRATION,
        pressAction: { id: 'default' },
      },
    });
  }
  for (const job of fresh) {
    alerted[job.id] = now;
  }
  await AsyncStorage.setItem(ALERTED_KEY, JSON.stringify(alerted));
  return ringing.map(job => job.id);
};
