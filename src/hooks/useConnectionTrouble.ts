import { useEffect, useRef, useState } from 'react';
import { useConnectionStatus } from '@app/services/socket';

export const CONNECTION_LOST_AFTER_MS = 5000;

export type ConnectionTrouble = 'none' | 'lost' | 'refused';

// Spec 0084 (AC-16): the live connection in trouble. "Lost" only after 5 seconds, so a lift or a tunnel
// doesn't flash a warning, counted from the moment it was lost: `connecting` (a retry, or coming back to
// the app) changes nothing. It ends when the connection is back or no longer wanted (`off`).
export const useConnectionTrouble = (): ConnectionTrouble => {
  const status = useConnectionStatus();
  const [trouble, setTrouble] = useState<ConnectionTrouble>('none');
  // `useRef` keeps the timer between draws without causing one.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const stopTimer = () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
    if (status === 'connected' || status === 'off') {
      stopTimer();
      setTrouble('none');
    } else if (status === 'refused') {
      stopTimer();
      setTrouble('refused');
    } else if (status === 'disconnected' && !timer.current) {
      timer.current = setTimeout(
        () => setTrouble('lost'),
        CONNECTION_LOST_AFTER_MS,
      );
    }
  }, [status]);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  return trouble;
};
