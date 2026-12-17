import i18n from 'i18next';
import { QueryObserver } from '@tanstack/react-query';
import { client } from '@app/services/Client';
import { queryClient } from '@app/services/queryClient';
import { QueryKeys } from '@app/utilities/queryKeys';
import { chooseLanguage, currentLanguage } from './appLanguage';
import { putCourierLanguage, sendLanguageToServer } from './languageApi';

describe('languageApi (spec 0054 AC-1, decision 47.34)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');
  });

  describe('putCourierLanguage', () => {
    it('sends PUT courier/language with { language }', async () => {
      const putSpy = jest.spyOn(client, 'put').mockResolvedValueOnce({} as any);

      await putCourierLanguage('el');

      expect(putSpy).toHaveBeenCalledTimes(1);
      expect(putSpy).toHaveBeenCalledWith('courier/language', {
        language: 'el',
      });
    });

    it('propagates rejection when network fails', async () => {
      jest
        .spyOn(client, 'put')
        .mockRejectedValueOnce(new Error('Network disconnected'));

      await expect(putCourierLanguage('en')).rejects.toThrow(
        'Network disconnected',
      );
    });
  });

  describe('sendLanguageToServer', () => {
    it('sends currentLanguage() to server without throwing on rejection when Greek is chosen', async () => {
      await chooseLanguage('el');
      expect(currentLanguage()).toBe('el');

      const putSpy = jest
        .spyOn(client, 'put')
        .mockRejectedValueOnce(new Error('Failed silently'));
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      // Must not throw
      expect(() => sendLanguageToServer()).not.toThrow();

      // Verify put called with current language (el)
      expect(putSpy).toHaveBeenCalledWith('courier/language', {
        language: 'el',
      });

      consoleSpy.mockRestore();
    });

    it('sends English ("en") to server when English is chosen (catches hardcoded "el")', async () => {
      await chooseLanguage('en');
      expect(currentLanguage()).toBe('en');

      const putSpy = jest.spyOn(client, 'put').mockResolvedValueOnce({} as any);

      sendLanguageToServer();

      // Verify put called with current language (en)
      expect(putSpy).toHaveBeenCalledWith('courier/language', {
        language: 'en',
      });
    });
  });

  // Row 284: what the server words in the rider's language is asked for again, once the server has it.
  describe('asking again for what the server worded (row 284)', () => {
    // Two months and two deliveries: every one held is old, not only the first.
    const HELD = [
      [QueryKeys.newOrders],
      [QueryKeys.inProgressOrders],
      [QueryKeys.earningsMonth, '2026-11'],
      [QueryKeys.earningsMonth, '2026-12'],
      [QueryKeys.earningsDelivery, 'delivery-1'],
      [QueryKeys.earningsDelivery, 'delivery-2'],
      // The one time privacy notice is worded by the server in the rider's language (review of spec 0078 slice 4).
      [QueryKeys.riderPrivacyNotice],
    ];
    let stopWatching: Array<() => void> = [];
    // How many times each answer was asked for, by its key.
    let asked: Record<string, number> = {};

    const timesEach = (times: number) =>
      Object.fromEntries(HELD.map(key => [key.join(' '), times]));
    // Lets every promise already settled run its next steps.
    const settle = () => new Promise(resolve => setImmediate(resolve));

    beforeEach(async () => {
      asked = {};
      // A QueryObserver is what a screen's `useQuery` uses: while it watches, the answer is on screen.
      stopWatching = HELD.map(key =>
        new QueryObserver(queryClient, {
          queryKey: key,
          queryFn: async () => {
            const name = key.join(' ');
            asked[name] = (asked[name] ?? 0) + 1;
            return asked[name];
          },
        }).subscribe(() => {}),
      );
      await settle();
      expect(asked).toEqual(timesEach(1));
    });

    afterEach(() => {
      stopWatching.forEach(stop => stop());
      queryClient.clear();
      jest.restoreAllMocks();
    });

    it('asks again for offers, jobs, the privacy notice and both earnings answers after the server accepts, and not before', async () => {
      let serverAccepts: (answer: any) => void = () => {};
      jest.spyOn(client, 'put').mockImplementationOnce(
        () =>
          new Promise(resolve => {
            serverAccepts = resolve;
          }) as any,
      );

      const sending = putCourierLanguage('el');
      await settle();
      // The server still words things in the old language: asking now would bring the old words back.
      expect(asked).toEqual(timesEach(1));

      serverAccepts({});
      await sending;
      await settle();
      expect(asked).toEqual(timesEach(2));
    });

    it('a failed send asks for nothing, and sending again works', async () => {
      jest
        .spyOn(client, 'put')
        .mockRejectedValueOnce(new Error('Network disconnected'))
        .mockResolvedValueOnce({} as any);

      await expect(putCourierLanguage('el')).rejects.toThrow(
        'Network disconnected',
      );
      await settle();
      expect(asked).toEqual(timesEach(1));

      await putCourierLanguage('el');
      await settle();
      expect(asked).toEqual(timesEach(2));
    });

    it('a list that can not be read again does not turn a sent language into a failed one', async () => {
      jest.spyOn(client, 'put').mockResolvedValueOnce({} as any);
      const stop = new QueryObserver(queryClient, {
        queryKey: [QueryKeys.earningsMonth, '2026-10'],
        queryFn: () => Promise.reject(new Error('No answer')),
        retry: false,
      }).subscribe(() => {});
      stopWatching.push(stop);
      await settle();

      await expect(putCourierLanguage('el')).resolves.toBeUndefined();
    });

    it('the send after a login asks again too', async () => {
      jest.spyOn(client, 'put').mockResolvedValueOnce({} as any);

      sendLanguageToServer();
      await settle();

      expect(asked).toEqual(timesEach(2));
    });
  });
});
