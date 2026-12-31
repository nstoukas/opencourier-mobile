import { useEffect } from 'react';
import { NativeModules } from 'react-native';

// Row 433: tells Android that the first screen a rider can use is up, so a cold start is measured to that moment.
// An effect runs once React has decided what the screen holds; the Kotlin side then waits until Android has drawn it.
// Android counts only the first call after a start, so going back to a screen changes nothing. The module is Android
// only: the `?.` skips the call where it is missing.
export const useReportReady = () => {
  useEffect(() => {
    NativeModules.Measure?.reportReady();
  }, []);
};
