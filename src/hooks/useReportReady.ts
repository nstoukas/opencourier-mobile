import { useEffect } from 'react';
import { NativeModules } from 'react-native';

// Row 433: tells Android that the first screen a rider can use is up, so a cold start is measured to that moment.
// An effect runs just after React has drawn the screen. Android counts only the first call after a start, so going
// back to a screen changes nothing. The module is Android only: the `?.` skips the call where it is missing.
export const useReportReady = () => {
  useEffect(() => {
    NativeModules.Measure?.reportReady();
  }, []);
};
