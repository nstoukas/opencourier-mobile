import notifee, { AndroidImportance } from '@notifee/react-native';
import { Platform } from 'react-native';
import i18next from 'i18next';
import { escapeHtml } from '@app/utilities/escapeHtml';
import { orderCodeOf } from '@app/utilities/jobCard';
import { SMALL_ICON } from '@app/services/notifications/smallIcon';

// Spec 0055 (AC-10): dispatch marked a job this rider held delivered for them (their phone had died). The server
// sends it over the live connection and by push; the phone shows one quiet notice per delivery. The refetch of the
// jobs and the rider's status is the DELIVERY_STATUS_UPDATED the drop off already sends, not this.
export const JOB_FINISHED_CHANNEL_ID = 'job-finished';
const NOTICE_PREFIX = 'job-finished-';

export type JobFinished = {
  deliveryId: string;
  shortId: string;
  finishedAt: string;
  setOffline: boolean;
};

// The live message (setOffline a boolean) or the push data (every value a string, "true" or "false").
export const parseJobFinished = (raw: unknown): JobFinished | null => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const m = raw as Record<string, unknown>;
  if (typeof m.deliveryId !== 'string' || m.deliveryId.length === 0) {
    return null;
  }
  const shortId =
    typeof m.shortId === 'string' && m.shortId.length > 0
      ? m.shortId
      : orderCodeOf(m.deliveryId);
  return {
    deliveryId: m.deliveryId,
    shortId,
    finishedAt: typeof m.finishedAt === 'string' ? m.finishedAt : '',
    setOffline: m.setOffline === true || m.setOffline === 'true',
  };
};

// The notice's words in the phone's language: the job, then the Offline line when dispatch also set it.
// `t` is i18next's translate function, passed in so the words can be tested.
export const jobFinishedNoticeText = (
  finished: JobFinished,
  t: (key: string, options?: Record<string, unknown>) => string,
): { title: string; body?: string } => ({
  title: t('translations:job_finished_by_dispatch', {
    shortId: finished.shortId,
  }),
  body: finished.setOffline
    ? t('translations:job_finished_offline')
    : undefined,
});

// Which deliveries' notices were already posted while the app runs, so the live copy and the push show once.
const shown = new Set<string>();

// Exported for the food outcome notice (spec 0081), which is posted on the same quiet channel.
export const ensureJobFinishedChannel = async () => {
  if (Platform.OS !== 'android') {
    return;
  }
  // Quiet: the rider is told, not alerted (the job is already done). LOW shows in the shade with no sound; Android
  // fixes a channel's importance when it is first made, so it must be right before the first notice.
  await notifee.createChannel({
    id: JOB_FINISHED_CHANNEL_ID,
    name: i18next.t('translations:job_finished_channel'),
    importance: AndroidImportance.LOW,
  });
};

export const receiveJobFinished = async (raw: unknown): Promise<void> => {
  const finished = parseJobFinished(raw);
  if (!finished || shown.has(finished.deliveryId)) {
    return;
  }
  // Marked before the first await, so the two copies arriving together post one notice; given back on failure.
  shown.add(finished.deliveryId);
  try {
    await ensureJobFinishedChannel();
    const text = jobFinishedNoticeText(finished, i18next.t.bind(i18next));
    await notifee.displayNotification({
      // One id per delivery, so a second copy that slips through replaces the first instead of stacking.
      id: `${NOTICE_PREFIX}${finished.deliveryId}`,
      title: Platform.OS === 'android' ? escapeHtml(text.title) : text.title,
      body:
        text.body && Platform.OS === 'android'
          ? escapeHtml(text.body)
          : text.body,
      android: {
        smallIcon: SMALL_ICON,
        channelId: JOB_FINISHED_CHANNEL_ID,
        pressAction: { id: 'default' },
      },
    });
  } catch (error) {
    shown.delete(finished.deliveryId);
    throw error;
  }
};

// For tests only: forget which notices were posted.
export const resetJobFinishedForTests = (): void => {
  shown.clear();
};

// At logout and when a session ends: forget them and take the notices out of the shade. Never throws.
export const clearJobFinishedNotices = async (): Promise<void> => {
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
      'Could not clear the job finished notifications',
      (error as Error)?.message,
    );
  }
};
