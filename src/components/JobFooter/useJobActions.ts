import { useTranslation } from 'react-i18next';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { ArrowsSplitIcon } from 'phosphor-react-native/src/icons/ArrowsSplit';
import { ArrowUUpLeftIcon } from 'phosphor-react-native/src/icons/ArrowUUpLeft';
import { ChatCircleIcon } from 'phosphor-react-native/src/icons/ChatCircle';
import { HandPalmIcon } from 'phosphor-react-native/src/icons/HandPalm';
import { HandTapIcon } from 'phosphor-react-native/src/icons/HandTap';
import { HourglassMediumIcon } from 'phosphor-react-native/src/icons/HourglassMedium';
import { ListChecksIcon } from 'phosphor-react-native/src/icons/ListChecks';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { NavigationArrowIcon } from 'phosphor-react-native/src/icons/NavigationArrow';
import { PackageIcon } from 'phosphor-react-native/src/icons/Package';
import { PhoneIcon } from 'phosphor-react-native/src/icons/Phone';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { StorefrontIcon } from 'phosphor-react-native/src/icons/Storefront';
import { WarningIcon } from 'phosphor-react-native/src/icons/Warning';
import { Order } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import useOrder from '@app/hooks/useOrder';
import { useHandBackCountdown } from '@app/hooks/useHandBack';
import { useWaitClock } from '@app/hooks/useLeaveWait';
import { canHandBack } from '@app/utilities/handBackWindow';
import { canRequestRemoval } from '@app/utilities/removalRequest';
import {
  canLeaveSplit,
  canRequestSplit,
  isSplitOpen,
} from '@app/utilities/splitRequest';
import { canLeaveWait, isWaitingAtPickup } from '@app/utilities/waitClock';
import { isJobOver } from '@app/utilities/jobContact';
import { hasReachedStep } from '@app/utilities/jobSteps';
import { ARRIVAL_STEP } from '@app/utilities/arrival';
import {
  canMoveDropoffPin,
  cardStageOf,
  orderCodeOf,
} from '@app/utilities/jobCard';
import { streetLineOf } from '@app/utilities/dropoffPlace';
import { getPickedUpAt } from '@app/services/pickupTimes';
import { coopClock } from '@app/utilities/timeWorked';

// What a job's actions need from Home: each handler, and whether a send is on its way.
export type JobActionProps = {
  order: Order;
  // Row 362: the other order of two carried together. Only its Hand back is offered here.
  partner?: Order;
  partnerHandingBack?: boolean;
  // Spec 0018 (AC-12): opens the rider's navigation app toward the next stop.
  onNavigate?: (order: Order) => void;
  onCallRestaurant?: (order: Order) => void;
  // Spec 0016: "Pin wrong? Set it where I stand", and whether that move is running.
  onMovePin?: (order: Order) => void;
  movingPin?: boolean;
  onReportIssue: (order: Order) => void;
  // Spec 0032: a wrong or missing product, offered only at the customer's door.
  onReportProduct?: (order: Order) => void;
  // Left out when the co-op has set no dispatch number (row 72).
  onCallDispatch?: () => void;
  // Spec 0020: gives the order back inside the free window (asks first).
  // `name` says which of two orders it is.
  onHandBack?: (order: Order, name?: string) => void;
  handingBack?: boolean;
  // Spec 0033: leaves a late order once the co-op's limit has passed (asks first).
  onLeaveWait?: (order: Order) => void;
  leavingWait?: boolean;
  // Spec 0035: opens the Request removal screen, and takes back an open request (asks first).
  onRequestRemoval?: (order: Order) => void;
  onWithdrawRemoval?: (order: Order) => void;
  // A send or a withdraw of this job's request is on its way.
  removalBusy?: boolean;
  // Spec 0047: opens the "Doesn't fit one box" screen, and leaves an order dispatch
  // did not split in time (asks first).
  onRequestSplit?: (order: Order) => void;
  onLeaveSplit?: (order: Order) => void;
  // A send or a leave of this job's split request is on its way.
  splitBusy?: boolean;
  // Spec 0034 (AC-12): opens the chat with dispatch, its messages tagged with this job.
  // `chatUnseen` draws the unread dot.
  onOpenChat?: (order: Order) => void;
  chatUnseen?: boolean;
};

