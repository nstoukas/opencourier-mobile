import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { color, control, radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  iconInfo: {
    marginRight: 8,
  },
  container: {
    // The close button's touch area needs the room: 48 px, or Android cuts its hitSlop.
    minHeight: control.xl,
    borderWidth: 1,
    marginHorizontal: 16,
    borderRadius: radius['2xl'],
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 3,
    flexDirection: 'row',
    marginVertical: 2,
  },
  containerLoader: {
    width: 21,
    height: 21,
    borderRadius: radius.sm,
    backgroundColor: Colors.white,
    marginRight: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    fontSize: typeScale.body.fontSize,
    color: Colors.black1,
    lineHeight: typeScale.body.lineHeight,
    flex: 1,
    fontWeight: '500',
  },
  buttonClose: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 40,
    flexDirection: 'row',
  },
  buttonEnable: {
    // A rider taps this: at least 48 px tall (spec 0007).
    minHeight: control.xl,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  checkmark: {
    width: 13,
    height: 13,
  },
  separator: {
    width: 1,
    height: 24,
    // One step darker than other lines: `border` can't be seen on the pink toast.
    backgroundColor: color['border-strong'],
    marginRight: 8,
  },
  textEnable: {
    fontSize: typeScale['body-sm'].fontSize,
    fontWeight: '700',
    color: Colors.black1,
    lineHeight: typeScale['body-sm'].lineHeight,
  },
});
