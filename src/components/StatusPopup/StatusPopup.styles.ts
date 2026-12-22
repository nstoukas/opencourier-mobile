import { StyleSheet } from 'react-native';
import { color, radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  // As wide as the screen allows (less the 16 px each side), never wider.
  container: {
    alignSelf: 'stretch',
    alignItems: 'stretch',
    backgroundColor: color.popover,
    borderRadius: radius['2xl'],
    padding: 24,
  },
  title: {
    ...typeScale.h3,
    color: color.foreground,
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    ...typeScale.body,
    color: color['muted-foreground'],
    textAlign: 'center',
    marginBottom: 16,
  },
  image: {
    alignSelf: 'center',
    marginBottom: 12,
  },
});
