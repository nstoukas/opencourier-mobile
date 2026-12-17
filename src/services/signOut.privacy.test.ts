import AsyncStorage from '@react-native-async-storage/async-storage';
import { services } from './service';
import { clearRiderDataOnPhone } from './session';
import { queryClient } from './queryClient';

// Review of spec 0078 slice 4 (operator, 17 Dec): which privacy notice a phone showed is cleared at sign out, in both
// places per rider data is cleared, so a second rider on a shared phone is shown it too.
describe('sign out clears oc_privacy_seen (spec 0078 review)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await AsyncStorage.setItem('oc_privacy_seen', 'v1');
  });

  it('services.logout() removes it', async () => {
    services.logout();
    await new Promise(resolve => setImmediate(resolve));
    expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();
  });

  it('clearRiderDataOnPhone (a session ended by the server, or a new instance build) removes it', async () => {
    const http: any = jest.fn();
    http.defaults = { headers: { common: {} } };
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());

    await clearRiderDataOnPhone(http);

    expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();
  });
});
