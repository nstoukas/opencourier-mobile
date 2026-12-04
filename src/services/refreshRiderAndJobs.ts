import type { QueryClient } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';

// The rider's jobs first, then the rider (row 68, AC-9; spec 0066). The server may change a rider's status together with
// their jobs (a Last call rider set Offline on accepting): read the other way round, an Offline rider whose new job had
// not arrived yet would stop tracking for a moment, and Android may refuse the restart in the background.
export const refreshJobsThenRider = async (
  queryClient: QueryClient,
): Promise<void> => {
  await queryClient.invalidateQueries({
    queryKey: [QueryKeys.inProgressOrders],
  });
  await queryClient.invalidateQueries({ queryKey: [QueryKeys.user] });
};
