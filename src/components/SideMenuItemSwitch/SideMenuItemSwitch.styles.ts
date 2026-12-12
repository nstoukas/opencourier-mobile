import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { color, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  texts: {
    marginHorizontal: 15,
    flex: 1,
  },
  text: {
    fontSize: typeScale['body-sm'].fontSize,
    color: Colors.black,
  },
  // Row 233: the line saying what the location permission is for.
  hint: {
    fontSize: typeScale.caption.fontSize,
    lineHeight: typeScale.caption.lineHeight,
    color: color['muted-foreground'],
  },
});
