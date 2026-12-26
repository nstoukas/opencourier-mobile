import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CalendarCheckIcon } from 'phosphor-react-native/src/icons/CalendarCheck';
import { CellSignalFullIcon } from 'phosphor-react-native/src/icons/CellSignalFull';
import { ChatTextIcon } from 'phosphor-react-native/src/icons/ChatText';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { CloudWarningIcon } from 'phosphor-react-native/src/icons/CloudWarning';
import { GpsSlashIcon } from 'phosphor-react-native/src/icons/GpsSlash';
import { PathIcon } from 'phosphor-react-native/src/icons/Path';
import { ProhibitIcon } from 'phosphor-react-native/src/icons/Prohibit';
import { SirenIcon } from 'phosphor-react-native/src/icons/Siren';
import { UserMinusIcon } from 'phosphor-react-native/src/icons/UserMinus';
import { WarningOctagonIcon } from 'phosphor-react-native/src/icons/WarningOctagon';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import {
  useDispatchState,
  WeatherSupplementView,
} from '@app/hooks/useDispatchState';
import { useWeatherSupplement } from '@app/hooks/useWeatherSupplement';
import { useOutboxItems } from '@app/hooks/useJobStepOutbox';
import { useConnectionTrouble } from '@app/hooks/useConnectionTrouble';
import { useEndedOfferNotice } from '@app/hooks/useEndedOfferNotice';
import {
  clearDoneNotice,
  DoneNotice,
  useDoneNotice,
} from '@app/services/doneNotice';
import { setEndedOffer } from '@app/services/offerAnswerResult';
import { useShiftNow } from '@app/hooks/useShiftNow';
import { openSosScreen } from '@app/hooks/useSos';
import {
  dismissNotice,
  useDismissedNotices,
} from '@app/services/dismissedNotices';
import { dismissRefused, OutboxItem } from '@app/services/jobStepOutbox';
import { useLatestFix } from '@app/services/latestFix';
import { useLocationOff } from '@app/services/locationOff';
import {
  dismissRemovalNotice,
  useRemovalNotices,
} from '@app/services/removalNotice/removalNotice';
import { useSetAsideJobs } from '@app/services/setAsideJobs';
import { UserStatus } from '@app/types/types';
import { dispatchStopSentence } from '@app/utilities/dispatchStopSentence';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { orderCodeOf } from '@app/utilities/jobCard';
import { HomeNotice, sortNotices } from '@app/utilities/homeNotices';
import { JOB_STEP_LABEL_KEY } from '@app/utilities/jobSteps';
import { openLocationSettings } from '@app/utilities/locationSettings';
import {
  removalNoticeText,
  removalNoticeTitle,
} from '@app/utilities/removalRequest';
import { isSignalWeak, metresOff } from '@app/utilities/weakSignal';

type Input = {
  userStatus: UserStatus;
  // The logged in rider: only their steps are shown.
  courierId: string | undefined;
  // Whether Home is the screen in front: shifts and the dispatch stop are polled only then.
  inFront: boolean;
  sosActive: boolean;
  holdsJob: boolean;
  // What is shown without its route; null when the route is there, loading or not needed.
  routeMissingFor: 'offer' | 'job' | null;
  // The offers (by key) and jobs (by id) on the phone, so the "offer has ended" notice goes when a new one comes.
  orderKeys: string[];
};

const DONE_TITLE_KEY: Record<DoneNotice['kind'], string> = {
  delivered: 'translations:delivered_notice',
  'food-returned': 'translations:cancelled_food_returned',
  'food-note-sent': 'translations:food_note_sent',
};

// Spec 0087 (AC-11, AC-12): what the rider just finished. The cross clears the store, like the next one.
const doneRow = (
  { kind, deliveryId, pay }: DoneNotice,
  t: (key: string) => string,
): HomeNotice => {
  const code = `#${orderCodeOf(deliveryId)}`;
  return {
    id: `job-done-${kind}-${deliveryId}`,
    kind: 'job-done',
    tone: 'blue',
    icon: CheckCircleIcon,
    title: t(DONE_TITLE_KEY[kind]),
    line: pay
      ? `${code} · +${formatCurrencyFromCents(pay.cents, pay.currencyCode)}`
      : code,
    onDismiss: clearDoneNotice,
  };
};

