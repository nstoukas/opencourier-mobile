import React, { forwardRef, useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { EyeIcon } from 'phosphor-react-native/src/icons/Eye';
import { EyeClosedIcon } from 'phosphor-react-native/src/icons/EyeClosed';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { spokenField } from '@app/utilities/spokenField';
import { color, control, radius, space, typeScale } from '@app/styles/theme';

// `Omit<..., 'placeholder' | ...>`: everything a TextInput takes but these. The label stands above
// the box and stays there, so there are never words inside it.
type Props = Omit<
  TextInputProps,
  'placeholder' | 'style' | 'accessibilityLabel'
> & {
  label: string;
  // Under the box, until there is an error to say.
  hint?: string;
  error?: string;
  // For the label, the box and the line under it together.
  style?: StyleProp<ViewStyle>;
};

// Said only near the end, so a short note is not counted at (spec 0091, AC-3).
const CharactersLeft = ({
  length,
  limit,
}: {
  length: number;
  limit?: number;
}) => {
  const { t } = useTranslation();
  return limit && length >= limit * 0.8 ? (
    <Text style={styles.under}>
      {t('translations:characters_left', { count: limit - length })}
    </Text>
  ) : null;
};

// What is wrong with the field, or else its hint.
const LineUnder = ({ error, hint }: { error?: string; hint?: string }) => {
  if (error) {
    return (
      <Text
        style={[styles.under, styles.error]}
        accessibilityRole="alert"
        // Android reads a line out when it appears only if it is a live region.
        accessibilityLiveRegion="polite">
        {withRoomForAccent(error)}
      </Text>
    );
  }
  return hint ? (
    <Text style={styles.under}>{withRoomForAccent(hint)}</Text>
  ) : null;
};

// Spec 0089 (AC-4). forwardRef<TextInput, ...> says what the ref points at (the inner TextInput), so a
// parent's ref type is checked.
export const TextField = forwardRef<TextInput, Props>(
  (
    {
      label,
      hint,
      error,
      style,
      secureTextEntry = false,
      autoCapitalize = 'none',
      onFocus,
      onBlur,
      multiline = false,
      ...input
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const [isFocused, setIsFocused] = useState(false);
    const [hidden, setHidden] = useState(secureTextEntry);
    const borderColor = error
      ? color.destructive
      : isFocused
      ? color.ring
      : color.input;

    return (
      <View style={[styles.field, style]}>
        {/* The box says the label itself, so a screen reader does not hear it twice. */}
        <Text
          style={styles.label}
          accessibilityElementsHidden
          importantForAccessibility="no">
          {withRoomForAccent(label)}
        </Text>
        <View style={[styles.box, { borderColor }]}>
          <TextInput
            {...input}
            ref={ref}
            style={[styles.input, multiline && styles.inputLines]}
            multiline={multiline}
            secureTextEntry={hidden}
            autoCapitalize={autoCapitalize}
            accessibilityLabel={spokenField(
              label,
              // Not a password, not even while it is shown: it would be said out loud.
              secureTextEntry ? undefined : input.value,
              error ?? hint,
            )}
            onFocus={event => {
              setIsFocused(true);
              onFocus?.(event);
            }}
            onBlur={event => {
              setIsFocused(false);
              onBlur?.(event);
            }}
          />
          {secureTextEntry ? (
            <Pressable
              style={styles.eye}
              onPress={() => setHidden(!hidden)}
              accessibilityRole="button"
              accessibilityLabel={t(
                hidden ? 'translations:show' : 'translations:hide',
              )}>
              <Icon icon={hidden ? EyeClosedIcon : EyeIcon} />
            </Pressable>
          ) : null}
        </View>
        <LineUnder error={error} hint={hint} />
        {multiline ? (
          <CharactersLeft
            length={input.value?.length ?? 0}
            limit={input.maxLength}
          />
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  field: {
    alignSelf: 'stretch',
    gap: space['2'],
  },
  label: {
    ...typeScale.h4,
    color: color.foreground,
    // Android shaved the accent of a bold Ό ("Όνομα") at the edge.
    paddingLeft: 1,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: control.xl,
    borderWidth: 1,
    borderRadius: radius.md,
    backgroundColor: color.background,
  },
  input: {
    flex: 1,
    // The input fills the whole box, so every part of it can be touched (spec 0007).
    minHeight: control.xl,
    paddingVertical: 0,
    paddingHorizontal: space['3'],
    fontSize: typeScale.body.fontSize,
    color: color.foreground,
  },
  // Room for a few lines, which grows with the text.
  inputLines: {
    minHeight: control.xl * 2,
    paddingVertical: space['3'],
    textAlignVertical: 'top',
  },
  eye: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  under: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
  },
  error: {
    color: color.destructive,
  },
});
