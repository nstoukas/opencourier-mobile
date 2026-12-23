import { StyleSheet } from 'react-native';
import { color, space, typeScale } from './theme';

// What the screens with the shared header have in common (spec 0089).
export const pageStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.background,
  },
  // Blocks of a scrolling page. `flexGrow` lets an EmptyPage stand in the middle.
  content: {
    flexGrow: 1,
    gap: space['4'],
    padding: space['4'],
  },
  body: {
    ...typeScale.body,
    color: color.foreground,
  },
  note: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
  small: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
  },
});
