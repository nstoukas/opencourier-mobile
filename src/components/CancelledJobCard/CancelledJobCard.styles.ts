import { StyleSheet } from 'react-native';
import { color, radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  // Row 287: the card scrolls when large letters make it taller than the phone, so its last button
  // can always be reached. `flexGrow`, not `flex`: the content fills the screen (and is centred) when
  // it is short, and may grow past it when it is long.
  screen: {
    flex: 1,
    backgroundColor: color.background,
  },
  content: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
  },
  banner: {
    backgroundColor: color.destructive,
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: 20,
  },
  bannerTitle: {
    ...typeScale.h2,
    color: color['destructive-foreground'],
  },
  bannerText: {
    ...typeScale.body,
    color: color['destructive-foreground'],
    marginTop: 4,
  },
  pay: {
    ...typeScale.h3,
    color: color.foreground,
    marginBottom: 16,
  },
  instructionTitle: {
    ...typeScale.overline,
    // In capitals by `capitals()` in the component, which drops Greek accents (row 47).
    textTransform: 'none',
    color: color['muted-foreground'],
    marginBottom: 4,
  },
  instruction: {
    ...typeScale.lead,
    color: color.foreground,
    marginBottom: 4,
  },
  address: {
    ...typeScale.body,
    color: color['muted-foreground'],
    marginBottom: 16,
  },
  button: {
    marginTop: 12,
  },
  noteInput: {
    ...typeScale.body,
    borderWidth: 1,
    borderColor: color.input,
    borderRadius: radius.md,
    padding: 12,
    minHeight: 96,
    textAlignVertical: 'top',
    color: color.foreground,
    marginTop: 8,
  },
  bannerWrap: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  reminder: {
    backgroundColor: color['destructive-soft'],
    borderRadius: radius.md,
    padding: 12,
    minHeight: 48,
  },
  reminderTitle: {
    ...typeScale.caption,
    fontWeight: '700',
    color: color.foreground,
  },
  reminderText: {
    ...typeScale['body-sm'],
    color: color.foreground,
  },
  error: {
    ...typeScale['body-sm'],
    color: color.destructive,
    marginTop: 12,
  },
});
