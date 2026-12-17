import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Platform, Share } from 'react-native';
import { client } from '@app/services/Client';
import { openStatement } from './statementsApi';

jest.mock('@app/services/Client', () => ({
  client: { get: jest.fn() },
}));
jest.mock('@app/utilities/config', () => ({
  apiUrl: 'https://coop.example/api/courier/v1',
}));

const mockGet = client.get as jest.Mock;
const blob = jest.mocked(ReactNativeBlobUtil);
const mockFetch = jest.fn();

// Spec 0078 (AC-9), decision 46.62: a month leaves the server's list of statements once the co-op no
// longer keeps its hours. The rider may still be looking at an older list, so `openStatement` reads the
// list it asks for anyway (to renew the login) and never downloads a month that is no longer in it.
describe('openStatement: a month no longer kept (spec 0078, AC-9, decision 46.62)', () => {
  const realOs = Platform.OS;
  let share: jest.SpyInstance;

  const serverLists = (months: string[]) =>
    mockGet.mockResolvedValue({ data: { error: null, result: { months } } });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      info: () => ({ status: 200 }),
      path: () => '/cache/statement-2026-10.pdf',
    });
    (blob.config as jest.Mock).mockReturnValue({ fetch: mockFetch });
    (blob.android.actionViewIntent as jest.Mock).mockResolvedValue(undefined);
    share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction' } as any);
    await AsyncStorage.setItem('token', 'rider-token-1');
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      get: () => 'android',
    });
  });

  afterEach(async () => {
    share.mockRestore();
    await AsyncStorage.clear();
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      get: () => realOs,
    });
  });

  it('a month the server no longer lists is never downloaded, and says "notKept"', async () => {
    serverLists(['2026-10', '2026-09']);

    await expect(openStatement('2021-12', 'pdf', 'el')).resolves.toBe(
      'notKept',
    );

    expect(mockGet).toHaveBeenCalledWith('earnings/statements');
    expect(blob.config).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(blob.android.actionViewIntent).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });

  it('an empty list (nothing kept) downloads nothing either', async () => {
    mockGet.mockResolvedValue({ data: { error: null, result: null } });

    await expect(openStatement('2026-10', 'csv', 'en')).resolves.toBe(
      'notKept',
    );
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('a month still listed is downloaded and opened as before, and says "opened"', async () => {
    serverLists(['2026-10', '2026-09']);

    await expect(openStatement('2026-10', 'pdf', 'el')).resolves.toBe('opened');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(blob.android.actionViewIntent).toHaveBeenCalledTimes(1);
  });
});
