import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

// True while the phone's keyboard is on screen.
export const useKeyboardShown = (): boolean => {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const listeners = [
      Keyboard.addListener('keyboardDidShow', () => setShown(true)),
      Keyboard.addListener('keyboardDidHide', () => setShown(false)),
    ];
    return () => listeners.forEach(listener => listener.remove());
  }, []);
  return shown;
};
