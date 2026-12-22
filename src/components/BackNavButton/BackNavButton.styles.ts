import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { borderWidth, color, radius } from '@app/styles/theme';

export const styles = StyleSheet.create({
  containerWhite: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
    // An outline button: the 2 px edge (spec 0082, AC-7).
    borderColor: color.input,
    borderWidth: borderWidth.control,
    width: 40,
    height: 40,
    borderRadius: radius.full,
  },
  containerBlack: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.black,
    borderColor: Colors.white,
    borderWidth: 1,
    width: 40,
    height: 40,
    borderRadius: radius.full,
  },
});
