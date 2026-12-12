import React from 'react';
import {
  StyleProp,
  Switch,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { styles } from './SettingsCell.styles';
import { useTranslation } from 'react-i18next';
import { hitSlopFor } from '@app/utilities/touch';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { Icon } from '@app/components/Icon/Icon';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { TrashIcon } from 'phosphor-react-native/src/icons/Trash';
import { RadioButtonIcon } from 'phosphor-react-native/src/icons/RadioButton';
import { CircleIcon } from 'phosphor-react-native/src/icons/Circle';

export enum SettingsCellType {
  plain,
  radioButton,
  switch,
  deleteOption,
}

export enum RadioButtonType {
  circle,
  checkmark,
}

type Props = {
  style?: StyleProp<ViewStyle>;
  cellType: SettingsCellType;
  title: string;
  subtitle?: string;
  switchValue?: boolean;
  // A switch that cannot be changed right now: shown, but taps do nothing.
  disabled?: boolean;
  isSelected?: boolean;
  radioButtonType?: RadioButtonType;
  onSwitchValueChange?: (isOn: boolean) => void;
  onPress?: (title: string) => void;
  onDelete?: (title: string) => void;
  onSelect?: (title: string) => void;
};

export const SettingsCell = ({
  style,
  cellType,
  title,
  subtitle = '',
  switchValue = false,
  disabled = false,
  isSelected = false,
  radioButtonType = RadioButtonType.checkmark,
  onSwitchValueChange,
  onPress,
  onDelete,
  onSelect,
}: Props) => {
  const { t } = useTranslation();

  return (
    <View style={style}>
      {cellType === SettingsCellType.plain && (
        <TouchableOpacity
          style={styles.content}
          onPress={() => onPress && onPress(title)}>
          <View style={styles.containerVerticalText}>
            {/* Row 237: room for the accent of a Greek capital such as Ή, which Android cut. */}
            <Text style={styles.textTitle}>
              {withRoomForAccent(t(`translations:${title}`))}
            </Text>
            {subtitle !== undefined && (
              <Text style={styles.textSubtitle}>
                {withRoomForAccent(t(`translations:${subtitle}`))}
              </Text>
            )}
          </View>
          <Icon icon={CaretRightIcon} />
        </TouchableOpacity>
      )}
      {cellType === SettingsCellType.switch && (
        // The whole row is the control: a press anywhere flips the switch (spec 0007).
        <TouchableOpacity
          activeOpacity={0.7}
          style={styles.content}
          disabled={disabled}
          onPress={() =>
            onSwitchValueChange && onSwitchValueChange(!switchValue)
          }>
          <View style={styles.containerVerticalText}>
            <Text style={styles.textTitle}>
              {withRoomForAccent(t(`translations:${title}`))}
            </Text>
            <Text style={styles.textSubtitle}>
              {withRoomForAccent(t(`translations:${subtitle}`))}
            </Text>
          </View>
          <Switch
            value={switchValue}
            disabled={disabled}
            onValueChange={onSwitchValueChange}
          />
        </TouchableOpacity>
      )}
      {cellType === SettingsCellType.radioButton && (
        <>
          <TouchableOpacity
            style={[styles.content, { alignItems: 'flex-start' }]}
            onPress={() => onSelect && onSelect(title)}>
            <Icon
              icon={isSelected ? RadioButtonIcon : CircleIcon}
              weight={isSelected ? 'fill' : 'bold'}
              size={20}
              tone={isSelected ? 'success' : 'foreground'}
              style={styles.imageRadioButton}
            />
            <View style={[styles.containerVerticalText, { marginLeft: 10 }]}>
              <Text style={styles.textTitle}>{t(`translations:${title}`)}</Text>
              {subtitle && (
                <Text style={styles.textSubtitle}>
                  {subtitle.includes('translations')
                    ? subtitle
                    : t(`translations:${subtitle}`)}
                </Text>
              )}
            </View>
          </TouchableOpacity>
          <View style={styles.separator} />
        </>
      )}
      {cellType === SettingsCellType.deleteOption && (
        <>
          <View style={styles.content}>
            <View style={[styles.containerVerticalText, { marginLeft: 10 }]}>
              <Text style={styles.textTitle}>
                {t(`translations:${title}`).includes('translations')
                  ? title
                  : t(`translations:${title}`)}
              </Text>
            </View>
            <TouchableOpacity
              hitSlop={hitSlopFor(20)}
              onPress={() => onDelete && onDelete(title)}>
              <Icon icon={TrashIcon} weight="fill" size={20} />
            </TouchableOpacity>
          </View>
          <View style={styles.separator} />
        </>
      )}
    </View>
  );
};
