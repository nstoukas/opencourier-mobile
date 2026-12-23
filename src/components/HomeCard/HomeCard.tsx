import React, { ReactNode, useEffect, useRef } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// Gesture handler's own ScrollView, so the swipes inside the card (also gesture
// handler) and the card's scrolling agree on who takes a drag (Fable's review).
import { ScrollView } from 'react-native-gesture-handler';
import ButtonSwipe from '@app/components/ButtonSwipe/ButtonSwipe';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import { CaretLeftIcon } from 'phosphor-react-native/src/icons/CaretLeft';
import { FlagCheckeredIcon } from 'phosphor-react-native/src/icons/FlagCheckered';
import { MopedIcon } from 'phosphor-react-native/src/icons/Moped';
import { PowerIcon } from 'phosphor-react-native/src/icons/Power';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import {
  color,
  control,
  radius,
  shadow,
  space,
  typeScale,
} from '@app/styles/theme';

// What the card is showing (spec 0018, AC-8). Exactly one at a time.
export enum HomeCardMode {
  Offline = 'offline',
  Online = 'online',
  LastCall = 'last_call',
  Offer = 'offer',
  Job = 'job',
}

// The most of the screen an offer's or a job's panel takes (specs 0085 and 0086, AC-1).
const PANEL_MAX_SHARE = 0.78;

type Pager = {
  index: number;
  count: number;
  onPrevious: () => void;
  onNext: () => void;
};

type Props = {
  mode: HomeCardMode;
  // The offer or job cell, for those two modes.
  children?: ReactNode;
  // Spec 0085 (AC-1): drawn above the part that scrolls: an offer's time and pay.
  header?: ReactNode;
  // Changes when something new stands at the top of the scrolling part, which then goes back there.
  scrollToTopKey?: unknown;
  // Spec 0021 (AC-9): drawn below the part that scrolls, so a job's swipe is
  // always in the same place and never scrolls away.
  footer?: ReactNode;
  // "1 of N" when there is more than one offer or job.
  pager?: Pager;
  isLoading: boolean;
  onGoOnline: (didSwipe: boolean) => void;
  // Bumped by Home when going Online was refused, so the knob springs back.
  goOnlineAttempt?: number;
  onLastCall: () => void;
  onStayOnline: () => void;
  onGoOffline: () => void;
  // The height Home has above the tabs; the card's limit is a share of it (spec 0088, AC-14).
  roomHeight: number;
  // Where the bar at the top ends; the card stays under it at every letter size.
  barBottom?: number;
  // The tabs are under the card, and keep clear of the phone's own strip themselves.
  tabsShown: boolean;
  // Reported so the map keeps the route above the card.
  onHeight?: (height: number) => void;
  // Row 237: a dispatch stop is on, so no offers come; "Waiting for offers" is left out under its banner.
  dispatchStopped?: boolean;
};

