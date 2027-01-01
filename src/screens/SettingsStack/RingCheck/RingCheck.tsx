import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BellIcon } from 'phosphor-react-native/src/icons/Bell';
import { BellRingingIcon } from 'phosphor-react-native/src/icons/BellRinging';
import { FrameCornersIcon } from 'phosphor-react-native/src/icons/FrameCorners';
import { SpeakerHighIcon } from 'phosphor-react-native/src/icons/SpeakerHigh';
import { BatteryHighIcon } from 'phosphor-react-native/src/icons/BatteryHigh';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { InfoIcon } from 'phosphor-react-native/src/icons/Info';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { pageStyles } from '@app/styles/page';
import { color, control, space, typeScale } from '@app/styles/theme';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { useRingCheck } from '@app/hooks/useRingCheck';
import {
  hasRingProblem,
  openFixFor,
  RingCheckId,
  RingCheckItem,
} from '@app/services/ringCheck';
import { makerPages, openMakerPage } from '@app/services/makerSettings';
import { withRoomForAccent } from '@app/utilities/leadingAccent';

type Props = MainScreenProp<MainScreens.RingCheck>;

// One icon per check, so the rows are told apart at a glance.
// `Record<RingCheckId, ...>` makes TypeScript insist on an entry for every check.
const ICONS: Record<RingCheckId, React.ComponentProps<typeof Icon>['icon']> = {
  notifications: BellIcon,
  offer_alerts: BellRingingIcon,
  full_screen: FrameCornersIcon,
  sound: SpeakerHighIcon,
  battery: BatteryHighIcon,
};

// Row 84, the sixth setting: "Is my phone set up to ring?". One row per thing
// that decides whether an offer rings; a row with a problem says what is
// wrong and has a button that opens the phone's own setting for it. The
// answers are read again when the rider comes back from that setting.
export const RingCheck = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const { items, recheck } = useRingCheck();

  const bottom = usePageBottom();
  // Row 437: this maker adds limits the app can't read, so the rider looks for themselves.
  const asksMakerStep = makerPages() !== null;
  const answer = items === null ? null : answerOf(items, asksMakerStep);

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:ring_check_short')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
        <View style={pageStyles.content}>
          {answer === null ? (
            <Text style={pageStyles.note}>
              {withRoomForAccent(t('translations:ring_check_checking'))}
            </Text>
          ) : (
            <StatusBox
              tone={answer.tone}
              icon={answer.icon}
              title={t(answer.words)}
              announce
              testID="ring-check-answer"
            />
          )}
        </View>
        {items?.map(item => (
          <RingCheckLine key={item.id} item={item} />
        ))}
        {items !== null && asksMakerStep ? <MakerLine /> : null}
        {items !== null ? (
          <View style={pageStyles.content}>
            <Button
              type={ButtonType.white}
              title={t('translations:ring_check_again')}
              onPress={recheck}
            />
            <Text style={pageStyles.small}>
              {t('translations:ring_check_intro')}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </ScreenSafeArea>
  );
};

// The box at the top: what the checks found together.
const answerOf = (items: RingCheckItem[], asksMakerStep: boolean) => {
  // `as const` keeps 'yellow' as that one word, not any text, because the box takes only its own colours.
  if (hasRingProblem(items)) {
    return {
      tone: 'yellow',
      icon: WarningCircleIcon,
      words: 'translations:ring_check_needs_fixing',
    } as const;
  }
  if (asksMakerStep) {
    return {
      tone: 'blue',
      icon: InfoIcon,
      words: 'translations:ring_check_all_we_can',
    } as const;
  }
  return {
    tone: 'green',
    icon: CheckCircleIcon,
    words: 'translations:ring_check_all_good',
  } as const;
};

// Row 437: the maker's own limits. Neither "OK" nor a problem, because the app does not know.
const MakerLine = () => {
  const { t } = useTranslation();
  return (
    <View testID="ring-check-maker" style={styles.line}>
      <Icon icon={BatteryHighIcon} />
      <View style={styles.words}>
        <Text style={styles.name}>
          {withRoomForAccent(t('translations:ring_check_maker'))}
        </Text>
        <Text style={[pageStyles.small, styles.makerWords]}>
          {withRoomForAccent(t('translations:ring_check_maker_line'))}
        </Text>
        <Button
          type={ButtonType.white}
          title={t('translations:open_settings')}
          onPress={openMakerPage}
        />
      </View>
    </View>
  );
};

// One check: its name, then either "OK" or what is wrong and the button that opens the setting that fixes it.
const RingCheckLine = ({ item }: { item: RingCheckItem }) => {
  const { t } = useTranslation();
  const problem = item.problem;
  return (
    <View testID={`ring-check-${item.id}`} style={styles.line}>
      <Icon icon={ICONS[item.id]} />
      <View style={styles.words}>
        <Text style={styles.name}>
          {withRoomForAccent(t(`translations:ring_check_label_${item.id}`))}
        </Text>
        {problem === null ? (
          <Text style={pageStyles.small}>
            {withRoomForAccent(t('translations:ring_check_ok'))}
          </Text>
        ) : (
          <>
            <Text style={styles.problem}>
              {withRoomForAccent(t(`translations:ring_problem_${problem}`))}
            </Text>
            <Button
              title={t('translations:open_settings')}
              onPress={() => {
                openFixFor(problem);
              }}
            />
          </>
        )}
      </View>
      {problem === null ? (
        <Icon icon={CheckCircleIcon} weight="fill" tone="success" />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  line: {
    minHeight: control.bar,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  words: {
    flex: 1,
  },
  name: {
    ...typeScale.h4,
    color: color.foreground,
  },
  makerWords: {
    marginBottom: space['2'],
  },
  problem: {
    ...typeScale['body-sm'],
    color: color.destructive,
    marginBottom: space['2'],
  },
});
