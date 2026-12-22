import { StyleSheet } from 'react-native';
import { Colors } from '@app/styles/colors';
import { borderWidth, radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.white,
    paddingHorizontal: 16,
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
  },
  keyboardArea: {
    flex: 1,
  },
  content: {
    paddingTop: 24,
    gap: 16,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 44,
    // Was 14: the edge is 1 px thicker, so the chip keeps its width.
    paddingHorizontal: 13,
    justifyContent: 'center',
    borderRadius: radius.md,
    // A choice: the 2 px edge (spec 0082, AC-7).
    borderWidth: borderWidth.control,
    borderColor: Colors.gray12,
  },
  chipSelected: {
    backgroundColor: Colors.black,
    borderColor: Colors.black,
  },
  chipText: {
    fontSize: typeScale.body.fontSize,
    color: Colors.black,
  },
  chipTextSelected: {
    color: Colors.white,
  },
  // Row 234: the choice, repeated above the note while the keyboard may cover the chips.
  chosenLine: {
    fontSize: typeScale['body-sm'].fontSize,
    lineHeight: typeScale['body-sm'].lineHeight,
    fontWeight: '600',
    color: Colors.black,
  },
  noteInput: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: Colors.gray12,
    borderRadius: radius.md,
    padding: 12,
    textAlignVertical: 'top',
  },
});