// Spec 0018 (AC-8): the fixed card at the bottom of home. It never moves
// under a gloved thumb (no dragging); a tall order scrolls inside it.
export const HomeCard = ({
  mode,
  children,
  header,
  scrollToTopKey,
  footer,
  pager,
  isLoading,
  onGoOnline,
  goOnlineAttempt = 0,
  onLastCall,
  onStayOnline,
  onGoOffline,
  roomHeight,
  barBottom = 0,
  tabsShown,
  onHeight,
  dispatchStopped = false,
}: Props) => {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  // `useRef` holds the scrolling part itself, so the code can move it.
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    if (scrollToTopKey) {
      scrollRef.current?.scrollTo({ y: 0 });
    }
  }, [scrollToTopKey]);
  const holdsOrder = mode === HomeCardMode.Offer || mode === HomeCardMode.Job;
  const { width, fontScale } = useWindowDimensions();

  // Side by side, or one above the other when large letters or a narrow phone need the width (AC-7).
  // Under 400 for normal letters the Greek "Μετάβαση εκτός σύνδεσης" needs a third row, which is cut.
  const stacked = fontScale > 1.3 || width / fontScale < 400;
  const twoButtons = [styles.two, stacked && styles.stacked];
  const buttonStyle = stacked ? undefined : styles.half;

  const goOffline = (style?: StyleProp<ViewStyle>) => (
    <Button
      style={style}
      type={ButtonType.white}
      icon={PowerIcon}
      title={t('translations:go_offline')}
      onPress={onGoOffline}
    />
  );

  // The words of each idle state: a title, and a line when there is more to say.
  const idleWords = (): { title: string; line?: string } | null => {
    switch (mode) {
      case HomeCardMode.Offline:
        return {
          title: t('translations:offline_panel_title'),
          line: t('translations:offline_no_new_offers'),
        };
      case HomeCardMode.Online:
        return dispatchStopped
          ? null
          : { title: t('translations:waiting_for_offers') };
      case HomeCardMode.LastCall:
        return {
          title: t('translations:last_call'),
          line: t('translations:ending_soon'),
        };
      default:
        return null;
    }
  };

  const idleActions = () => {
    switch (mode) {
      case HomeCardMode.Offline:
        return (
          <ButtonSwipe
            key={`go-online-${goOnlineAttempt}`}
            isSwiped={false}
            onSwiped={onGoOnline}
            enabled={true}
            icon={MopedIcon}
            title={t('translations:slide_to_online')}
            isLoading={isLoading}
          />
        );
      case HomeCardMode.Online:
        return (
          <View style={twoButtons}>
            <Button
              style={buttonStyle}
              type={ButtonType.yellow}
              icon={FlagCheckeredIcon}
              title={t('translations:last_call_button')}
              onPress={onLastCall}
            />
            {goOffline(buttonStyle)}
          </View>
        );
      case HomeCardMode.LastCall:
        return (
          <>
            <Button
              type={ButtonType.black}
              title={t('translations:stay_online')}
              onPress={onStayOnline}
            />
            {goOffline()}
          </>
        );
      default:
        return null;
    }
  };

  const words = idleWords();

  return (
    <View
      style={[
        styles.card,
        { paddingBottom: (tabsShown ? 0 : bottom) + space['3'] },
        holdsOrder && {
          maxHeight: Math.min(
            roomHeight * PANEL_MAX_SHARE,
            roomHeight - barBottom - space['2'],
          ),
        },
      ]}
      testID={`home-card-${mode}`}
      onLayout={event => onHeight?.(event.nativeEvent.layout.height)}>
      {pager && pager.count > 1 && (
        <View style={styles.pager}>
          <TouchableOpacity
            testID="home-card-previous"
            accessibilityRole="button"
            accessibilityLabel={t('translations:previous')}
            style={styles.pagerButton}
            onPress={pager.onPrevious}>
            <Icon icon={CaretLeftIcon} />
          </TouchableOpacity>
          <Text style={styles.pagerText} testID="home-card-pager">
            {t('translations:card_position', {
              position: pager.index + 1,
              count: pager.count,
            })}
          </Text>
          <TouchableOpacity
            testID="home-card-next"
            accessibilityRole="button"
            accessibilityLabel={t('translations:next')}
            style={styles.pagerButton}
            onPress={pager.onNext}>
            <Icon icon={CaretRightIcon} />
          </TouchableOpacity>
        </View>
      )}
      {holdsOrder ? (
        <>
          {header ? <View style={styles.header}>{header}</View> : null}
          {/* What the fixed parts leave of the panel's limit; the content scrolls inside. */}
          <ScrollView
            ref={scrollRef}
            testID="home-card-scroll"
            style={styles.orderScroll}
            nestedScrollEnabled>
            {children}
          </ScrollView>
          {footer}
        </>
      ) : (
        <View style={styles.idle}>
          {/* The words scroll at the largest letters; the buttons stay (AC-10). */}
          {words && (
            <ScrollView
              style={{ maxHeight: roomHeight / 3 }}
              testID="home-card-words">
              <Text style={styles.title} accessibilityRole="header">
                {words.title}
              </Text>
              {words.line ? (
                <Text style={styles.line}>{words.line}</Text>
              ) : null}
            </ScrollView>
          )}
          {idleActions()}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.popover,
    // Android draws no shadow upwards, so a hairline marks the edge there.
    borderTopWidth: 1,
    borderColor: color.border,
    borderTopLeftRadius: radius['2xl'],
    borderTopRightRadius: radius['2xl'],
    paddingTop: space['3'],
    ...shadow.up,
  },
  header: {
    paddingHorizontal: space['4'],
    paddingBottom: space['3'],
    gap: space['2'],
  },
  // `flexShrink` makes this the part that gives way when the panel is at its limit.
  orderScroll: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 48,
  },
  idle: {
    paddingTop: space['1'],
    paddingHorizontal: space['4'],
    gap: space['3'],
  },
  title: {
    ...typeScale.h2,
    color: color.foreground,
  },
  line: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
  two: {
    flexDirection: 'row',
    gap: space['2'],
  },
  stacked: {
    flexDirection: 'column',
  },
  half: {
    flex: 1,
  },
  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['3'],
  },
  pagerButton: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagerText: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
  },
});
