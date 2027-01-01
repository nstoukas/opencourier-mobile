import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { services } from '@app/services/service';
import { QueryKeys } from '@app/utilities/queryKeys';
import { RoutePoint, StackRoute } from '@app/types/route';
import { useRouteRefetchMs } from '@app/hooks/useRouteRefetchMs';

type Options = {
  // The order of the stack the card shows, or nothing when the card shows no
  // stack (the query then sleeps).
  deliveryId?: string;
  // The two orders' statuses as the SERVER has them, joined: the stops behind
  // the rider change with them, so they are part of the key.
  serverStatuses?: string;
  // True for a stacked job; a stacked offer is fetched once.
  isJob: boolean;
  // A step of this job is waiting in the outbox: keep the last line.
  waitingToSend: boolean;
  // Home is the screen in front.
  inFront: boolean;
  // The phone's own newest position, or null: off the drawn road the route is asked for sooner (row 373).
  ownPosition: RoutePoint | null;
};

// Spec 0048 (AC-10): the route of a stack, two orders offered or carried
// together, with its numbered stops, from the co-op's backend. The same rules
// as useDeliveryRoute (spec 0018): asked again when a server status changes
// and, while a stacked job is shown and the app is in use, every minute, or
// every 15 s while the rider is off the drawn road; a failed refetch keeps the
// last line.
export const useStackRoute = ({
  deliveryId,
  serverStatuses,
  isJob,
  waitingToSend,
  inFront,
  ownPosition,
}: Options) => {
  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state =>
      setAppActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  const refetchMs = useRouteRefetchMs(ownPosition);

  return useQuery<StackRoute>({
    queryKey: [QueryKeys.stackRoute, deliveryId, serverStatuses],
    queryFn: () => services.routeService.getStackRoute(deliveryId!),
    enabled:
      deliveryId !== undefined &&
      serverStatuses !== undefined &&
      !waitingToSend,
    // A function here is worked out again by TanStack Query on every render and every answer.
    refetchInterval:
      isJob && inFront && appActive
        ? query => refetchMs(query.state.data?.legs, query.state.dataUpdatedAt)
        : false,
    staleTime: isJob ? 0 : Infinity,
    // Never saved, so a route no screen shows is not kept for 24 hours like the rest.
    gcTime: 5 * 60_000,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === deliveryId ? previous : undefined,
    retry: 1,
  });
};
