import { StyleSheet } from 'react-native';
import { color, radius, space, typeScale } from '@app/styles/theme';

// Spec 0078: the privacy notice screen. Its frame (header, title, padding) is Account's; these are its own lines.
export const styles = StyleSheet.create({
  muted: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
    marginBottom: space['4'],
  },
  draft: {
    ...typeScale['body-sm'],
    fontWeight: '600',
    color: color.foreground,
    backgroundColor: color.muted,
    borderRadius: radius.md,
    padding: space['3'],
    marginBottom: space['4'],
  },
});
