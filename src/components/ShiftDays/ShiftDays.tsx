import React, { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import { dayLabel } from '@app/utilities/dateLabels';
import { color, control, radius, space, typeScale } from '@app/styles/theme';

type Props = {
  days: string[];
  // How many shifts a day has.
  countOf: (day: string) => number;
  chosen: string;
  onChoose: (day: string) => void;
};

// Spec 0092 (AC-3): the days to look at, sideways.
export const ShiftDays = ({ days, countOf, chosen, onChoose }: Props) => {
  const { t } = useTranslation();
  const scroll = useRef<ScrollView>(null);
  // The first chosen day may be out of view: brought in once, and never again under the rider's finger.
  const placed = useRef(false);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.days}
      testID="shift-days">
      {days.map(day => {
        const isChosen = day === chosen;
        const count = countOf(day);
        const words = [
          styles.words,
          count === 0 && styles.wordsQuiet,
          isChosen && styles.wordsChosen,
        ];
        return (
          <Pressable
            key={day}
            style={[styles.day, isChosen && styles.dayChosen]}
            onPress={() => onChoose(day)}
            onLayout={event => {
              if (isChosen && !placed.current) {
                placed.current = true;
                scroll.current?.scrollTo({
                  x: Math.max(0, event.nativeEvent.layout.x - space['4']),
                  animated: false,
                });
              }
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: isChosen }}
            accessibilityLabel={`${dayLabel(day)}, ${
              count === 0
                ? t('translations:shift_none_that_day')
                : t('translations:shift_count', { count })
            }`}
            testID={`shift-day-${day}`}>
            <Text style={words}>{moment(day, 'YYYY-MM-DD').format('dd')}</Text>
            <Text style={[words, styles.number]}>
              {moment(day, 'YYYY-MM-DD').format('D')}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  // From edge to edge of a page with side room.
  strip: {
    marginHorizontal: -space['4'],
    flexGrow: 0,
  },
  days: {
    gap: space['2'],
    paddingHorizontal: space['4'],
  },
  day: {
    minWidth: control.bar,
    minHeight: control.xl + space['4'],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['2'],
    borderWidth: 1,
    borderColor: color.input,
    borderRadius: radius.lg,
  },
  dayChosen: {
    backgroundColor: color.primary,
    borderColor: color.primary,
  },
  words: {
    ...typeScale['body-sm'],
    color: color.foreground,
  },
  number: {
    ...typeScale.h4,
  },
  wordsQuiet: {
    color: color['muted-foreground'],
  },
  wordsChosen: {
    color: color['primary-foreground'],
  },
});
