import { useEffect, useSyncExternalStore } from 'react';

// Spec 0084: a cancelled job or one taken away that the rider set aside with Later. The full screen
// card says so here, and Home's notices read it. The card keeps everything else to itself.
export type SetAsideJob = {
  kind: 'job-cancelled' | 'job-taken-away';
  id: string;
  title: string;
  line: string;
  // Brings the full screen card back.
  open: () => void;
};

let jobs: SetAsideJob[] = [];
const listeners = new Set<() => void>();

const setJobs = (next: SetAsideJob[]) => {
  jobs = next;
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// The card reports its job while it is set aside, and null otherwise. The words are listed one by one
// because `job` is a new object on every draw, which would report again each time.
export const useReportSetAsideJob = (job: SetAsideJob | null): void => {
  useEffect(() => {
    if (!job) {
      return;
    }
    setJobs([...jobs.filter(other => other.kind !== job.kind), job]);
    return () => setJobs(jobs.filter(other => other !== job));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.kind, job?.id, job?.title, job?.line]);
};

export const useSetAsideJobs = (): SetAsideJob[] =>
  useSyncExternalStore(subscribe, () => jobs);
