import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { space } from '@app/styles/theme';

export const styles = StyleSheet.create({
  // Two orders together: the next stop's panel, then the list of stops.
  stackJob: {
    gap: space['3'],
  },
  container: {
    flex: 1,
    backgroundColor: Colors.gray14,
  },
});
