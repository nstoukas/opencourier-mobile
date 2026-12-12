import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, Linking } from 'react-native';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { styles } from './Licences.styles';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { useTranslation } from 'react-i18next';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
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

export interface ILicense {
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

export const LicencesScreen = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const licenses: {
    [id: string]: ILicense;
  } = require('../../../licenses.json');

  const [finalLicense, setFinalLicence] = useState<IFinalLicense[]>([]);

  const onCellPress = (license: IFinalLicense) => {
    Linking.canOpenURL(license.licenseSpecs.repository).then(supported => {
      if (supported) {
        Linking.openURL(license.licenseSpecs.repository);
      }
    });
  };

  const renderItem = ({
    item,
    index,
  }: {
    item: IFinalLicense;
    index: number;
  }) => {
    return (
      <TouchableOpacity style={styles.cell} onPress={() => onCellPress(item)}>
        <View style={styles.cellContent}>
          <Text style={styles.textCellTitle}>{item.name}</Text>
          <Text style={styles.textCellInfo}>
            {withRoomForAccent(`${t('translations:version')}: ` + item.version)}
          </Text>
          <Text style={styles.textCellInfo}>
            {`${t('translations:license')}: ` + item.licenseSpecs.licenses}
          </Text>
        </View>
        <Icon icon={CaretRightIcon} />
      </TouchableOpacity>
    );
  };

  useEffect(() => {
    var temp: IFinalLicense[] = [];
    for (let key in licenses) {
      temp.push({ ...licenceNameAndVersion(key), licenseSpecs: licenses[key] });
    }
    setFinalLicence(temp);
  }, []);

  return (
    <View style={styles.container}>
      <ScreenSafeArea style={styles.safe}>
        <View style={styles.navHeader}>
          <BackNavButton onPress={() => navigation.goBack()} />
          <Text style={styles.title}>{t('translations:licenses')}</Text>
        </View>
        <FlatList
          keyboardShouldPersistTaps={'handled'}
          data={finalLicense}
          renderItem={renderItem}
          keyExtractor={(item, index) => index.toString()}
        />
      </ScreenSafeArea>
    </View>
  );
};
