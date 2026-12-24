import React from 'react';
import {
  FlatList,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { showDialog } from '@app/services/dialog';
import { pageStyles } from '@app/styles/page';
import { color, control, space, typeScale } from '@app/styles/theme';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { useTranslation } from 'react-i18next';
import { Icon } from '@app/components/Icon/Icon';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';

type Props = MainScreenProp<MainScreens.Licences>;

/**
 * A key of licenses.json, "name@version", split at its last "@". Row 237 (test round F14): the old code
 * dropped every "@", so a scoped package such as "@notifee/react-native" lost the "@" of its scope, and
 * took the first run of digits as the version ("base64-js" lost its "64").
 */
export const licenceNameAndVersion = (
  key: string,
): { name: string; version: string } => {
  const at = key.lastIndexOf('@');
  // 0 is the scope's own "@" ("@scope/name" with no version): no version to split off.
  return at > 0
    ? { name: key.slice(0, at), version: key.slice(at + 1) }
    : { name: key, version: '' };
};

// "github:owner/name", npm's short form, as the address a browser opens.
export const licencePageUrl = (repository: string): string =>
  repository.replace(/^github:/, 'https://github.com/');

interface ILicense {
  licenses: string;
  repository: string;
  licenseUrl: string;
  parents: string;
}

interface IFinalLicense {
  name: string;
  version: string;
  licenseSpecs: ILicense;
}

const licenses: Record<string, ILicense> = require('../../../licenses.json');
const LICENCES: IFinalLicense[] = Object.keys(licenses).map(key => ({
  ...licenceNameAndVersion(key),
  licenseSpecs: licenses[key],
}));

export const LicencesScreen = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const bottom = usePageBottom();

  // Opened without asking `canOpenURL` first: Android answers no to that for every web page (row 380).
  const onCellPress = (license: IFinalLicense) => {
    const url = licencePageUrl(license.licenseSpecs.repository);
    Linking.openURL(url).catch(() =>
      showDialog({ title: t('translations:page_failed_title'), body: url }),
    );
  };

  const renderItem = ({ item }: { item: IFinalLicense }) => {
    return (
      <TouchableOpacity
        style={styles.row}
        accessibilityRole="link"
        onPress={() => onCellPress(item)}>
        <View style={styles.words}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={pageStyles.small}>
            {[item.version, item.licenseSpecs.licenses]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <Icon icon={CaretRightIcon} size={20} tone="muted-foreground" />
      </TouchableOpacity>
    );
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:licenses')}
        onBack={() => navigation.goBack()}
      />
      <FlatList
        contentContainerStyle={{ paddingBottom: bottom }}
        data={LICENCES}
        renderItem={renderItem}
        keyExtractor={(item, index) => index.toString()}
      />
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  row: {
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
});
