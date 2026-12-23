import { useCallback, useEffect, useRef } from 'react';

// Tells whether the screen is still open when a request ends: the rider may have gone back meanwhile.
export const useStillOpen = (): (() => boolean) => {
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  return useCallback(() => open.current, []);
};
