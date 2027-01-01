import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { Query } from '@tanstack/react-query';
import {
  PersistedClient,
  Persister,
} from '@tanstack/react-query-persist-client';
import { QueryKeys } from '@app/utilities/queryKeys';
import { lockedQueryStorage } from './lockedQueryStorage';

// How long the app keeps what it last loaded, so it stays readable with no
// signal, even after the app was closed (spec 0009, AC-1). A constant, not a
// co-op setting: it decides no pay and no assignment.
export const QUERY_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Only these are kept on the phone: the rider, the deliveries in progress, the
// earnings and the dispatch number (row 72: a rider with no data signal can
// still make a call). Offers never are: they end, and an old one must not show.
const KEPT_QUERIES = new Set<string>([
  QueryKeys.user,
  QueryKeys.inProgressOrders,
  // Spec 0042 (AC-13): the Earnings months and delivery details the rider opened.
  QueryKeys.earningsMonth,
  QueryKeys.earningsDelivery,
  QueryKeys.jobContact,
  // A cancelled job's card must survive a restart with no signal (spec 0015, AC-12).
  QueryKeys.cancelledJobs,
  // A taken away job's card too (spec 0070, AC-6).
  QueryKeys.takenAwayJobs,
  // The shift banner and reminders must survive a restart with no signal (spec 0027).
  QueryKeys.shifts,
]);

// Kept whenever it holds data. Not "status is success": a refetch that fails
// with no signal sets the status to error but keeps the data, and that data is
// exactly what must survive the next restart (row 20 review).
export const shouldKeepQuery = (query: Query): boolean =>
  KEPT_QUERIES.has(String(query.queryKey[0])) && query.state.data !== undefined;

// What the last save held, or null when the next one must be written whatever it holds.
let handedOver: string | null = null;

// One line per kept query: which one, when it was last read and how many times. New data always changes it.
const contentsOf = (client: PersistedClient): string =>
  client.clientState.queries
    .map(
      ({ queryHash, state }) =>
        `${queryHash} ${state.dataUpdatedAt} ${state.dataUpdateCount}`,
    )
    .join('\n');

// The library's own saver: at most once a second, so a job accepted just before the app closes is kept.
const savingPersister = createAsyncStoragePersister({
  storage: {
    ...lockedQueryStorage,
    setItem: async (key: string, text: string) => {
      let saved = false;
      try {
        saved = await lockedQueryStorage.setItem(key, text);
      } finally {
        // Skipped or failed: forget it, so the next change of any query tries again.
        if (!saved) {
          handedOver = null;
        }
      }
    },
  },
  key: 'queryCache',
});

// Saves the query cache on the phone, locked, and reads it back when the app starts. React Query calls
// `persistClient` for every event of every query, also for reads that are never kept (an offer, a route), so a
// save starts only when something kept has changed (row 435).
export const queryPersister: Persister = {
  persistClient: client => {
    const contents = contentsOf(client);
    if (contents === handedOver) {
      return;
    }
    handedOver = contents;
    return savingPersister.persistClient(client);
  },
  restoreClient: savingPersister.restoreClient,
  removeClient: () => {
    handedOver = null;
    return savingPersister.removeClient();
  },
};

// What PersistQueryClientProvider needs (App.tsx).
export const persistOptions = {
  persister: queryPersister,
  maxAge: QUERY_CACHE_MAX_AGE_MS,
  dehydrateOptions: { shouldDehydrateQuery: shouldKeepQuery },
};

// Removes the saved copy: at logout and when a session ends, so the next
// rider on this phone never sees another rider's deliveries (AC-11).
export const clearSavedQueries = async (): Promise<void> => {
  try {
    await queryPersister.removeClient();
  } catch (error) {
    console.log('Could not remove the saved query cache', error);
  }
};
