import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { borderWidth, radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  // Spec 0082 (AC-7): a toggle takes the 2 px edge. The middle and right parts draw no left edge,
  // so the line between two parts is 2 px, as it was, and not 4.
  containerLeft: {
    borderWidth: borderWidth.control,
    borderColor: Colors.gray4,
    borderTopLeftRadius: radius.md,
    borderBottomLeftRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    alignSelf: 'stretch',
  },
  containerMiddle: {
    borderWidth: borderWidth.control,
    borderLeftWidth: 0,
    borderColor: Colors.gray4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  containerRight: {
    borderWidth: borderWidth.control,
    borderLeftWidth: 0,
    borderColor: Colors.gray4,
    borderTopRightRadius: radius.md,
    borderBottomRightRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Each of the three takes an equal share of the menu's width (row 47).
  item: {
    flex: 1,
  },
  // The bordered box fills its share, so the three are as tall as the tallest.
  segment: {
    flex: 1,
  },
  text: {
    fontSize: typeScale['body-sm'].fontSize,
    fontWeight: '500',
    color: Colors.gray3,
    textAlign: 'center',
    // 1 px less than before on each side, which the thicker edge takes: the long Greek words keep
    // their room and the row its height.
    marginHorizontal: 3,
    marginVertical: 9,
  },
});
