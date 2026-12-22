import { StyleSheet } from 'react-native';
import { color, space, typeScale } from '@app/styles/theme';

// The details of all three offer cards (spec 0085).
export const styles = StyleSheet.create({
  details: {
    paddingHorizontal: space['4'],
    paddingBottom: space['3'],
    gap: space['2'],
  },
  line: {
    ...typeScale.body,
    color: color.foreground,
  },
  strong: {
    ...typeScale.h4,
    color: color.foreground,
  },
  // An icon, then a name or a street that wraps inside its row and is never cut.
  place: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space['2'],
  },
  placeText: {
    ...typeScale.body,
    flexShrink: 1,
    color: color.foreground,
  },
});
