import { useQuery } from '@tanstack/react-query';
import { fetchEmergencyContact } from '@app/services/account/accountApi';
import { QueryKeys } from '@app/utilities/queryKeys';

// Spec 0089 (AC-9): the rider's emergency contact, in memory only (it is another person's name and phone).
// Settings is a tab and stays open, so logout drops it by hand; `gcTime: 0` covers every other end.
export const useEmergencyContact = () =>
  useQuery({
    queryKey: [QueryKeys.emergencyContact],
    queryFn: fetchEmergencyContact,
    gcTime: 0,
    // One retry, so a phone with no signal soon says so.
    retry: 1,
  });