// Spec 0112 (AC-17): "Harsh weather: +20% on new orders, until 17:00", or nothing while it is off. No sound and
// no notification.
const weatherRows = (weather: WeatherSupplementView | null): HomeNotice[] => {
  if (!weather) {
    return [];
  }
  const id = `harsh-weather-${weather.startsAt}`;
  return [
    {
      id,
      kind: 'harsh-weather',
      tone: 'blue',
      icon: CloudWarningIcon,
      title: dispatchStopSentence(weather),
      onDismiss: () => dismissNotice(id),
    },
  ];
};

// The first refused step of each delivery: the later ones were refused with it (spec 0009, AC-6).
const firstRefusedOf = (items: OutboxItem[]): OutboxItem[] =>
  items.filter(
    (item, index) =>
      item.state === 'refused' &&
      items.findIndex(
        other =>
          other.state === 'refused' && other.deliveryId === item.deliveryId,
      ) === index,
  );

// Spec 0084: everything Home has to tell the rider, as one list, most urgent first. Each part reads the
// same source its old banner did.
export const useHomeNotices = ({
  userStatus,
  courierId,
  inFront,
  sosActive,
  holdsJob,
  routeMissingFor,
  orderKeys,
}: Input): HomeNotice[] => {
  const { t } = useTranslation();
  const mySteps = useOutboxItems().filter(item => item.courierId === courierId);
  const setAsideJobs = useSetAsideJobs();
  const locationOff = useLocationOff();
  const connection = useConnectionTrouble();
  const removals = useRemovalNotices();
  const { data: dispatch } = useDispatchState(inFront);
  const weather = useWeatherSupplement(dispatch);
  const shift = useShiftNow(inFront);
  const dismissed = useDismissedNotices();
  const endedOffer = useEndedOfferNotice(orderKeys);
  const done = useDoneNotice();

  const fix = useLatestFix();
  const accuracy = fix?.accuracyMetres ?? null;
  const askedRough = fix?.askedRough ?? false;
  const [signalWeak, setSignalWeak] = useState(false);
  useEffect(
    () => setSignalWeak(wasWeak => isSignalWeak(wasWeak, accuracy, askedRough)),
    [accuracy, askedRough],
  );

  const online = userStatus !== UserStatus.Offline;
  const notices: HomeNotice[] = [];

  // The rider's own SOS is active (spec 0022, AC-3).
  if (sosActive) {
    notices.push({
      id: 'sos',
      kind: 'sos',
      tone: 'sos',
      icon: SirenIcon,
      title: t('translations:sos_active_banner'),
      line: t('translations:sos_active_open'),
      onOpen: () => openSosScreen(),
    });
  }

  firstRefusedOf(mySteps).forEach(item =>
    notices.push({
      id: `step-refused-${item.deliveryId}`,
      kind: 'step-refused',
      tone: 'red',
      icon: WarningOctagonIcon,
      title: t('translations:step_refused_title', {
        step: t(JOB_STEP_LABEL_KEY[item.step]),
      }),
      line: t('translations:step_refused_line', {
        restaurant: item.restaurantName,
      }),
      tapToRead: true,
      onDismiss: () => {
        dismissRefused(item.courierId, item.deliveryId).catch(error =>
          console.log('Could not close the refused step', error),
        );
      },
      isAlert: true,
    }),
  );

  // Specs 0015 and 0070: a job the rider set aside with Later.
  setAsideJobs.forEach(job =>
    notices.push({
      id: `${job.kind}-${job.id}`,
      kind: job.kind,
      tone: 'red',
      icon: job.kind === 'job-cancelled' ? XCircleIcon : UserMinusIcon,
      title: job.title,
      line: job.line,
      onOpen: job.open,
      isAlert: true,
    }),
  );

  // Row 156: Online with the phone's location switched off. Nothing about it leaves the phone (value 5).
  if (locationOff && online) {
    notices.push({
      id: 'location-off',
      kind: 'location-off',
      tone: 'red',
      icon: GpsSlashIcon,
      title: t('translations:location_off_banner'),
      line: t('translations:location_off_turn_on'),
      onOpen: openLocationSettings,
    });
  }

  if (connection !== 'none') {
    const waiting = mySteps.filter(item => item.state === 'waiting').length;
    const lostLine =
      waiting > 0
        ? t('translations:connection_steps_waiting', { count: waiting })
        : t('translations:connection_retrying');
    notices.push({
      id: 'connection',
      kind: 'connection',
      tone: 'yellow',
      icon: CloudSlashIcon,
      title: t('translations:connection_off'),
      line:
        connection === 'refused'
          ? t('translations:connection_reopen')
          : lostLine,
    });
  }

  // Spec 0035 (AC-11): one per order, and never a count of how many times a rider asked.
  removals.forEach(removal => {
    const approved = removal.outcome === 'APPROVED';
    notices.push({
      id: `removal-${removal.deliveryId}`,
      kind: 'removal-answered',
      tone: approved ? 'green' : 'red',
      icon: approved ? CheckCircleIcon : ChatTextIcon,
      title: removalNoticeTitle(removal, t),
      line: removalNoticeText(removal, t),
      tapToRead: true,
      onDismiss: () => dismissRemovalNotice(removal.deliveryId),
    });
  });

  // Spec 0014 (AC-7): dispatch stopped for heat or a storm, or about to be.
  if (dispatch?.current) {
    notices.push({
      id: `dispatch-stopped-${dispatch.current.startsAt}`,
      kind: 'dispatch-stopped',
      tone: 'yellow',
      icon: ProhibitIcon,
      title: t('translations:dispatch_stopped_title'),
      line: dispatchStopSentence(dispatch.current),
      tapToRead: true,
      isAlert: true,
    });
  } else if (dispatch?.next) {
    const id = `dispatch-soon-${dispatch.next.startsAt}`;
    notices.push({
      id,
      kind: 'dispatch-stops-soon',
      tone: 'yellow',
      icon: ClockIcon,
      title: t('translations:dispatch_stops_soon_title'),
      line: dispatchStopSentence(dispatch.next),
      tapToRead: true,
      onDismiss: () => dismissNotice(id),
    });
  }

  if (signalWeak && accuracy !== null && !locationOff && (online || holdsJob)) {
    notices.push({
      id: 'weak-signal',
      kind: 'weak-signal',
      tone: 'yellow',
      icon: CellSignalFullIcon,
      title: t('translations:weak_signal_title'),
      line: t('translations:weak_signal_line', { metres: metresOff(accuracy) }),
    });
  }

  if (routeMissingFor) {
    notices.push({
      id: 'route',
      kind: 'route',
      tone: 'yellow',
      icon: PathIcon,
      title: t('translations:route_not_available'),
      line:
        routeMissingFor === 'job'
          ? t('translations:route_navigation_works')
          : undefined,
    });
  }

  if (done) {
    notices.push(doneRow(done, t));
  }

  // Spec 0085 (AC-10). Its cross clears the store itself: `dismissNotice` would hide the next one too.
  if (endedOffer) {
    notices.push({
      id: `offer-ended-${endedOffer.id}`,
      kind: 'offer-ended',
      tone: 'blue',
      icon: ClockIcon,
      title: endedOffer.title,
      onDismiss: () => setEndedOffer(null),
    });
  }

  notices.push(...weatherRows(weather));

  if (shift) {
    const id = `shift-${shift.key}`;
    notices.push({
      id,
      kind: 'shift',
      tone: 'blue',
      icon: shift.endTime ? CalendarCheckIcon : CalendarBlankIcon,
      title: shift.endTime
        ? t('translations:shift_banner_on', { time: shift.endTime })
        : t('translations:shift_banner_free'),
      onDismiss: () => dismissNotice(id),
    });
  }

  return sortNotices(notices.filter(notice => !dismissed.has(notice.id)));
};
