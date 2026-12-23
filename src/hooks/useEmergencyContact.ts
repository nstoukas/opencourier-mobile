import { useQuery } from '@tanstack/react-query';
import { fetchEmergencyContact } from '@app/services/account/accountApi';
import { QueryKeys } from '@app/utilities/queryKeys';

// Spec 0089 (AC-9): the rider's emergency contact, in memory only (it is another person's name and phone).
// `gcTime: 0` forgets it as soon as no screen shows it.
export const useEmergencyContact = () =>
  useQuery({
    queryKey: [QueryKeys.emergencyContact],
    queryFn: fetchEmergencyContact,
    gcTime: 0,
    // One retry, so a phone with no signal soon says so.
    retry: 1,
  });