export type JobAction = {
  key: string;
  icon: PhosphorIcon;
  label: string;
  // A small second line: why the row is there, or what it is about.
  line?: string;
  onPress: () => void;
  tone?: 'destructive';
  disabled?: boolean;
  // A small dot: something new to read (the chat, spec 0034).
  dot?: boolean;
};

// Row 362: which of two orders a Hand back is about: the street it goes to, as the list of stops says it, or its
// code when there is no street or both go to the same one. Never the customer's name (spec 0086, AC-7).
const handBackName = (order: Order, other: Order): string => {
  const street = streetLineOf(order.dropoffLocation);
  return street && street !== streetLineOf(other.dropoffLocation)
    ? street
    : `#${orderCodeOf(order.id)}`;
};

// Spec 0086 (AC-10): the actions open only for a while. Each is a button of its own above the swipe, so a
// rider never has to look for one. Two orders carried together can each have a Hand back (row 362).
export const useTimedJobActions = ({
  order,
  partner,
  partnerHandingBack,
  onHandBack,
  handingBack,
  onLeaveWait,
  leavingWait,
  onLeaveSplit,
  splitBusy,
}: JobActionProps): JobAction[] => {
  const { t } = useTranslation();
  // These redraw each second while a time runs, so a button comes and goes by itself.
  const handBackSeconds = useHandBackCountdown(order.handBackUntilOnPhone);
  const partnerSeconds = useHandBackCountdown(partner?.handBackUntilOnPhone);
  useWaitClock(order.arrivedAtOnPhone, isWaitingAtPickup(order));
  useWaitClock(order.splitCreatedAtOnPhone, isSplitOpen(order));

  const now = Date.now();
  const actions: JobAction[] = [];
  if (onHandBack && canHandBack(order, now)) {
    const name = partner && handBackName(order, partner);
    actions.push({
      key: 'hand-back',
      icon: ArrowUUpLeftIcon,
      label: name
        ? t('translations:hand_back_button_named', {
            seconds: handBackSeconds,
            name,
          })
        : t('translations:hand_back_button', { seconds: handBackSeconds }),
      onPress: () => (name ? onHandBack(order, name) : onHandBack(order)),
      disabled: handingBack || partnerHandingBack,
    });
  }
  // Row 362: each order has its own window (spec 0048), so an order added to a job can be given back while the
  // panel is still about the first one.
  if (onHandBack && partner && canHandBack(partner, now)) {
    const name = handBackName(partner, order);
    actions.push({
      key: 'hand-back-partner',
      icon: ArrowUUpLeftIcon,
      label: t('translations:hand_back_button_named', {
        seconds: partnerSeconds,
        name,
      }),
      onPress: () => onHandBack(partner, name),
      disabled: handingBack || partnerHandingBack,
    });
  }
  if (onLeaveWait && canLeaveWait(order, now)) {
    actions.push({
      key: 'leave-wait',
      icon: HourglassMediumIcon,
      label: t('translations:leave_wait_button'),
      onPress: () => onLeaveWait(order),
      disabled: leavingWait,
    });
  }
  // Spec 0047 (AC-8): once a split request has waited past the co-op's limit.
  if (onLeaveSplit && canLeaveSplit(order, now)) {
    actions.push({
      key: 'leave-split',
      icon: SignOutIcon,
      label: t('translations:split_leave_button'),
      onPress: () => onLeaveSplit(order),
      tone: 'destructive',
      disabled: splitBusy,
    });
  }
  return actions;
};

type RowProps = JobActionProps & {
  // True while the panel has a Navigate button of its own.
  navigateShown: boolean;
  // Opens the items sheet; left out when the panel has its own Items button, or there are none.
  onItems?: () => void;
  itemsLine?: string;
};

