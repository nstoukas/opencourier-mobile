import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { spokenField } from '@app/utilities/spokenField';
import { color, control, radius, space, typeScale } from '@app/styles/theme';

export const CODE_LENGTH = 6;
const BOXES = [0, 1, 2, 3, 4, 5];

type Props = { value: string; onChange: (code: string) => void };

// Spec 0093 (AC-12): the emailed code as six boxes. They are only a picture: one see through field lies
// over them and takes the typing, so the phone can fill the code in and a screen reader meets one field.
export const CodeField = ({ value, onChange }: Props) => {
  const { t } = useTranslation();
  const [isFocused, setIsFocused] = useState(false);
  const label = t('translations:code_label');
  return (
    <View style={styles.field}>
      <Text
        style={styles.label}
        accessibilityElementsHidden
        importantForAccessibility="no">
        {withRoomForAccent(label)}
      </Text>
      <View>
        <View
          style={styles.boxes}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          {BOXES.map(place => (
            <View
              key={place}
              style={[
                styles.box,
                isFocused &&
                  place === Math.min(value.length, CODE_LENGTH - 1) &&
                  styles.next,
              ]}>
              <Text style={styles.digit} maxFontSizeMultiplier={1.5}>
                {value[place] ?? ''}
              </Text>
            </View>
          ))}
        </View>
        <TextInput
          value={value}
          // Digits only, and cut here and not by `maxLength`, which would count the space of a pasted
          // "407 188" and lose the last digit.
          onChangeText={text =>
            onChange(text.replace(/\D/g, '').slice(0, CODE_LENGTH))
          }
          // There is no cursor to see, so it always stands after the last digit.
          selection={{ start: value.length, end: value.length }}
          style={styles.input}
          caretHidden
          maxFontSizeMultiplier={1}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          // Spaces, so it is heard as six digits and not as one large number.
          accessibilityLabel={spokenField(label, value.split('').join(' '))}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          testID="code-input"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  field: {
    gap: space['2'],
  },
  label: {
    ...typeScale.h4,
    color: color.foreground,
  },
  boxes: {
    flexDirection: 'row',
    gap: space['2'],
  },
  box: {
    flex: 1,
    minHeight: control.xl + space['2'],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    borderColor: color.input,
    backgroundColor: color.background,
  },
  next: {
    borderColor: color.ring,
  },
  digit: {
    ...typeScale.h2,
    color: color.foreground,
  },
  input: {
    ...StyleSheet.absoluteFillObject,
    // The unseen text must fit its box, or Android lets the field take a drag that should scroll the page.
    padding: 0,
    color: 'transparent',
  },
});
