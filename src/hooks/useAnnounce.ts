import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Says `words` through an iPhone's screen reader when they appear or change. Android does it by itself
// for a view with `accessibilityLiveRegion`, so the caller sets that too.
export const useAnnounce = (words: string, on = true): void => {
  useEffect(() => {
    if (on && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(words);
    }
  }, [on, words]);
};
