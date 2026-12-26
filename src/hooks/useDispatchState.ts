import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { client } from '@app/services/Client';
import { QueryKeys } from '@app/utilities/queryKeys';

// Spec 0014. What the backend says about a dispatch stop: the one on now, and the next one when it
// starts within 12 hours, each with the sentence to show (built on the server, in Athens time).
export type DispatchStopView = {
  reason: 'HEAT' | 'STORM' | 'OTHER';
  // Row 263: the admin's own words for the stop, or null (an older server leaves it out). Also in
  // `messageParams.reasonText`, which is what the banner reads (`dispatchStopSentence`).
  reasonText?: string | null;
  startsAt: string;
  endsAt: string | null;
  message: string;
  // Spec 0054 (AC-6): the sentence by code (a key of `server.notice`) with its values, so the banner says it
  // in the rider's language; `message` is the English, shown when the app has no text for the code.
  messageCode?: string;
  messageParams?: Record<string, unknown>;
};
// Spec 0112 (AC-17): the harsh weather supplement on now, with its sentence by code, like a stop's.
export type WeatherSupplementView = {
  weather: string;
  percent: number;
  startsAt: string;
  // Null: on until a representative switches it off.
  endsAt: string | null;
  message: string;
  messageCode: string;
  messageParams: Record<string, unknown>;
};
export type DispatchState = {
  current: DispatchStopView | null;
  next: DispatchStopView | null;
  // Optional: a server before spec 0112 leaves it out.
  weatherSupplement?: WeatherSupplementView | null;
  // The server's clock minus the phone's, from the answer's own `Date` header, so an end time is judged on
  // the server's clock (like the shifts). Left out when the header is missing.
  clockOffsetMs?: number;
};

const EVERY_MINUTE = 60_000;

// The one way to ask the server for the stop. Shared by the banner's query and the reader below, so the
// cached query always carries a fetch function (row 270: a useQuery with none logs an error in dev builds).
const fetchDispatchState = async (): Promise<DispatchState> => {
  const sentAt = Date.now();
  const { data, headers } = await client.get('dispatch-state');
  const receivedAt = Date.now();
  // The header drops the part of a second, so half a second is added back. Rounded to 5 s, so that a right clock
  // reads 0 every minute and Home isn't drawn again for nothing.
  const serverNow = Date.parse(headers?.date ?? '') + 500;
  // Every response is wrapped by the backend as { error, result }.
  return Number.isNaN(serverNow)
    ? data.result
    : {
        ...data.result,
        clockOffsetMs:
          Math.round((serverNow - (sentAt + receivedAt) / 2) / 5000) * 5000,
      };
};

// Read when Home opens, every 60 s while Home is in front and the app is in the foreground, and when
// the app comes back to the foreground (AC-7). Since row 207 a stop's start and end also arrive live and
// by push (`dispatchStopNotice.ts`), which reads this query again at once; the polling stays for a phone
// that missed both. `inFront` is Home's own useIsFocused, passed in so the hook needs no
// navigator (row 29 review: it polled behind other screens and in the background).
export const useDispatchState = (inFront: boolean = true) => {
  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );
  const query = useQuery({
    queryKey: [QueryKeys.dispatchState],
    queryFn: fetchDispatchState,
    // false stops the timer; it starts again when both come back.
    refetchInterval: inFront && appActive ? EVERY_MINUTE : false,
  });

  const { refetch } = query;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
      if (state === 'active') {
        void refetch();
      }
    });
    return () => subscription.remove();
  }, [refetch]);

  return query;
};

// Row 237 (test round F12): whether a dispatch stop is on now, read from the same cache the banner keeps
// fresh. `enabled: false` makes this a reader only: it never asks the server and adds no second timer. It
// still names the fetch function (row 270): never called from here, it keeps React Query's dev check quiet.
export const useIsDispatchStopped = (): boolean => {
  const { data } = useQuery<DispatchState>({
    queryKey: [QueryKeys.dispatchState],
    queryFn: fetchDispatchState,
    enabled: false,
  });
  return Boolean(data?.current);
};
