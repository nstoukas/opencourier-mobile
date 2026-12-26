// Spec 0015. A job this rider held was cancelled after they accepted it: the app raises an alert of
// its own once per job, shows a full screen card with the pay and what to do with the food, and,
// after a pickup, records what happened to the food. Nothing here decides pay: the server pays.
import { notificationText } from '@app/utilities/notificationText';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';
import i18next from 'i18next';
import { client } from '@app/services/Client';
import { RoutePoint } from '@app/types/route';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { SMALL_ICON } from '@app/services/notifications/smallIcon';

export type CancelledBy = 'RESTAURANT' | 'CUSTOMER' | 'COOP';
export type FoodOutcome = 'RETURNED' | 'NOT_RETURNED';

// What `GET deliveries/cancelled-jobs` answers for each job: nothing about the customer.
export type CancelledJob = {
  id: string;
  orderReference: string | null;
  pickupName: string;
  pickupBusinessName: string;
  pickupAddress: string;
  // Where the food goes back (spec 0094). Missing from an older server, null when nothing goes back.
  pickupPoint?: RoutePoint | null;
  pickupPhoneNumber: string;
  cancelledBy: CancelledBy;
  cancelledAt: string;
  pickedUp: boolean;
  // Cents; null until the server has written the pay.
  payAmount: number | null;
  currencyCode: string;
  foodOutcome: FoodOutcome | null;
  // Row 377: the rider left it after a split nobody answered, and the cents paid for that wait (0 none, null still
  // being recorded). Both missing from an older server.
  leftSplit?: boolean;
  splitWaitPayAmount?: number | null;
  // Row 419: the offer had harsh weather and payAmount left it out. Missing from an older server.
  payWithoutWeather?: boolean;
};

export const fetchCancelledJobs = async (): Promise<CancelledJob[]> => {
  const { data } = await client.get('deliveries/cancelled-jobs');
  // Every response is wrapped by the backend as { error, result }.
  return data.result.data;
};

export const sendFoodOutcome = async (
  deliveryId: string,
  outcome: FoodOutcome,
  note?: string,
): Promise<void> => {
  await client.post(`deliveries/${deliveryId}/food-outcome`, {
    outcome,
    ...(note ? { note } : {}),
  });
};

// The job the card shows now: the newest one still waiting for the rider. After a pickup that is
// until the food outcome is recorded; before a pickup, until the rider taps OK.
export const jobNeedingAttention = (
  jobs: CancelledJob[] | undefined,
  acknowledged: Set<string>,
): CancelledJob | undefined =>
  jobs?.find(job =>
    job.pickedUp ? job.foodOutcome === null : !acknowledged.has(job.id),
  );

// A lookup, not a key built from the server's value: an unknown value reads as the co-op's words
// instead of a raw translation key (row 32 review).
const CANCELLED_BY_KEYS: Record<CancelledBy, string> = {
  RESTAURANT: 'translations:cancelled_by_restaurant',
  CUSTOMER: 'translations:cancelled_by_customer',
  COOP: 'translations:cancelled_by_coop',
};

export const cancelledByText = (by: CancelledBy): string =>
  i18next.t(CANCELLED_BY_KEYS[by] ?? CANCELLED_BY_KEYS.COOP);

export const cancelledPayText = (job: CancelledJob): string => {
  const wait = job.leftSplit ? job.splitWaitPayAmount : 0;
  // `== null` is true for null and for undefined.
  if (job.payAmount === null || wait == null) {
    return i18next.t('translations:cancelled_pay_recording');
  }
  // Each sentence names only what paid: the co-op's rules can give nothing for the trip, or for the wait.
  const trip = job.payAmount > 0;
  const pay = i18next.t(
    !job.leftSplit || (!trip && wait === 0)
      ? 'translations:cancelled_pay'
      : !trip
      ? 'translations:split_left_pay_wait_only'
      : wait > 0
      ? 'translations:split_left_pay_with_wait'
      : 'translations:split_left_pay',
    { amount: formatCurrencyFromCents(job.payAmount + wait, job.currencyCode) },
  );
  // Row 419: the offer said more, because it included harsh weather.
  return job.payWithoutWeather
    ? i18next.t('translations:cancelled_pay_without_weather', { pay })
    : pay;
};

// "Job cancelled", or that the rider left it themselves (row 377).
export const cancelledTitle = (job: Pick<CancelledJob, 'leftSplit'>): string =>
  i18next.t(
    job.leftSplit
      ? 'translations:split_left_title'
      : 'translations:cancelled_title',
  );

