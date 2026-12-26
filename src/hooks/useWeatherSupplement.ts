import { useEffect, useState } from 'react';
import {
  DispatchState,
  WeatherSupplementView,
} from '@app/hooks/useDispatchState';

// The longest wait a timer can hold, about 24 days; a longer one would fire at once.
const LONGEST_TIMER_MS = 2 ** 31 - 1;

// Spec 0112 (AC-17): the harsh weather supplement on now, or null. From its end time on it is null without
// waiting for the server's next answer.
export const useWeatherSupplement = (
  dispatch: DispatchState | undefined,
): WeatherSupplementView | null => {
  const on = dispatch?.weatherSupplement ?? null;
  const endsAt = on?.endsAt ? Date.parse(on.endsAt) : null;

  // Draws once more at the end time; the comparison below then says it is over.
  const [, redraw] = useState(0);
  useEffect(() => {
    if (endsAt === null || endsAt <= Date.now()) {
      return;
    }
    const timer = setTimeout(
      () => redraw(count => count + 1),
      Math.min(endsAt - Date.now(), LONGEST_TIMER_MS),
    );
    return () => clearTimeout(timer);
  }, [endsAt]);

  return endsAt !== null && endsAt <= Date.now() ? null : on;
};
