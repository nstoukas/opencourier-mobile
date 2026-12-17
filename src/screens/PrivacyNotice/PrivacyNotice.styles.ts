import { StyleSheet } from 'react-native';
import { color, radius, space, typeScale } from '@app/styles/theme';

// Spec 0078: the privacy notice screen, laid out like Account.
export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.background,
    paddingHorizontal: space['4'],
  },
  safe: {
    flex: 1,
  },
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: space['4'],
  },
  title: {
    ...typeScale.h1,
    color: color.foreground,
    marginLeft: space['4'],
    flex: 1,
  },
  content: {
    paddingHorizontal: space['4'],
    paddingBottom: space['8'],
  },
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
