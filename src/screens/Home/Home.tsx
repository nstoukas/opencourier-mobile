import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Linking, View, useWindowDimensions } from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { styles } from './Home.styles';
import { CancelledJobCard } from '@app/components/CancelledJobCard/CancelledJobCard';
import { TakenAwayJobCard } from '@app/components/TakenAwayJobCard/TakenAwayJobCard';
import { NewOrderCell } from '@app/components/NewOrderCell/NewOrderCell';
import { StackOfferCell } from '@app/components/StackOfferCell/StackOfferCell';
import { AddOnOfferCell } from '@app/components/AddOnOfferCell/AddOnOfferCell';
import { StackStopList } from '@app/components/StackStopList/StackStopList';
import { InProgressCell } from '@app/components/InProgressCell/InProgressCell';
import { JobFooter } from '@app/components/JobFooter/JobFooter';
import type { JobActionProps } from '@app/components/JobFooter/useJobActions';
import { RouteMap } from '@app/components/RouteMap/RouteMap';
import { HomeBar } from '@app/components/HomeBar/HomeBar';
import { MapNotices } from '@app/components/MapNotices/MapNotices';
import { HomeCard, HomeCardMode } from '@app/components/HomeCard/HomeCard';
import { NoteStop, Order, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';
import { streetLineOf } from '@app/utilities/dropoffPlace';
import { RoutePoint } from '@app/types/route';
import { TabScreenProp, TabScreens } from '@app/navigation/tabs/types';
import { MainScreens } from '@app/navigation/main/types';
import { RootScreen } from '@app/navigation/types';
import { useHomeOrders } from '@app/hooks/useHomeOrders';
import { useChangeStatus } from '@app/hooks/useChangeStatus';
import {
  AnswerProblem,
  useAnswerProblem,
} from '@app/services/offerAnswerResult';
import { offerKeyOf } from '@app/services/offerPush/answeredOffers';
import { offerPayOf } from '@app/utilities/offerPay';
import { OfferAnswerError } from '@app/components/OfferPanel/OfferAnswerError';
import { OfferPay } from '@app/components/OfferPanel/OfferPay';
import { OfferTimer } from '@app/components/OfferPanel/OfferTimer';
import { useHomeNotices } from '@app/hooks/useHomeNotices';
import useUser from '@app/hooks/useUser';
import { useIsDispatchStopped } from '@app/hooks/useDispatchState';
import { prepareToGoOnline } from '@app/services/offerPush/goOnlineChecks';
import { confirmLocationForOnline } from '@app/services/locationForOnline';
import { cancelOfferAlert } from '@app/services/offerPush/offerAlert';
import { showDialog } from '@app/services/dialog';
import { isHomeInFront } from '@app/navigation/navigationRef';
import { smsUrl, telUrl } from '@app/utilities/jobContact';
import { useJobContact } from '@app/hooks/useJobContact';
import useAddressNotes from '@app/hooks/useAddressNotes';
import { AddressNoteActions } from '@app/components/JobNotesLine/JobNotesLine';
import { useMoveDropoffPin } from '@app/hooks/useMoveDropoffPin';
import { useHandBack } from '@app/hooks/useHandBack';
import { useLeaveWait } from '@app/hooks/useLeaveWait';
import {
  useRemovalBusy,
  useWithdrawRemoval,
} from '@app/hooks/useRemovalRequest';
import { useLeaveSplit, useSplitBusy } from '@app/hooks/useSplitRequest';
import { useDeliveryRoute } from '@app/hooks/useDeliveryRoute';
import { useStackRoute } from '@app/hooks/useStackRoute';
import {
  attachAddOnJobs,
  groupJobs,
  groupOffers,
  isCalmAddOn,
  stackStopsOf,
} from '@app/utilities/stack';
import { usePickupPoints } from '@app/hooks/usePickupPoints';
import { useNavigateTo } from '@app/hooks/useNavigateTo';
import { useLocationPermission } from '@app/hooks/useLocationPermission';
import { OfferAnswers } from '@app/components/OfferAnswers/OfferAnswers';
import { SosHoldButton } from '@app/components/SosHoldButton/SosHoldButton';
import { beginSos, useSosRecord } from '@app/hooks/useSos';
import { isSharing } from '@app/services/sosStore';
import { setOwnPosition, useOwnPosition } from '@app/services/ownPosition';
import {
  getRestaurantLayerChoice,
  setRestaurantLayerChoice,
} from '@app/services/mapPreferences';
import {
  LegFigures,
  isBeforePickup,
  isRiderLeg,
  legLines,
  restaurantLayerOn,
  visibleLegs,
} from '@app/utilities/routeLegs';
import { kmNumber } from '@app/utilities/locale';
import { RouteLeg, RouteStop } from '@app/types/route';
import { useChatUnseen } from '@app/hooks/useChat';
import { useReportReady } from '@app/hooks/useReportReady';

type Props = TabScreenProp<TabScreens.Home>;

// `partner` (spec 0048): the other order of a stack shown on the same card.
// For a stacked job, `order` is the one whose stop comes next.
type CardItem = { kind: 'offer' | 'job'; order: Order; partner?: Order };

// One empty list each, so "no route" is the same value on every draw and nothing below is worked out again.
const NO_LEGS: RouteLeg[] = [];
const NO_STOPS: RouteStop[] = [];

// Spec 0048: the whole ride through a stack's stops, from all its legs.
const rideOf = (legs: RouteLeg[]): LegFigures | undefined => {
  if (legs.length === 0) {
    return undefined;
  }
  const metres = legs.reduce((sum, leg) => sum + leg.distanceMetres, 0);
  const seconds = legs.reduce((sum, leg) => sum + leg.durationSeconds, 0);
  return {
    km: kmNumber(metres / 1000),
    minutes: Math.max(1, Math.round(seconds / 60)),
  };
};

// An offer's route is asked for at the server's offer status. A string, because
// the app's OrderStatus has no member for it: offers never carry their status.
const OFFER_STATUS = 'ASSIGNING_COURIER';

const pointOf = (location?: {
  latitude: number;
  longitude: number;
}): RoutePoint | undefined =>
  location
    ? { latitude: location.latitude, longitude: location.longitude }
    : undefined;

// Spec 0018: home is a full screen map with one card at the bottom holding
// what the rider deals with now, and the bar with its notices on top.
// Whether a failed answer is about this card (spec 0085, AC-9).
const isAbout = (problem: AnswerProblem | null, item: CardItem): boolean =>
  item.kind === 'offer' &&
  !!problem?.offerKeys.includes(
    offerKeyOf(item.order.id, item.order.offeredAt),
  );

// Which card this is, whatever its place in the list. A new offer of the same order is another card.
const cardKeyOf = (item: CardItem): string =>
  `${item.kind}:${item.order.id}:${item.order.offeredAt ?? ''}`;

// The same card also when a stack's other order arrived a moment later and now comes first on it.
const isCard = (item: CardItem, key: string | null): boolean =>
  cardKeyOf(item) === key ||
  (item.partner !== undefined &&
    cardKeyOf({ kind: item.kind, order: item.partner }) === key);

export const HomeScreen = ({ navigation }: Props) => {
  const { t } = useTranslation();
  useReportReady();
  const { user, isLoading, updateStatus } = useUser();
  const { movePin, movingId } = useMoveDropoffPin();
  // Spec 0020 (AC-9): the free hand back in the first minute after accepting.
  const { handBack, handingBackId } = useHandBack(user?.id);
  const { leaveWait, leavingId } = useLeaveWait(user?.id);
  // Spec 0035: takes back an open removal request (asks first).
  const withdrawRemoval = useWithdrawRemoval();
  const navigateTo = useNavigateTo();
  const { locationPermission, requestLocationPermission } =
    useLocationPermission();
  const isFocused = useIsFocused();
  // Row 237: while dispatch is stopped, "Waiting for offers" is not true; the card leaves it out.
  const dispatchStopped = useIsDispatchStopped();
  // Spec 0070 (AC-8): whether the cancelled job card covers the screen; the taken away card waits until it does not.
  // null: not known yet (the cancelled card has not read the phone), treated as covering.
  const [cancelledShowing, setCancelledShowing] = useState<boolean | null>(
    null,
  );
  // Spec 0070 (AC-3): the rider's chat with dispatch, not tagged with an order (the job is no longer theirs).
  const openDispatchChat = useCallback(
    () => navigation.navigate(MainScreens.Chat),
    [navigation],
  );
  const { data: jobContact } = useJobContact(isFocused);
  const dispatchPhoneNumber = jobContact?.dispatchPhoneNumber;
  // Spec 0047: leaving an order dispatch did not split in time.
  const leaveSplit = useLeaveSplit(jobContact?.waitPayOn);
  const userStatus = user?.status ?? UserStatus.Offline;
  // `?.` because Home can render for a moment with no user (logging out).
  const autoAcceptOrders = user?.deliverySetting === OrderSetting.auto_accept;

  const {
    dataSourceNew,
    dataSourceInProgress,
    handAnswerIds,
    serverInProgress,
    timeLeftForOffer,
    totalTimeForOffer,
    waitedTimeForOffer,
    refetchInProgress,
    declineOrderFn,
    acceptOrderFn,
  } = useHomeOrders();

  // Spec 0022 (AC-1): the SOS button shows while the rider is Online, on Last
  // call, or holds a job, never Offline with no job. While their SOS is
  // active it gives way to the SOS notice.
  const sosRecord = useSosRecord(user?.id);
  const sosActive = isSharing(sosRecord);
  const holdsJob = dataSourceInProgress.length > 0;
  const showSosPill =
    !!user && !sosActive && (userStatus !== UserStatus.Offline || holdsJob);
  const onSosHeld = () => {
    if (!user) {
      return;
    }
    // The job held now, if any: the first of the in progress list.
    beginSos(user.id, dataSourceInProgress[0]?.id).catch(error =>
      console.log('Could not start the SOS', error),
    );
  };

  useFocusEffect(
    useCallback(() => {
      refetchInProgress();
    }, [refetchInProgress]),
  );

  // While home is in front, an offer it shows needs no system alert as well
  // (spec 0003, AC-12).
  useEffect(() => {
    if (!isFocused) {
      return;
    }
    const quietShownOffers = async () => {
      if (await isHomeInFront()) {
        dataSourceNew.forEach(order => cancelOfferAlert(order.id));
      }
    };
    quietShownOffers();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        quietShownOffers();
      }
    });
    return () => subscription.remove();
  }, [isFocused, dataSourceNew]);

  // AC-5: one read of the phone's own position when home comes into view, so
  // the map starts where the rider is even while Offline (no watch runs then).
  // It stays on the phone.
  useFocusEffect(
    useCallback(() => {
      // While Online, on Last call or holding a job, the tracking watch already
      // feeds the position; one more reader would only spend battery.
      const tracking =
        userStatus !== UserStatus.Offline || dataSourceInProgress.length > 0;
      if (!locationPermission || tracking) {
        return;
      }
      Geolocation.getCurrentPosition(
        position =>
          setOwnPosition({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          }),
        () => undefined,
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
      );
    }, [locationPermission, userStatus, dataSourceInProgress.length]),
  );
  const storedOwnPosition = useOwnPosition(isFocused);
  // Without the permission the phone has no position of its own to show.
  const ownPosition = locationPermission ? storedOwnPosition : null;

  // AC-8: offers first, then jobs. Riders on auto accept never see an offer
  // card: their offers are claimed on arrival and come back as jobs, a stack's
  // two orders included (decision 128.0). An add on is the exception (row 81,
  // spec 0048 AC-8): the phone never takes it by itself, so it shows to every
  // rider; its card holds the job too (attachAddOnJobs), for the stops and
  // both orders' pay. A stack's two orders share one card. An order or a pair
  // the phone could not take by itself shows too (handAnswerIds, decision
  // 128.6 and row 130): it tries once only, so the rider answers it by hand.
  const items = useMemo<CardItem[]>(
    () => [
      ...attachAddOnJobs(
        groupOffers(
          autoAcceptOrders
            ? dataSourceNew.filter(
                order => order.addOn || handAnswerIds.includes(order.id),
              )
            : dataSourceNew,
        ),
        dataSourceInProgress,
      ).map(card => ({ kind: 'offer' as const, ...card })),
      ...groupJobs(dataSourceInProgress).map(card => ({
        kind: 'job' as const,
        ...card,
      })),
    ],
    [autoAcceptOrders, dataSourceNew, dataSourceInProgress, handAnswerIds],
  );
  const keys = items.map(cardKeyOf);
  const listKey = items
    .map(item => `${cardKeyOf(item)}:${item.partner?.id ?? ''}`)
    .join('|');
  // Row 372: the card in front is kept by its key, not its place. Null: the first one.
  const [frontKey, setFrontKey] = useState<string | null>(null);
  // -1 when that card is gone (an offer ended, a 409 on accept, a job finished): back to the first.
  const index = Math.max(
    items.findIndex(item => isCard(item, frontKey)),
    0,
  );
  const frontOffer =
    items[index]?.kind === 'offer' ? keys[index] ?? null : null;
  // When the list changes, an offer in front stays in front, so its pay and map never change under the rider's thumb. A
  // job gives way to a new offer as before.
  useEffect(() => {
    setFrontKey(frontOffer ?? keys[0] ?? null);
    // Only a change of the list may move the card: turning to a job with the arrows must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);
  // Spec 0085 (AC-9): a failed answer puts its offer back in the list, which has just sent the pager to the
  // first card. Go to the offer the rider answered, so they see why. It must stay after the effect above.
  // Once for each problem: a later change of the list must not take the rider back to it (row 372).
  const problem = useAnswerProblem();
  const problemGoneTo = useRef<AnswerProblem | null>(null);
  useEffect(() => {
    const answered = items.findIndex(item => isAbout(problem, item));
    if (answered >= 0 && problemGoneTo.current !== problem) {
      problemGoneTo.current = problem;
      setFrontKey(cardKeyOf(items[answered]));
    }
    // `listKey` stands for `items`, a new array on many draws.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem, listKey]);
  const shown: CardItem | undefined = items[index];
  // Spec 0088 (AC-2): no tabs under an offer, so its answers have the bottom edge to themselves. A layout
  // effect runs before the screen is drawn, so the two are never seen together.
  const offerShown = shown?.kind === 'offer';
  useLayoutEffect(() => {
    navigation.setOptions({
      tabBarStyle: offerShown ? { display: 'none' } : undefined,
    });
  }, [navigation, offerShown]);
  // Spec 0035: true while a removal request for the shown job is on its way,
  // even if the rider left the Request removal screen meanwhile.
  const removalBusy = useRemovalBusy(
    shown?.kind === 'job' ? shown.order.id : undefined,
  );
  // Spec 0047: the same for a split request or leaving one.
  const splitBusy = useSplitBusy(
    shown?.kind === 'job' ? shown.order.id : undefined,
  );

  // AC-6: the route, asked for the server's status of the shown delivery.
  const serverJob =
    shown?.kind === 'job'
      ? serverInProgress.find(order => order.id === shown.order.id)
      : undefined;
  const serverStatus =
    shown?.kind === 'offer' ? OFFER_STATUS : serverJob?.status;
  // Spec 0048 (AC-10): a stack's card draws the route through all its stops,
  // asked with either order, for both orders' server statuses.
  const shownStack = shown?.partner !== undefined;
  const stackStops = shown?.partner
    ? stackStopsOf(shown.order, shown.partner)
    : null;
  const serverPartner =
    shown?.kind === 'job' && shown.partner
      ? serverInProgress.find(order => order.id === shown.partner?.id)
      : undefined;
  // Row 81 (agy review): an add on offer's route runs through the rider's own
  // job, which can move on while the offer is open (the rider picks it up).
  // Its server status joins the key, so the route is asked again and the
  // restaurant behind the rider drops off the map. A stack offer's two orders
  // both wait, so their key stays OFFER_STATUS.
  const serverHeldJob =
    shown?.kind === 'offer' && shown.order.addOn && shown.partner
      ? serverInProgress.find(order => order.id === shown.partner?.id)
      : undefined;
  const stackServerStatuses =
    shown?.kind === 'offer'
      ? serverHeldJob
        ? `${OFFER_STATUS}+${serverHeldJob.status}`
        : OFFER_STATUS
      : serverJob && serverPartner
      ? `${serverJob.status}+${serverPartner.status}`
      : undefined;
  const route = useDeliveryRoute({
    deliveryId: shownStack ? undefined : shown?.order.id,
    serverStatus,
    isJob: shown?.kind === 'job',
    waitingToSend: !!shown?.order.waitingToSend,
    inFront: isFocused,
    ownPosition,
  });
  const stackRoute = useStackRoute({
    deliveryId: shownStack ? shown?.order.id : undefined,
    serverStatuses: stackServerStatuses,
    isJob: shown?.kind === 'job',
    waitingToSend:
      !!shown?.order.waitingToSend || !!shown?.partner?.waitingToSend,
    inFront: isFocused,
    ownPosition,
  });
  const shownRoute = shownStack ? stackRoute : route;
  const allLegs = (shownStack ? stackRoute.data?.legs : route.data) ?? NO_LEGS;
  const legs = useMemo(
    () => visibleLegs(allLegs, ownPosition),
    [allLegs, ownPosition],
  );
  // For two orders together only the ride to the next stop belongs to the panel (spec 0086).
  const lines = legLines(shownStack ? legs.filter(isRiderLeg) : legs);
  // The route could not be had (OSRM down, no signal). Still loading says nothing (spec 0084, AC-19).
  const routeMissing = shownRoute.isError && shownRoute.data === undefined;
  const mapStops = shownStack ? stackRoute.data?.stops ?? NO_STOPS : NO_STOPS;

  // AC-11: the restaurant layer.
  const [layerChoice, setLayerChoice] = useState<'on' | 'off' | null>(null);
  useEffect(() => {
    getRestaurantLayerChoice().then(setLayerChoice);
  }, []);
  const layerOn = restaurantLayerOn(layerChoice, user?.createdAt);
  const pickupPoints = usePickupPoints(true).data ?? [];
  const toggleLayer = () => {
    const next = !layerOn;
    setLayerChoice(next ? 'on' : 'off');
    setRestaurantLayerChoice(next).catch(() => undefined);
  };

  const [cardHeight, setCardHeight] = useState(0);
  // Spec 0088 (AC-14): the height above the tabs, the window's until it is measured.
  const { height: windowHeight } = useWindowDimensions();
  const [barBottom, setBarBottom] = useState(0);
  const [measuredRoom, setMeasuredRoom] = useState(0);
  const roomHeight = measuredRoom || windowHeight;
  // The top slot's height (the bar and its notices), so the map's fit keeps
  // pins out from under it, as the card's height does at the bottom.
  const [topSlotHeight, setTopSlotHeight] = useState(0);

  // Spec 0084: everything Home has to say, the most urgent first.
  const notices = useHomeNotices({
    userStatus,
    courierId: user?.id,
    inFront: isFocused,
    sosActive,
    holdsJob,
    routeMissingFor: routeMissing && shown ? shown.kind : null,
    orderKeys: [
      ...dataSourceNew.map(order => offerKeyOf(order.id, order.offeredAt)),
      ...dataSourceInProgress.map(order => order.id),
    ],
  });
  const [noticesOpen, setNoticesOpen] = useState(false);
  // The bar and its notices as drawn now. Only the closed list counts for the map's fit (AC-13); the
  // effect also runs when the list closes, so a height that came just before is not lost.
  const [barHeight, setBarHeight] = useState(0);
  useEffect(() => {
    if (!noticesOpen) {
      setTopSlotHeight(barHeight);
    }
  }, [barHeight, noticesOpen]);

  // Spec 0053: the riders' notes on a held job's stop. Adding and editing open the note screen,
  // deleting asks first; upvote and flag go straight to the server.
  const { toggleUpvote, flagNote, deleteNote, isBusy } = useAddressNotes();
  const addressNotesFor = (job: Order, stop: NoteStop): AddressNoteActions => {
    const place =
      stop === 'PICKUP'
        ? job.pickupBusinessName
        : streetLineOf(job.dropoffLocation);
    return {
      onAdd: () =>
        navigation.navigate(RootScreen.AddNoteModal, {
          deliveryId: job.id,
          stop,
          place,
        }),
      onEdit: note =>
        navigation.navigate(RootScreen.AddNoteModal, {
          noteToEdit: note,
          place,
        }),
      onDelete: note =>
        showDialog({
          title: t('translations:address_note_delete_title'),
          body: t('translations:address_note_delete_body'),
          buttons: [
            {
              text: t('translations:delete'),
              tone: 'destructive',
              onPress: () => deleteNote(note.id),
            },
            { text: t('translations:cancel'), tone: 'cancel' },
          ],
        }),
      onUpvote: note => toggleUpvote(note.id),
      onFlag: note => flagNote({ id: note.id }),
      isBusy: note => isBusy(note.id),
      retentionDays: jobContact?.addressNoteRetentionDays,
    };
  };

  const changeStatus = useChangeStatus();

  // Changes after a refused swipe, so the Go Online knob springs back (a
  // ButtonSwipe only resets when its key changes).
  const [goOnlineAttempt, setGoOnlineAttempt] = useState(0);

  // False once Home is gone. `useRef` keeps it across redraws, for code that waited.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  // A screen reader's second double tap must not start the questions again.
  const goingOnline = useRef(false);
  const onGoOnline = async (didSwipe: boolean) => {
    if (!didSwipe || goingOnline.current) {
      return;
    }
    goingOnline.current = true;
    try {
      await askThenGoOnline();
    } finally {
      goingOnline.current = false;
    }
  };

  const askThenGoOnline = async () => {
    // Location first: without it dispatch cannot offer this rider a job, so
    // they stay Offline and are told why (row 17, spec 0039, AC-16).
    if (!(await confirmLocationForOnline(() => requestLocationPermission()))) {
      setGoOnlineAttempt(attempt => attempt + 1);
      return;
    }
    // The first time, ask for the alert permissions; every time, warn if the
    // phone is on silent (spec 0003, AC-8, AC-9). Either answer goes Online.
    await prepareToGoOnline();
    // The rider can log out while a question is open; Home is then gone (spec 0086, AC-19).
    if (!onScreen.current) {
      return;
    }
    updateStatus(UserStatus.Online);
  };

  // Row 72: calls and texts open the phone's own apps; nothing is recorded.
  const openContactUrl = (url: string) => {
    Linking.openURL(url).catch(error =>
      console.log('Could not open the phone or messages app', error),
    );
  };

  // AC-12: Navigate goes to the restaurant before pickup, to the customer after.
  const onNavigate = (order: Order) => {
    const point = isBeforePickup(order.status)
      ? order.pickupLocation
      : order.dropoffLocation;
    if (point) {
      navigateTo(pointOf(point)!);
    }
  };
  const renderShown = () => {
    if (!shown) {
      return null;
    }
    const order = shown.order;
    // Spec 0048 (row 81, AC-10): one more order on the way, with the job it
    // would ride with. Accept and Decline answer the added order only. Review
    // fix: drawn as an add on even before the job list has the job (then
    // without the stops), so the rider never accepts it as a plain offer.
    if (shown.kind === 'offer' && order.addOn) {
      return (
        <AddOnOfferCell
          key={`${order.id}-${order.offeredAt ?? ''}`}
          order={order}
          job={shown.partner}
          stops={stackStops ?? []}
          calm={isCalmAddOn(order, dataSourceInProgress)}
        />
      );
    }
    // Spec 0048 (AC-10): one card for two orders offered together.
    if (shown.kind === 'offer' && shown.partner) {
      return (
        <StackOfferCell
          key={`${order.id}-${order.offeredAt ?? ''}`}
          order={order}
          partner={shown.partner}
          stops={stackStops ?? []}
          ride={rideOf(allLegs)}
        />
      );
    }
    if (shown.kind === 'offer') {
      return (
        <NewOrderCell
          key={`${order.id}-${order.offeredAt ?? ''}`}
          order={order}
        />
      );
    }
    const jobCard = (
      <InProgressCell
        key={order.id}
        order={order}
        jobActions={jobActionProps(order)}
        onCallCustomer={job =>
          openContactUrl(telUrl(job.dropoffPhoneNumber ?? ''))
        }
        onTextCustomer={(job, body) =>
          openContactUrl(smsUrl(job.dropoffPhoneNumber ?? '', body))
        }
        addressNotesFor={addressNotesFor}
        toRestaurant={lines.toRestaurant}
        toCustomer={lines.toCustomer}
        // Only when the stop list below really shows the address; without the
        // list, the card must say it (spec 0083, AC-8).
        isOneOfTwo={stackStops !== null}
      />
    );
    // Spec 0086 (AC-11): two orders carried together show the panel of the stop that comes next, then
    // all their stops in order.
    if (shown.partner && stackStops) {
      return (
        <View style={styles.stackJob} testID="stack-job">
          {jobCard}
          <StackStopList
            stops={stackStops}
            orders={[order, shown.partner]}
            isOffer={false}
          />
        </View>
      );
    }
    return jobCard;
  };

  // Spec 0034 (AC-12): the chat's unread dot, worked out on the phone.
  const chatUnseen = useChatUnseen();

  // What the job's panel, its ⋯ button and its footer need: each handler, and what is on its way.
  const jobActionProps = (order: Order): JobActionProps => ({
    order,
    onNavigate,
    onCallRestaurant: job => openContactUrl(telUrl(job.pickupPhoneNumber)),
    onMovePin: movePin,
    movingPin: movingId === order.id,
    onReportIssue: job =>
      navigation.navigate(MainScreens.ReportIssue, { order: job }),
    onReportProduct: job =>
      navigation.navigate(MainScreens.ReportProduct, { order: job }),
    onCallDispatch: dispatchPhoneNumber
      ? () => openContactUrl(telUrl(dispatchPhoneNumber))
      : undefined,
    onHandBack: handBack,
    handingBack: handingBackId === order.id,
    onLeaveWait: leaveWait,
    leavingWait: leavingId === order.id,
    onRequestRemoval: job =>
      navigation.navigate(MainScreens.RequestRemoval, { order: job }),
    onWithdrawRemoval: withdrawRemoval,
    removalBusy: removalBusy,
    onRequestSplit: job =>
      navigation.navigate(MainScreens.RequestSplit, { order: job }),
    onLeaveSplit: leaveSplit,
    splitBusy: splitBusy,
    onOpenChat: job =>
      navigation.navigate(MainScreens.Chat, {
        deliveryId: job.id,
        orderReference: job.orderReference ?? null,
      }),
    chatUnseen: chatUnseen,
  });

  // Spec 0021 (AC-9): the job's swipe, pinned below the panel.
  const renderFooter = () => {
    // An offer's Accept and Decline, pinned below the card's scrolling part so
    // both are on screen without scrolling (operator, 23 Nov). The words follow
    // the card above: an add on, a pair, or a single order.
    if (shown?.kind === 'offer') {
      const offer = shown.order;
      const [label, hint] = offer.addOn
        ? ['add_on_offer_accept', 'add_on_offer_hold_hint']
        : shown.partner
        ? ['stack_offer_accept', 'stack_offer_hold_hint']
        : ['accept', 'accept_hold_hint'];
      return (
        <OfferAnswers
          // A new key makes them afresh, so their dead half second starts again when the rider comes back to
          // the map and they take the tabs' place (spec 0088, AC-2).
          key={`${offer.id}-${offer.offeredAt ?? ''}-${isFocused}`}
          order={offer}
          acceptLabel={t(`translations:${label}`)}
          acceptHint={t(`translations:${hint}`)}
          onAccept={answered => acceptOrderFn(answered.id)}
          onDecline={answered => declineOrderFn(answered.id)}
        />
      );
    }
    if (shown?.kind !== 'job') {
      return null;
    }
    const order = shown.order;
    return (
      <JobFooter
        key={order.id}
        {...jobActionProps(order)}
        partner={shown.partner}
        partnerHandingBack={
          !!shown.partner && handingBackId === shown.partner.id
        }
      />
    );
  };

  // Spec 0085 (AC-1): an offer's time and pay, fixed above its details. An auto accept rider sees a card
  // only when the phone could not take the offer, so it always counts down (decision 130.3).
  const renderHeader = () => {
    if (shown?.kind !== 'offer') {
      return null;
    }
    const offer = shown.order;
    return (
      <React.Fragment key={`${offer.id}-${offer.offeredAt ?? ''}`}>
        <OfferTimer
          millisRemaining={timeLeftForOffer(offer.id)}
          totalMillis={totalTimeForOffer(offer.id)}
          millisWaited={waitedTimeForOffer(offer.id)}
        />
        <OfferPay {...offerPayOf(offer, shown.partner, stackStops ?? [], t)} />
      </React.Fragment>
    );
  };
  // Spec 0085 (AC-9): only on the offer the rider answered, never on another card of the pager.
  const shownProblem = shown && isAbout(problem, shown) ? problem : null;

  const cardMode = (): HomeCardMode => {
    if (shown?.kind === 'offer') {
      return HomeCardMode.Offer;
    }
    if (shown?.kind === 'job') {
      return HomeCardMode.Job;
    }
    switch (userStatus) {
      case UserStatus.Online:
        return HomeCardMode.Online;
      case UserStatus.LastCall:
        return HomeCardMode.LastCall;
      default:
        return HomeCardMode.Offline;
    }
  };

  const shownPickup =
    shown?.order.status === OrderStatus.dropped_off
      ? undefined
      : pointOf(shown?.order.pickupLocation);
  const shownDropoff =
    shown?.order.status === OrderStatus.dropped_off
      ? undefined
      : pointOf(shown?.order.dropoffLocation);

  return (
    <View
      style={styles.container}
      testID="home-screen"
      onLayout={event => setMeasuredRoom(event.nativeEvent.layout.height)}>
      <RouteMap
        legs={legs}
        pickup={shownPickup}
        dropoff={shownDropoff}
        // Spec 0083 (AC-6, AC-7): the street under the pin for one order only.
        // Two orders never show one, even while the map falls back to plain
        // pins because their route is loading or failed.
        dropoffLabel={
          shownStack ? '' : streetLineOf(shown?.order.dropoffLocation)
        }
        stops={mapStops}
        ownPosition={ownPosition}
        restaurantLayerOn={layerOn}
        pickupPoints={pickupPoints}
        onToggleRestaurantLayer={toggleLayer}
        fitKey={`${shown?.order.id ?? 'none'}-${shown?.partner?.id ?? ''}-${
          (shownStack ? stackServerStatuses : serverStatus) ?? ''
        }`}
        inFront={isFocused}
        mapHeight={roomHeight}
        bottomInset={cardHeight}
        topInset={topSlotHeight}
        buttonsHidden={noticesOpen}
      />
      <HomeBar
        userStatus={userStatus}
        onStatus={() => navigation.navigate(RootScreen.StatusSheet)}
        inFront={isFocused}
        onHeight={setBarHeight}
        onBarBottom={setBarBottom}
        sosAction={
          showSosPill ? <SosHoldButton onHeld={onSosHeld} /> : undefined
        }>
        <MapNotices
          notices={notices}
          offerId={shown?.kind === 'offer' ? shown.order.id : null}
          inFront={isFocused}
          roomHeight={roomHeight}
          panelHeight={cardHeight}
          barBottom={barBottom}
          open={noticesOpen}
          onOpenChange={setNoticesOpen}
        />
      </HomeBar>
      {/* Spec 0015: a job this rider held was cancelled. */}
      <CancelledJobCard
        inFront={isFocused}
        onShowingChange={setCancelledShowing}
      />
      {/* Spec 0070: a job this rider held was taken away. One full screen card at a time: a cancelled one first. */}
      <TakenAwayJobCard
        inFront={isFocused}
        onOpenChat={openDispatchChat}
        covered={cancelledShowing !== false}
      />
      <HomeCard
        mode={cardMode()}
        pager={{
          index,
          count: items.length,
          onPrevious: () =>
            setFrontKey(keys[(index - 1 + keys.length) % keys.length] ?? null),
          onNext: () => setFrontKey(keys[(index + 1) % keys.length] ?? null),
        }}
        isLoading={isLoading ?? false}
        onGoOnline={onGoOnline}
        goOnlineAttempt={goOnlineAttempt}
        onLastCall={() => changeStatus(UserStatus.LastCall)}
        onStayOnline={() => updateStatus(UserStatus.Online)}
        onGoOffline={() => changeStatus(UserStatus.Offline)}
        roomHeight={roomHeight}
        barBottom={barBottom}
        tabsShown={!offerShown}
        onHeight={setCardHeight}
        dispatchStopped={dispatchStopped}
        header={renderHeader()}
        scrollToTopKey={shownProblem}
        footer={renderFooter()}>
        {shownProblem ? <OfferAnswerError problem={shownProblem} /> : null}
        {renderShown()}
      </HomeCard>
    </View>
  );
};