// The notice's line under the title. A push knows only the id: no restaurant, no canceller and no pay.
const alertBody = (job: AlertJob): string => {
  if (!job.pickupBusinessName) {
    return i18next.t(
      job.leftSplit
        ? 'translations:split_left_body_unknown'
        : 'translations:cancelled_body_unknown',
    );
  }
  // The restaurant's name is outside text: escaped on Android (row 105).
  return notificationText(
    job.leftSplit
      ? `${job.pickupBusinessName}: ${cancelledPayText(job as CancelledJob)}`
      : i18next.t('translations:cancelled_body', {
          restaurant: job.pickupBusinessName,
          by: cancelledByText(job.cancelledBy ?? 'COOP'),
        }),
  );
};

// --- The alert, once per job ---------------------------------------------

// Android fixes a channel's sound when the channel is first made. The first build made
// 'cancelled-jobs' with no sound (row 32 verify), so the channel moved to a new id when the sound
// was added; changing the sound again needs another new id.
export const CANCELLED_JOBS_CHANNEL_ID = 'cancelled-job-alerts';
// Long buzzes, unlike an offer's ring, so a rider in gloves knows which it is without looking.
// notifee needs an even number of values, every one above 0 (wait, buzz, wait, buzz...): a leading
// 0 made it refuse the channel, so no alert ever sounded (row 32 verify).
export const CANCELLED_VIBRATION = [300, 1000, 400, 1000, 400, 1000];
const ALERTED_KEY = 'cancelledJobsAlerted';
const ACKNOWLEDGED_KEY = 'cancelledJobsAcknowledged';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Creating a channel that exists already changes nothing, so this runs before every alert. Shared with the taken away
// alert (spec 0070), which rings on the same channel.
export const ensureCancelledChannel = async () => {
  if (Platform.OS !== 'android') {
    return;
  }
  await notifee.createChannel({
    id: CANCELLED_JOBS_CHANNEL_ID,
    name: i18next.t('translations:cancelled_channel'),
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    // The phone's own notification sound (AC-7; decision 32.9: no custom sound file). Without it
    // the channel was silent.
    sound: 'default',
    vibration: true,
    vibrationPattern: CANCELLED_VIBRATION,
  });
};

// Ids kept on the phone with the time they were added, pruned after 24 hours (the server only
// sends jobs cancelled in the last 24 hours, so an older id can never come back).
export type IdTimes = Record<string, number>;

// Exported for the taken away card (spec 0070), which keeps its own keys the same way.
export const readIds = async (key: string, now: number): Promise<IdTimes> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    const ids: IdTimes = {};
    if (parsed && typeof parsed === 'object') {
      for (const [id, at] of Object.entries(
        parsed as Record<string, unknown>,
      )) {
        if (typeof at === 'number' && now - at < ONE_DAY_MS) {
          ids[id] = at;
        }
      }
    }
    return ids;
  } catch {
    // Unreadable: start again. At worst a job alerts a second time, never not at all.
    return {};
  }
};

export const addId = async (key: string, id: string, now: number) => {
  const ids = await readIds(key, now);
  ids[id] = now;
  await AsyncStorage.setItem(key, JSON.stringify(ids));
};

export const loadAcknowledged = async (
  now = Date.now(),
): Promise<Set<string>> =>
  new Set(Object.keys(await readIds(ACKNOWLEDGED_KEY, now)));

export const acknowledgeJob = (id: string, now = Date.now()) =>
  addId(ACKNOWLEDGED_KEY, id, now);

// What an alert needs: a whole job from the list, or the little a push carries.
type AlertJob = Pick<CancelledJob, 'id' | 'pickupBusinessName'> &
  Partial<CancelledJob>;

// Raises the alert for each job not alerted before, and remembers it (AC-7). Returns the ids it
// alerted. The open app and a push both call this, so a job alerts once whichever comes first.
// A push knows only the id: no name and no canceller, which the generic body covers.
export const alertNewCancelledJobs = async (
  jobs: AlertJob[],
  now = Date.now(),
): Promise<string[]> => {
  const alerted = await readIds(ALERTED_KEY, now);
  const fresh = jobs.filter(job => alerted[job.id] === undefined);
  if (fresh.length === 0) {
    return [];
  }
  await ensureCancelledChannel();
  for (const job of fresh) {
    await notifee.displayNotification({
      id: `cancelled-${job.id}`,
      title: cancelledTitle(job),
      body: alertBody(job),
      android: {
        smallIcon: SMALL_ICON,
        channelId: CANCELLED_JOBS_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        vibrationPattern: CANCELLED_VIBRATION,
        pressAction: { id: 'default' },
      },
    });
    alerted[job.id] = now;
  }
  await AsyncStorage.setItem(ALERTED_KEY, JSON.stringify(alerted));
  return fresh.map(job => job.id);
};
