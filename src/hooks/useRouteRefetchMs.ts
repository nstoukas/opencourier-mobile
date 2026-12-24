import { useRef } from 'react';
import { RouteLeg, RoutePoint } from '@app/types/route';
import {
  FIRST_ROUTE_ASK,
  isOffRoute,
  nextRouteAsk,
  routeRefetchMs,
} from '@app/utilities/routeLegs';

// Row 373: how long to wait before a job's route is asked for again. A ref keeps what was seen between draws without
// causing one.
export const useRouteRefetchMs = (ownPosition: RoutePoint | null) => {
  const ask = useRef(FIRST_ROUTE_ASK);
  return (legs: RouteLeg[] | undefined, answeredAt: number): number => {
    ask.current = nextRouteAsk(
      ask.current,
      answeredAt,
      isOffRoute(legs, ownPosition),
    );
    return routeRefetchMs(ask.current);
  };
};
