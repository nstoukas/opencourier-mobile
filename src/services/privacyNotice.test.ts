import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { client } from '@app/services/Client';
import {
  fetchPublicRiderNotice,
  fetchRiderNotice,
  clearPrivacySeen,
  getSeenPrivacyVersion,
  markPrivacyVersionSeen,
} from './privacyNotice';
import { backendRoot } from '@app/utilities/config';

describe('Riders privacy notice service (spec 0078, AC-22, AC-24, AC-25)', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
  });

  describe('the public page (AC-25, readable without signing in)', () => {
    it('reads <backend root>/privacy/riders in the asked language, with no token and not through the API client', async () => {
      // A token is on the phone; the public read must still not send it.
      await AsyncStorage.setItem('token', 'secret-token');
      const get = jest.spyOn(axios, 'get').mockResolvedValue({
        data: {
          error: null,
          result: { content: '# x', isDraft: false, approvedAt: null },
        },
      });
      const clientGet = jest.spyOn(client, 'get');

      const notice = await fetchPublicRiderNotice('en');

      expect(notice.content).toBe('# x');
      expect(get).toHaveBeenCalledTimes(1);
      const [url, config] = get.mock.calls[0];
      expect(url).toBe(`${backendRoot}/privacy/riders`);
      expect(url).not.toContain('/api/courier/v1');
      expect(config?.params).toEqual({ lang: 'en' });
      expect(JSON.stringify(config?.headers)).not.toMatch(/authorization/i);
      expect(clientGet).not.toHaveBeenCalled();
    });

    it('lets a refusal through as an error, without touching the signed in client', async () => {
      const refusal = Object.assign(new Error('401'), {
        response: { status: 401 },
      });
      jest.spyOn(axios, 'get').mockRejectedValue(refusal);
      const clientGet = jest.spyOn(client, 'get');

      await expect(fetchPublicRiderNotice('el')).rejects.toBe(refusal);
      expect(clientGet).not.toHaveBeenCalled();
    });
  });

  it('reads the signed in notice from config/privacy-notice', async () => {
    const get = jest.spyOn(client, 'get').mockResolvedValue({
      data: {
        result: {
          content: 'c',
          isDraft: false,
          approvedAt: null,
          showVersion: 'v1',
        },
      },
    });
    const notice = await fetchRiderNotice();
    expect(get).toHaveBeenCalledWith('config/privacy-notice');
    expect(notice.showVersion).toBe('v1');
  });

  describe('the seen version stays on the phone (AC-24)', () => {
    it('is null before anything is shown', async () => {
      expect(await getSeenPrivacyVersion()).toBeNull();
    });

    it('is stored under oc_privacy_seen and read back', async () => {
      await markPrivacyVersionSeen('v7');
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBe('v7');
      expect(await getSeenPrivacyVersion()).toBe('v7');
    });

    it('sends nothing to the server when marked seen (no record of who read it)', async () => {
      const post = jest.spyOn(client, 'post');
      const put = jest.spyOn(client, 'put');
      const patch = jest.spyOn(client, 'patch');
      const axiosPost = jest.spyOn(axios, 'post');
      await markPrivacyVersionSeen('v7');
      expect(post).not.toHaveBeenCalled();
      expect(put).not.toHaveBeenCalled();
      expect(patch).not.toHaveBeenCalled();
      expect(axiosPost).not.toHaveBeenCalled();
    });

    it('is cleared at sign out, so the next rider is shown the notice again', async () => {
      await markPrivacyVersionSeen('v7');
      await clearPrivacySeen();
      expect(await AsyncStorage.getItem('oc_privacy_seen')).toBeNull();
      expect(await getSeenPrivacyVersion()).toBeNull();
    });

    it('reads as null, without throwing, when storage fails', async () => {
      jest
        .spyOn(AsyncStorage, 'getItem')
        .mockRejectedValueOnce(new Error('disk'));
      await expect(getSeenPrivacyVersion()).resolves.toBeNull();
    });
  });
});
