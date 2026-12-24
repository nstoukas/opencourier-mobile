import notifee, {
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';
import { Platform } from 'react-native';
import i18next from 'i18next';
// `type` brings in only the TypeScript description, no code.
import type { QueryClient } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import { notificationText } from '@app/utilities/notificationText';
import { orderCodeOf } from '@app/utilities/jobCard';

// Row 368: dispatch accepted an open offer for this rider. The offer turned into a job with no tap, and the free hand
// back is already running, so the phone says so with a sound. The server sends it over the live connection and by push.
export const JOB_ACCEPTED_CHANNEL_ID = 'job-accepted';
const NOTICE_PREFIX = 'job-accepted-';

export type JobAcceptedByDispatch = {
  deliveryId: string;
  shortId: string;
  restaurantName: string;
  acceptedAt: string;
  // When the free hand back ends (server time), null when there is none.
  handBackUntil: string | null;
};

const textOr = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.length > 0 ? value : fallback;

// The live message (`handBackUntil` null when there is none) or the push data ('' then).
export const parseJobAccepted = (
  raw: unknown,
): JobAcceptedByDispatch | null => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const m = raw as Record<string, unknown>;
  if (typeof m.deliveryId !== 'string' || m.deliveryId.length === 0) {
    return null;
  }
  return {
    deliveryId: m.deliveryId,
    shortId: textOr(m.shortId, orderCodeOf(m.deliveryId)),
    restaurantName: textOr(m.restaurantName, ''),
    acceptedAt: textOr(m.acceptedAt, ''),
    handBackUntil: textOr(m.handBackUntil, '') || null,
  };
};

// How long the free hand back lasts, in whole seconds, or 0 when there is none or it is over. The length is the
// difference of two server times, so a wrong phone clock cannot change it; the phone's clock only decides whether a push
// that came late still speaks of it.
const handBackSeconds = (job: JobAcceptedByDispatch, now: number): number => {
  if (job.handBackUntil === null) {
    return 0;
  }
  const until = Date.parse(job.handBackUntil);
  const seconds = Math.round((until - Date.parse(job.acceptedAt)) / 1000);
  // A time that could not be read gives NaN, and every comparison with NaN is false.
  return seconds > 0 && until > now ? seconds : 0;
};

// The notice's words in the phone's language: which job, then how long it can be handed back.
// `t` is i18next's translate function, passed in so the words can be tested.
export const jobAcceptedNoticeText = (
  job: JobAcceptedByDispatch,
  now: number,
  t: (key: string, options?: Record<string, unknown>) => string,
): { title: string; body?: string } => {
  const code = `#${job.shortId}`;
  const seconds = handBackSeconds(job, now);
  return {
    title: t('translations:job_accepted_by_dispatch', {
      job: job.restaurantName ? `${job.restaurantName} · ${code}` : code,
    }),
    body:
      seconds > 0
        ? t('translations:job_accepted_hand_back', { seconds })
        : undefined,
  };
};

const ensureChannel = async () => {
  if (Platform.OS !== 'android') {
    return;
  }
  await notifee.createChannel({
    id: JOB_ACCEPTED_CHANNEL_ID,
    name: i18next.t('translations:job_accepted_channel'),
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    // The phone's own sound: a channel with none is silent.
    sound: 'default',
  });
};

// Which accepts were already told while the app runs, so the live copy and the push show once. The accept's time is part
// of it: the same order can come back to this rider later and be accepted for them again.
const shown = new Set<string>();

export const receiveJobAccepted = async (
  raw: unknown,
  queryClient: QueryClient,
): Promise<void> => {
  const job = parseJobAccepted(raw);
  if (!job) {
    return;
  }
  // First, so a notice that cannot be posted (no permission) never stops the job from showing.
  [QueryKeys.newOrders, QueryKeys.inProgressOrders].forEach(key =>
    queryClient.invalidateQueries({ queryKey: [key] }),
  );
  const key = `${job.deliveryId}|${job.acceptedAt}`;
  if (shown.has(key)) {
    return;
  }
  // Marked before the first await, so the two copies arriving together post one notice; given back on failure.
  shown.add(key);
  try {
    await ensureChannel();
    const text = jobAcceptedNoticeText(
      job,
      Date.now(),
      i18next.t.bind(i18next),
    );
    await notifee.displayNotification({
      id: `${NOTICE_PREFIX}${job.deliveryId}`,
      // The restaurant's name is outside text: escaped on Android (row 105).
      title: notificationText(text.title),
      body: text.body,
      android: {
        channelId: JOB_ACCEPTED_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
      },
      ios: { sound: 'default' },
    });
  } catch (error) {
    shown.delete(key);
    throw error;
  }
};

// For tests only: forget which notices were posted.
export const resetJobAcceptedForTests = (): void => {
  shown.clear();
};

// At logout and when a session ends: forget them and take the notices out of the shade. Never throws.
export const clearJobAcceptedNotices = async (): Promise<void> => {
  shown.clear();
  try {
    const displayed = await notifee.getDisplayedNotifications();
    await Promise.all(
      displayed
        .filter(item => item.id?.startsWith(NOTICE_PREFIX))
        .map(item => notifee.cancelNotification(item.id as string)),
    );
  } catch (error) {
    console.log(
      'Could not clear the job accepted notifications',
      (error as Error)?.message,
    );
  }
};
