import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { services } from '@app/services/service';
import { QueryKeys } from '@app/utilities/queryKeys';
import { inProgressOrdersAsShown } from '@app/utilities/inProgressListFilter';
import { isBeforePickup } from '@app/utilities/routeLegs';
import { cancelReadyNotice } from '@app/services/readyNotice/readyNotice';
import { useOutboxItems } from './useJobStepOutbox';

/**
 * Which held jobs' ready notices should leave the tray, from the jobs shown before and now: a job shown
 * past the restaurant, and a job that was held before and is no longer. A job never seen held is left
 * alone, so a notice that came before the job list caught up is not cleared by mistake.
 */
export const passedPickupIds = (
  before: ReadonlySet<string>,
  jobs: { id: string; status: string }[],
): string[] => {
  const now = new Set(jobs.map(job => job.id));
  const pastPickup = jobs
    .filter(job => !isBeforePickup(job.status))
    .map(job => job.id);
  const gone = [...before].filter(id => !now.has(id));
  return [...pastPickup, ...gone];
};

// Row 237 (test round F12): the food ready notice stayed in the tray after delivery. Mounted once, beside
// arrival detection, so it runs whatever screen is in front. It reads the same query and cache as Home (no
// extra request) and the status the rider sees, so a pickup still waiting for signal counts too.
export const useClearPassedReadyNotices = (
  courierId: string | undefined,
): void => {
  const outboxItems = useOutboxItems();
  const { data: rawJobs } = useQuery({
    queryFn: services.orderService.getInProgressOrders,
    queryKey: [QueryKeys.inProgressOrders],
    enabled: !!courierId,
  });
  // The jobs held in the last list seen, and the notices already cleared in this run.
  const seen = useRef(new Set<string>());
  const cleared = useRef(new Set<string>());

  useEffect(() => {
    // No list yet (or none kept): nothing is known, so nothing is cleared. A refetch that failed keeps its
    // data, which is still the best list there is.
    if (!courierId || rawJobs === undefined) {
      return;
    }
    const jobs = inProgressOrdersAsShown(rawJobs, outboxItems, courierId);
    // A job held again before its restaurant (handed back, then offered and taken again) may be cleared again.
    jobs
      .filter(job => isBeforePickup(job.status))
      .forEach(job => cleared.current.delete(job.id));
    for (const id of passedPickupIds(seen.current, jobs)) {
      if (!cleared.current.has(id)) {
        cleared.current.add(id);
        cancelReadyNotice(id);
      }
    }
    seen.current = new Set(jobs.map(job => job.id));
  }, [courierId, rawJobs, outboxItems]);
};
