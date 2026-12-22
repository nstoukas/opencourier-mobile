import { StyleSheet } from 'react-native';
import { Colors } from '@app/styles/colors';
import {
  borderWidth,
  color,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
    paddingHorizontal: 16,
  },
  safe: {
    flex: 1,
    paddingBottom: space['4'],
  },
  gradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Centred, but kept 48 px clear of each side so a long (Greek) title never runs under the
  // 40 px back button; the screen also lets it shrink its letters to fit one line.
  title: {
    position: 'absolute',
    left: 48,
    right: 48,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: typeScale.h1.fontSize,
    color: color.foreground,
  },
  content: {
    paddingVertical: space['4'],
    gap: space['3'],
  },
  intro: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
  label: {
    ...typeScale.label,
    color: color.foreground,
    marginBottom: space['1.5'],
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space['2'],
  },
  pill: {
    minHeight: 48,
    minWidth: 64,
    // 1 px less than space 4: the edge is 1 px thicker, so the pill keeps its width.
    paddingHorizontal: 15,
    borderRadius: radius.md,
    // A choice: the 2 px edge (spec 0082, AC-7).
    borderWidth: borderWidth.control,
    borderColor: color.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillSelected: {
    backgroundColor: color.foreground,
    borderColor: color.foreground,
  },
  pillText: {
    ...typeScale.label,
    color: color.foreground,
  },
  pillTextSelected: {
    color: color.background,
  },
});
