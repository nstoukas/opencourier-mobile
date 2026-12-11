import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  alertNewTakenAway,
  fetchTakenAwayJobs,
} from '@app/services/takenAwayJobs/takenAwayJobs';

const EVERY_MINUTE = 60_000;

// Spec 0070 (AC-1, AC-6). The rider's jobs taken away in the last 24 hours. Read like cancelled jobs: when Home opens, on
// every status update over the live connection (socket.tsx) and on the JOB_TAKEN_AWAY push, every minute while Home is in
// front and the app is active, and on return to the foreground. Saved on the phone (queryPersistence.ts), so the card
// survives a restart with no signal.
export const useTakenAwayJobs = (inFront: boolean = true) => {
  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );
  const query = useQuery({
    queryKey: [QueryKeys.takenAwayJobs],
    queryFn: fetchTakenAwayJobs,
    refetchInterval: inFront && appActive ? EVERY_MINUTE : false,
  });

  const { refetch, data } = query;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
      if (state === 'active') {
        void refetch();
      }
    });
    return () => subscription.remove();
  }, [refetch]);

  // An entry seen for the first time raises the alert once (a Reassign; AC-9). A failure never hides the card.
  useEffect(() => {
    if (data && data.length > 0) {
      alertNewTakenAway(data).catch(error =>
        console.log('Could not raise the taken away alert', error),
      );
    }
  }, [data]);

  return query;
};
