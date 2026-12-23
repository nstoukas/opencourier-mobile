import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { NavigationArrowIcon } from 'phosphor-react-native/src/icons/NavigationArrow';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ChoiceRow } from '@app/components/ChoiceRow/ChoiceRow';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { pageStyles } from '@app/styles/page';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { useTranslation } from 'react-i18next';
import { MapLinkingOptions } from '@app/types/types';
import {
  getNavigationApp,
  setNavigationApp,
} from '@app/services/mapPreferences';
import { installedNavigationApps } from '@app/hooks/useNavigateTo';

type Props = MainScreenProp<MainScreens.NavigationScreen>;

// Spec 0018 (AC-12): the navigation app Navigate opens, saved on this phone.
// "Ask every time" clears it. Only the apps this phone has are offered. (This
// screen used to show a choice and an "auto copy" switch that saved nothing.)
export const NavigationScreen = ({ navigation }: Props) => {
  const { t } = useTranslation();
  // null until the phone has answered.
  const [installed, setInstalled] = useState<MapLinkingOptions[] | null>(null);
  const [selectedApp, setSelectedApp] = useState<MapLinkingOptions | null>(
    null,
  );

  const bottom = usePageBottom();

  useEffect(() => {
    installedNavigationApps().then(setInstalled);
    getNavigationApp().then(setSelectedApp);
  }, []);

  // A saved app that is no longer on the phone counts as "Ask every time":
  // that is what Navigate will do with it (Fable's review).
  const shownChoice =
    selectedApp !== null && installed?.includes(selectedApp)
      ? selectedApp
      : null;

  const choose = (app: MapLinkingOptions | null) => {
    setSelectedApp(app);
    setNavigationApp(app).catch(() => undefined);
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:navigation_app_title')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={[styles.list, { paddingBottom: bottom }]}>
        {installed?.length === 0 ? (
          // "Ask every time" would be a choice between nothing and nothing.
          <EmptyPage
            icon={NavigationArrowIcon}
            title={t('translations:navigation_app_none')}
            line={t('translations:navigation_app_none_line')}
            testID="navigation-app-none"
          />
        ) : null}
        {installed && installed.length > 0
          ? [...installed, null].map(app => (
              <ChoiceRow
                key={app ?? 'ask'}
                title={t(`translations:${app ?? 'navigation_app_ask'}`)}
                chosen={shownChoice === app}
                onChoose={() => choose(app)}
                testID={`navigation-app-${app ?? 'ask'}`}
              />
            ))
          : null}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
  },
});