// Spec 0086 (AC-13, AC-14): the rows behind the job's ⋯ button, only those that apply. What the panel
// already shows as a button is left out.
export const useJobActionRows = ({
  order,
  navigateShown,
  onItems,
  itemsLine,
  onNavigate,
  onCallRestaurant,
  onMovePin,
  movingPin,
  onReportIssue,
  onReportProduct,
  onCallDispatch,
  onRequestRemoval,
  onWithdrawRemoval,
  removalBusy,
  onRequestSplit,
  splitBusy,
  onOpenChat,
  chatUnseen,
}: RowProps): JobAction[] => {
  const { t } = useTranslation();
  const { imHere } = useOrder();
  // Draws again when the free hand back ends: Request removal opens then.
  useHandBackCountdown(order.handBackUntilOnPhone);
  if (isJobOver(order.status)) {
    return [];
  }
  const stage = cardStageOf(order.status);
  // The arrival at this stop is on record (on the server or waiting).
  const arrived = hasReachedStep(order.status, ARRIVAL_STEP[stage]);
  const atDoor =
    order.status === OrderStatus.courier_arrived_at_dropoff_location;

  const rows: JobAction[] = [];
  // Row 138 (operator, 23 Nov): only on the way to the restaurant, where the arrival starts the paid wait
  // (spec 0033) and the phone may have missed it. At the customer the Delivered swipe records it.
  if (!arrived && stage === 'pickup') {
    rows.push({
      key: 'here',
      icon: HandTapIcon,
      label: t('translations:im_here'),
      line: t('translations:im_here_hint'),
      onPress: () => {
        imHere(order).catch(error =>
          console.log("Could not queue I'm here", error),
        );
      },
    });
  }
  if (onNavigate && !navigateShown) {
    rows.push({
      key: 'navigate',
      icon: NavigationArrowIcon,
      label: t('translations:navigate'),
      onPress: () => onNavigate(order),
    });
  }
  if (onItems) {
    rows.push({
      key: 'items',
      icon: ListChecksIcon,
      label: t('translations:items_title'),
      line: itemsLine,
      onPress: onItems,
    });
  }
  if (onCallRestaurant && order.pickupPhoneNumber) {
    const name = order.pickupBusinessName || order.pickupName || '';
    // The time the rider swiped Picked up on this phone, never pickupReadyAt: that is the restaurant's
    // planned ready time. Unknown after a restart: the name only.
    const pickedUpAt = getPickedUpAt(order.id);
    rows.push({
      key: 'call-restaurant',
      icon: StorefrontIcon,
      label: t('translations:call_restaurant'),
      line:
        pickedUpAt === undefined
          ? name
          : t('translations:picked_up_at', {
              restaurant: name,
              time: coopClock(pickedUpAt),
            }),
      onPress: () => onCallRestaurant(order),
    });
  }
  if (onCallDispatch) {
    rows.push({
      key: 'dispatch',
      icon: PhoneIcon,
      label: t('translations:call_dispatch'),
      onPress: onCallDispatch,
    });
  }
  // Spec 0034 (AC-12): offered even with no dispatch number.
  if (onOpenChat) {
    rows.push({
      key: 'chat',
      icon: ChatCircleIcon,
      label: t('translations:chat'),
      line: chatUnseen ? t('translations:chat_unread') : undefined,
      onPress: () => onOpenChat(order),
      dot: chatUnseen,
    });
  }
  // Spec 0035 (AC-3, AC-5): neither while a send or a withdraw is on its way, so it cannot be sent twice.
  const removalOpen = order.removalRequest?.status === 'OPEN';
  if (removalOpen && onWithdrawRemoval && !removalBusy) {
    rows.push({
      key: 'withdraw-removal',
      icon: HandPalmIcon,
      label: t('translations:removal_withdraw'),
      line: t('translations:removal_waiting'),
      onPress: () => onWithdrawRemoval(order),
    });
  }
  if (
    !removalOpen &&
    onRequestRemoval &&
    !removalBusy &&
    canRequestRemoval(order, Date.now())
  ) {
    rows.push({
      key: 'request-removal',
      icon: HandPalmIcon,
      label: t('translations:request_removal'),
      onPress: () => onRequestRemoval(order),
    });
  }
  // Spec 0047 (AC-1): at the restaurant.
  if (onRequestSplit && !splitBusy && canRequestSplit(order)) {
    rows.push({
      key: 'request-split',
      icon: ArrowsSplitIcon,
      label: t('translations:split_doesnt_fit'),
      onPress: () => onRequestSplit(order),
    });
  }
  if (onMovePin && !movingPin && canMoveDropoffPin(order)) {
    rows.push({
      key: 'move-pin',
      icon: MapPinIcon,
      label: t('translations:pin_wrong_button'),
      onPress: () => onMovePin(order),
    });
  }
  // Spec 0032: at the customer's door the rider can report a wrong or missing product.
  if (onReportProduct && atDoor) {
    rows.push({
      key: 'report-product',
      icon: PackageIcon,
      label: t('translations:report_product'),
      onPress: () => onReportProduct(order),
    });
  }
  rows.push({
    key: 'report',
    icon: WarningIcon,
    label: t('translations:report_issue'),
    onPress: () => onReportIssue(order),
  });
  return rows;
};
