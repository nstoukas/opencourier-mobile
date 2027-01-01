import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { BellRingingIcon } from 'phosphor-react-native/src/icons/BellRinging';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { FirstAidIcon } from 'phosphor-react-native/src/icons/FirstAid';
import { NavigationArrowIcon } from 'phosphor-react-native/src/icons/NavigationArrow';
import { SpeakerHighIcon } from 'phosphor-react-native/src/icons/SpeakerHigh';
import { TranslateIcon } from 'phosphor-react-native/src/icons/Translate';
import {
  ScreenSafeArea,
  TAB_EDGES,
} from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { SettingRow } from '@app/components/SettingRow/SettingRow';
import { useEmergencyContact } from '@app/hooks/useEmergencyContact';
import { pageStyles } from '@app/styles/page';
import { TabScreenProp, TabScreens } from '@app/navigation/tabs/types';
import { MainScreens } from '@app/navigation/main/types';
import { useTranslation } from 'react-i18next';
import { MapLinkingOptions, SettingsOptions } from '@app/types/types';
import { OrderSetting } from '@app/types/enums';
import { getNavigationApp } from '@app/services/mapPreferences';
import { toAppLanguage } from '@app/localization/appLanguage';
import useUser from '@app/hooks/useUser';
import { useRingCheck } from '@app/hooks/useRingCheck';
import { hasRingProblem } from '@app/services/ringCheck';
import { makerPages } from '@app/services/makerSettings';

type Props = TabScreenProp<TabScreens.Settings>;

// Row 84 (wishlist item 35): Settings holds exactly six things, in this order.
// Each saves somewhere real and is used by its feature:
// - Language: on the phone and on the server (spec 0054).
// - Navigation app: on the phone, used by Navigate (spec 0018).
// - Offer sound and volume: kept by Android, used by every offer alert (row 58).
// - Auto accept: on the server (`deliverySetting`), used by the offer loop (spec 0020).
// - Emergency contact: on the server, seen by the co-op on an SOS (spec 0051).
// - Is my phone set up to ring?: a check, it saves nothing (value 5).
// The account rows are on More's Account screen; the rest saved nothing and is gone.
export const SETTINGS_ROWS = [
  SettingsOptions.language,
  SettingsOptions.navigation,
  SettingsOptions.offerSound,
  SettingsOptions.autoAccept,
  SettingsOptions.emergencyContact,
  SettingsOptions.ringCheck,
] as const;

const ICONS: Record<(typeof SETTINGS_ROWS)[number], PhosphorIcon> = {
  [SettingsOptions.language]: TranslateIcon,
  [SettingsOptions.navigation]: NavigationArrowIcon,
  [SettingsOptions.offerSound]: SpeakerHighIcon,
  [SettingsOptions.autoAccept]: CheckCircleIcon,
  [SettingsOptions.emergencyContact]: FirstAidIcon,
  [SettingsOptions.ringCheck]: BellRingingIcon,
};

// The screen behind each row. Auto accept has none: it is a switch.
const SCREENS = {
  [SettingsOptions.language]: MainScreens.LanguageScreen,
  [SettingsOptions.navigation]: MainScreens.NavigationScreen,
  [SettingsOptions.offerSound]: MainScreens.OfferSound,
  [SettingsOptions.emergencyContact]: MainScreens.EmergencyContact,
  [SettingsOptions.ringCheck]: MainScreens.RingCheck,
} as const;

export const SettingsScreen = ({ navigation }: Props) => {
  const { t, i18n } = useTranslation();
  const { user, updateDeliverySettings, isSavingDeliverySetting } = useUser();
  const { items: ringCheck } = useRingCheck();

  // Auto accept shows the server's value. While a change is on its way, the
  // switch shows the rider's choice and takes no other tap, so two quick taps
  // can never race each other; once the save ends it shows the server's value
  // again, which is the old one if the save failed (useUser says why).
  const savedAutoAccept = user?.deliverySetting === OrderSetting.auto_accept;
  const [chosenAutoAccept, setChosenAutoAccept] = useState(false);
  const autoAcceptShown = isSavingDeliverySetting
    ? chosenAutoAccept
    : savedAutoAccept;

  const changeAutoAccept = (isOn: boolean) => {
    if (isSavingDeliverySetting) {
      return;
    }
    setChosenAutoAccept(isOn);
    updateDeliverySettings(
      isOn ? OrderSetting.auto_accept : OrderSetting.manual,
    );
  };

  // Spec 0018 (AC-12): the Navigation row shows the saved navigation app, read
  // again each time Settings comes into view (the rider may have just changed it).
  const [navigationApp, setNavigationAppShown] =
    useState<MapLinkingOptions | null>(null);
  useEffect(() => {
    const refresh = () => {
      getNavigationApp().then(setNavigationAppShown);
    };
    refresh();
    // `addListener` returns the function that removes the listener again.
    return navigation.addListener?.('focus', refresh);
  }, [navigation]);

  // Spec 0089 (AC-9): who the co-op would call, or that nobody is set. Read again each time Settings opens.
  const { data: contact, refetch: readContact } = useEmergencyContact();
  useEffect(
    () => navigation.addListener?.('focus', () => readContact()),
    [navigation, readContact],
  );

  // The line under a row's title.
  const lineOf = (setting: (typeof SETTINGS_ROWS)[number]) => {
    switch (setting) {
      case SettingsOptions.language:
        // The language on show, in its own name (spec 0054, AC-1).
        return t(`translations:language_name_${toAppLanguage(i18n.language)}`);
      case SettingsOptions.navigation:
        // The app's name is its own translation key ('google_maps', 'waze'...).
        return t(`translations:${navigationApp ?? 'navigation_app_ask'}`);
      case SettingsOptions.offerSound:
        // Android keeps the sound: the app does not know which one it is.
        return undefined;
      case SettingsOptions.autoAccept:
        return t('translations:auto_accept_more');
      case SettingsOptions.emergencyContact:
        if (!contact) {
          return t('translations:emergency_contact_more');
        }
        return (
          contact.name ||
          // Another person's number does not belong on a list.
          t(
            contact.phone
              ? 'translations:emergency_contact_set'
              : 'translations:emergency_contact_not_set',
          )
        );
      case SettingsOptions.ringCheck:
        if (ringCheck === null) {
          return t('translations:ring_check_checking');
        }
        if (hasRingProblem(ringCheck)) {
          return t('translations:ring_check_needs_fixing');
        }
        // Row 437: with a maker's own limits, which the app can't read, it must not promise that offers ring.
        return t(
          makerPages() !== null
            ? 'translations:ring_check_all_we_can'
            : 'translations:ring_check_all_good',
        );
    }
  };

  return (
    <ScreenSafeArea edges={TAB_EDGES} style={pageStyles.screen}>
      <ScreenHeader title={t('translations:settings')} />
      <ScrollView>
        {SETTINGS_ROWS.map(setting => {
          const isSwitch = setting === SettingsOptions.autoAccept;
          return (
            <SettingRow
              key={setting}
              icon={ICONS[setting]}
              title={t(`translations:${setting}`)}
              line={lineOf(setting)}
              switchedOn={isSwitch ? autoAcceptShown : undefined}
              // No user loaded yet (no signal at start): nothing to change. A save on its way: wait for it.
              disabled={isSwitch && (!user || isSavingDeliverySetting)}
              onPress={
                isSwitch
                  ? () => changeAutoAccept(!autoAcceptShown)
                  : () => navigation.navigate(SCREENS[setting])
              }
              testID={`setting-${setting}`}
            />
          );
        })}
      </ScrollView>
    </ScreenSafeArea>
  );
};
