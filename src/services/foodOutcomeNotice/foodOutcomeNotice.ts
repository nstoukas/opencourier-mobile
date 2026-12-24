import notifee from '@notifee/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18next from 'i18next';
// `type` brings in only the TypeScript description, no code.
import type { QueryClient } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import { notificationText } from '@app/utilities/notificationText';
import { orderCodeOf } from '@app/utilities/jobCard';
import {
  addId,
  FoodOutcome,
  readIds,
} from '@app/services/cancelledJobs/cancelledJobs';
import {
  ensureJobFinishedChannel,
  JOB_FINISHED_CHANNEL_ID,
} from '@app/services/jobFinished/jobFinished';
import { SMALL_ICON } from '@app/services/notifications/smallIcon';

// Spec 0081 (AC-13): dispatch recorded for this rider what happened to food cancelled after pickup. The server sends
// it over the live connection and by push. The phone reads the cancelled jobs and Earnings again, and shows one quiet
// notice per delivery: a later Returned replaces Not returned, never the other way round.
const NOTICE_PREFIX = 'food-outcome-';
// The deliveries whose Returned notice was shown, kept on the phone for 24 hours (as long as a push is kept), so a
// push that arrives after the app was closed is still checked against it.
const RETURNED_SHOWN_KEY = 'foodReturnedNoticeShown';

export type FoodOutcomeRecorded = {
  deliveryId: string;
  shortId: string;
  outcome: FoodOutcome;
};

// The live message and the push data carry the same three fields, all text. Anything else is null.
export const parseFoodOutcomeRecorded = (
  raw: unknown,
): FoodOutcomeRecorded | null => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const m = raw as Record<string, unknown>;
  if (typeof m.deliveryId !== 'string' || m.deliveryId.length === 0) {
    return null;
  }
  if (m.outcome !== 'RETURNED' && m.outcome !== 'NOT_RETURNED') {
    return null;
  }
  const shortId =
    typeof m.shortId === 'string' && m.shortId.length > 0
      ? m.shortId
      : orderCodeOf(m.deliveryId);
  return { deliveryId: m.deliveryId, shortId, outcome: m.outcome };
};

// The notice's one line in the phone's language. It never carries the note, the admin's name or money.
// `t` is i18next's translate function, passed in so the words can be tested.
export const foodOutcomeNoticeTitle = (
  recorded: FoodOutcomeRecorded,
  t: (key: string, options?: Record<string, unknown>) => string,
): string =>
  t(
    recorded.outcome === 'RETURNED'
      ? 'translations:food_outcome_returned'
      : 'translations:food_outcome_not_returned',
    { code: recorded.shortId },
  );

// Which notices were posted while the app runs (delivery and outcome), so the live copy and the push show once.
const shown = new Set<string>();

// One at a time, in the order they came: a phone switched on after a while gets its pushes in a burst, and two handled
// together could each miss what the other just showed. The same chain of promises as `writing` in heldArrivals.ts.
let last: Promise<unknown> = Promise.resolve();
const inTurn = (work: () => Promise<void>): Promise<void> => {
  const next = last.then(work);
  // A failure goes to its own caller; it must not stop the ones waiting behind it.
  last = next.catch(() => undefined);
  return next;
};

const showNotice = async (recorded: FoodOutcomeRecorded): Promise<void> => {
  const { deliveryId, outcome } = recorded;
  const key = `${deliveryId}|${outcome}`;
  // Once Returned was shown, a second copy of it and a late Not returned are both ignored. The memory is asked as well
  // as the phone's storage, in case the save below failed.
  const returnedShown =
    shown.has(`${deliveryId}|RETURNED`) ||
    (await readIds(RETURNED_SHOWN_KEY, Date.now()))[deliveryId] !== undefined;
  if (returnedShown || shown.has(key)) {
    return;
  }
  await ensureJobFinishedChannel();
  await notifee.displayNotification({
    // The delivery's id alone, without the outcome, so Returned replaces Not returned in the shade.
    id: `${NOTICE_PREFIX}${deliveryId}`,
    title: notificationText(
      foodOutcomeNoticeTitle(recorded, i18next.t.bind(i18next)),
    ),
    android: {
      smallIcon: SMALL_ICON,
      channelId: JOB_FINISHED_CHANNEL_ID,
      pressAction: { id: 'default' },
    },
  });
  // Marked only once it is really shown, so the other copy can still show it if this one failed.
  shown.add(key);
  if (outcome === 'RETURNED') {
    await addId(RETURNED_SHOWN_KEY, deliveryId, Date.now()).catch(error =>
      console.log('Could not keep the food returned mark', error),
    );
  }
};

// A message from the live connection or a push. The refetch goes first, so a notice that cannot be posted never stops
// it: an open card about this food closes, and Earnings shows the new line and the pay.
export const receiveFoodOutcome = async (
  raw: unknown,
  queryClient: QueryClient,
): Promise<void> => {
  const recorded = parseFoodOutcomeRecorded(raw);
  if (!recorded) {
    return;
  }
  [
    QueryKeys.cancelledJobs,
    // The figure on the Map: food returned pays the trip (row 371).
    QueryKeys.timeWorkedCurrent,
    QueryKeys.earningsMonth,
    QueryKeys.earningsDelivery,
  ].forEach(key => queryClient.invalidateQueries({ queryKey: [key] }));
  await inTurn(() => showNotice(recorded));
};

// For tests only: forget what the memory holds, as when Android closes the app. The phone's storage stays.
export const resetFoodOutcomeNoticesForTests = (): void => {
  shown.clear();
  last = Promise.resolve();
};

// At logout and when a session ends: forget them, on the phone too, and take the notices out of the shade. In turn,
// so a notice being posted at that moment is removed as well. Never throws.
export const clearFoodOutcomeNotices = (): Promise<void> =>
  inTurn(async () => {
    shown.clear();
    await AsyncStorage.removeItem(RETURNED_SHOWN_KEY).catch(error =>
      console.log('Could not clear the food returned marks', error),
    );
    try {
      const displayed = await notifee.getDisplayedNotifications();
      await Promise.all(
        displayed
          .filter(item => item.id?.startsWith(NOTICE_PREFIX))
          .map(item => notifee.cancelNotification(item.id as string)),
      );
    } catch (error) {
      console.log(
        'Could not clear the food outcome notifications',
        (error as Error)?.message,
      );
    }
  });
