import React, { useState } from 'react';
import { ScrollView, View, Text } from 'react-native';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ChoiceRow } from '@app/components/ChoiceRow/ChoiceRow';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { pageStyles } from '@app/styles/page';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { useTranslation } from 'react-i18next';
import {
  APP_LANGUAGES,
  chooseLanguage,
  toAppLanguage,
  type AppLanguage,
} from '@app/localization/appLanguage';
import { putCourierLanguage } from '@app/localization/languageApi';

type Props = MainScreenProp<MainScreens.LanguageScreen>;

// Spec 0054 (AC-1): Language, Ελληνικά or English. The upstream screen listed six languages the app never
// had and saved nothing. A tap switches the whole app at once, keeps the choice on the phone and tells the
// co-op's server (`PUT courier/language`), whose emails follow it.
export const LanguageScreen = ({ navigation }: Props) => {
  // `i18n.language` is the language on show; changing it re-renders every screen that uses `t`.
  const { t, i18n } = useTranslation();
  const current = toAppLanguage(i18n.language);
  const [notSent, setNotSent] = useState(false);
  const bottom = usePageBottom();

  const choose = async (language: AppLanguage) => {
    // A tap on the language already on show does nothing, unless the last send failed: then it tries the
    // send again (review fix, row 47), so the rider need not wait for the next login.
    if (language === current && !notSent) {
      return;
    }
    if (language !== current) {
      await chooseLanguage(language);
    }
    try {
      await putCourierLanguage(language);
      setNotSent(false);
    } catch (error) {
      console.log('Could not send the language to the server', error);
      setNotSent(true);
    }
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:language')}
        onBack={() => navigation.goBack()}
      />
      {/* Row 287: scrolls, so English can be reached under large letters, clear of Android's bottom bar. */}
      <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
        {APP_LANGUAGES.map(language => (
          <ChoiceRow
            key={language}
            // Each name is in its own language.
            title={t(`translations:language_name_${language}`)}
            chosen={language === current}
            onChoose={() => choose(language)}
            testID={`language-${language}`}
          />
        ))}
        <View style={pageStyles.content}>
          <Text style={pageStyles.note}>
            {t('translations:language_explained')}
          </Text>
          {notSent ? (
            <StatusBox
              tone="yellow"
              icon={CloudSlashIcon}
              title={t('translations:language_not_sent')}
              line={t('translations:language_not_sent_line')}
              announce
              testID="language-not-sent"
            />
          ) : null}
        </View>
      </ScrollView>
    </ScreenSafeArea>
  );
};
