import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import { EarningsTimelineLine } from '@app/types/earnings';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { coopClock, coopDate } from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, radius, space, typeScale } from '@app/styles/theme';

const DOT = 10;

const DOT_COLORS: Record<string, string> = {
  DROPPED_OFF: color.success,
  CANCELED: color.destructive,
  FAILED: color.destructive,
};

type Props = {
  timeline: EarningsTimelineLine[];
  // When the first line's day needs no saying: the moment the job was accepted.
  startedAt?: string;
};

// Spec 0090 (AC-17): what happened to one job, in fixed words, with who acted only as "You", "Restaurant",
// "Dispatch" or "System". Never another rider, the customer, an amount or an event's own message: the server
// sends none of them.
export const JobTimeline = ({ timeline, startedAt }: Props) => {
  const { t } = useTranslation();
  const dayOf = (iso: string) => coopDate(Date.parse(iso));
  return (
    <View testID="earnings-timeline">
      <Text style={styles.title} accessibilityRole="header">
        {t('translations:earnings_timeline')}
      </Text>
      {timeline.map((line, index) => {
        const before = timeline[index - 1]?.at ?? startedAt;
        // The day, when it is another than the line before (a review or a payment can come days later).
        const day =
          before && dayOf(line.at) !== dayOf(before)
            ? moment(dayOf(line.at), 'YYYY-MM-DD').format('D MMM')
            : null;
        const isLast = index === timeline.length - 1;
        return (
          <View
            key={`${line.at}-${line.type}-${index}`}
            style={styles.line}
            accessible
            testID="earnings-timeline-line">
            <View style={styles.time}>
              {day ? <Text style={pageStyles.small}>{day}</Text> : null}
              <Text style={pageStyles.small}>
                {coopClock(Date.parse(line.at))}
              </Text>
            </View>
            <View style={styles.track}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      DOT_COLORS[line.type] ?? color['muted-foreground'],
                  },
                ]}
              />
              {isLast ? null : <View style={styles.rail} />}
            </View>
            <View style={styles.words}>
              {/* A type with no label (a new one) reads "Update" rather than breaking the screen (75.18). */}
              <Text style={styles.what}>
                {withRoomForAccent(
                  line.anotherRider
                    ? t('translations:earnings_event_another_rider')
                    : t(`translations:earnings_event_${line.type}`, {
                        defaultValue: t('translations:earnings_event_update'),
                      }),
                )}
              </Text>
              {line.who ? (
                <Text style={pageStyles.small}>
                  {t(`translations:earnings_who_${line.who}`)}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  title: {
    ...typeScale.h3,
    color: color.foreground,
    marginBottom: space['1'],
  },
  line: {
    flexDirection: 'row',
    gap: space['3'],
  },
  time: {
    minWidth: 44,
  },
  track: {
    width: DOT,
    alignItems: 'center',
  },
  dot: {
    width: DOT,
    height: DOT,
    // In the middle of the first line.
    marginTop: (typeScale['body-sm'].lineHeight - DOT) / 2,
    borderRadius: radius.full,
  },
  rail: {
    flex: 1,
    width: 2,
    marginTop: space['1'],
    backgroundColor: color['border-strong'],
  },
  words: {
    flex: 1,
    paddingBottom: space['4'],
  },
  what: {
    ...typeScale['body-sm'],
    fontWeight: typeScale.h4.fontWeight,
    color: color.foreground,
  },
});
