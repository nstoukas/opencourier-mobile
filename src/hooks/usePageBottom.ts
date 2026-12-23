import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// The room a page leaves for the phone's own strip at the bottom. `ScreenSafeArea` already leaves it on
// an iPhone, and not on Android.
export const usePageBottom = (): number => {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'ios' ? 0 : bottom;
};
