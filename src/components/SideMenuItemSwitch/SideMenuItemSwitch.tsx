import React, { useMemo } from 'react';
import {
  StyleProp,
  ViewStyle,
  Text,
  Switch,
  TouchableOpacity,
  View,
} from 'react-native';
import { styles } from './SideMenuItemSwitch.styles';
import { SideMenuItem } from '@app/types/types';
import { useTranslation } from 'react-i18next';
import { Icon } from '@app/components/Icon/Icon';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { touchRow } from '@app/utilities/touch';

type Props = {
  style?: StyleProp<ViewStyle>;
  isOn: boolean;
  onValueChange: (isOn: boolean) => void;
  item: SideMenuItem;
};

export const SideMenuItemSwitch = ({
  style,
  isOn,
  onValueChange,
  item,
}: Props) => {
  const { t } = useTranslation();
  const icon = useMemo(() => {
    switch (item) {
      case SideMenuItem.Location:
        return { glyph: MapPinIcon, weight: 'fill' as const };
    }
  }, [item]);
  // Row 233: one short line under the label says what the location is for (value 5).
  const hint =
    item === SideMenuItem.Location
      ? t('translations:location_permission_hint')
      : undefined;

  return (
    // The whole row is the control: at least 48 px tall, and a press anywhere flips the switch.
    <TouchableOpacity
      activeOpacity={0.7}
      style={[touchRow, styles.container, style]}
      onPress={() => onValueChange(!isOn)}>
      {icon && <Icon icon={icon.glyph} weight={icon.weight} size={32} />}
      <View style={styles.texts}>
        <Text style={styles.text}>{t(`translations:${item}`)}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <Switch value={isOn} onValueChange={onValueChange} />
    </TouchableOpacity>
  );
};
