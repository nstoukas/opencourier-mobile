import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearRiderDataOnPhone, endExpiredSession } from './session';
import { queryClient } from './queryClient';
import { shouldKeepQuery } from './queryPersistence';
import { QueryKeys } from '@app/utilities/queryKeys';

jest.mock('./complaintNotice', () => ({
  clearComplaintNotice: jest.fn(),
}));

jest.mock('./complaintPhotoFiles', () => ({
  clearPickedPhotoFiles: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('./reviewNotice', () => ({
  clearReviewNotice: jest.fn(),
}));

jest.mock('./reviewSeen', () => ({
  clearReviewSeen: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('./chat/chatNotice', () => ({
  clearChatNotice: jest.fn(),
}));

jest.mock('./chat/chatSeen', () => ({
  clearChatSeen: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('./chat/chatOutgoing', () => ({
  clearChatOutgoing: jest.fn(),
}));

jest.mock('./statements/statementsApi', () => ({
  clearStatementFiles: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0089 (AC-9): another person's name and phone is never saved on the phone, and goes with the rider.
describe('the emergency contact in the cache (spec 0089, AC-9)', () => {
  const contact = { name: 'Maria Rider', phone: '+306922222222' };
  const http = () => {
    const client = jest.fn() as any;
    client.defaults = { headers: { common: {} } };
    return client;
  };
  const cached = () =>
    queryClient
      .getQueryCache()
      .find({ queryKey: [QueryKeys.emergencyContact] });

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    queryClient.setQueryData([QueryKeys.emergencyContact], contact);
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('is not one of the queries saved on the phone', () => {
    expect(cached()?.state.data).toEqual(contact);
    expect(shouldKeepQuery(cached()!)).toBe(false);
  });

  it('is removed when the rider data is cleared from the phone', async () => {
    await clearRiderDataOnPhone(http());
    expect(cached()).toBeUndefined();
  });

  it('is removed when the session ends by itself', async () => {
    await endExpiredSession(http());
    expect(cached()).toBeUndefined();
  });
});
