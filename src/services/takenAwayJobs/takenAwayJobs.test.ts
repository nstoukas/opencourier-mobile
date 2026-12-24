import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { client } from '@app/services/Client';
import {
  CANCELLED_JOBS_CHANNEL_ID,
  CANCELLED_VIBRATION,
} from '@app/services/cancelledJobs/cancelledJobs';
import {
  acknowledgeTakenAway,
  alertNewTakenAway,
  fetchTakenAwayJobs,
  loadTakenAwayAcknowledged,
  TakenAwayJob,
  takenAwayNeedingAttention,
  takenAwayPayText,
  takenAwayTitle,
} from './takenAwayJobs';

jest.mock('@app/services/Client', () => ({
  client: {
    get: jest.fn(),
  },
}));

const makeJob = (overrides: Partial<TakenAwayJob> = {}): TakenAwayJob => ({
  id: 'evt-taken-1',
  deliveryId: 'cmxjdm95i00cuijayol985ujg',
  orderReference: 'ORD-LONG-REF-12345',
  restaurantName: 'Ouzeri Volos',
  kind: 'REASSIGNED',
  takenAt: '2026-12-12T10:00:00.000Z',
  pickedUp: false,
  payAmount: 450,
  currencyCode: 'EUR',
  ...overrides,
});

describe('takenAwayJobs service (spec 0070, AC-1, AC-2, AC-5, AC-6, AC-9)', () => {
  const originalOS = Platform.OS;

  beforeEach(async () => {
    Platform.OS = 'android';
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  afterEach(async () => {
    Platform.OS = originalOS;
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  describe('fetchTakenAwayJobs', () => {
    it('GETs deliveries/taken-away and unwraps result.data', async () => {
      const jobs = [makeJob()];
      (client.get as jest.Mock).mockResolvedValueOnce({
        data: { error: null, result: { data: jobs } },
      });

      const result = await fetchTakenAwayJobs();

      expect(client.get).toHaveBeenCalledWith('deliveries/taken-away');
      expect(result).toEqual(jobs);
    });

    it('propagates network or HTTP errors so callers can handle them', async () => {
      (client.get as jest.Mock).mockRejectedValueOnce(
        new Error('Network down'),
      );

      await expect(fetchTakenAwayJobs()).rejects.toThrow('Network down');
    });
  });

  describe('takenAwayNeedingAttention (AC-5)', () => {
    it('returns undefined when jobs is undefined or empty', () => {
      expect(takenAwayNeedingAttention(undefined, new Set())).toBeUndefined();
      expect(takenAwayNeedingAttention([], new Set())).toBeUndefined();
    });

    it('returns the newest unacknowledged entry', () => {
      const newest = makeJob({ id: 'evt-2' });
      const older = makeJob({ id: 'evt-1' });

      expect(takenAwayNeedingAttention([newest, older], new Set())).toBe(
        newest,
      );
      expect(
        takenAwayNeedingAttention([newest, older], new Set(['evt-2'])),
      ).toBe(older);
    });

    it('returns undefined when every entry is acknowledged', () => {
      const jobs = [makeJob({ id: 'evt-2' }), makeJob({ id: 'evt-1' })];

      expect(
        takenAwayNeedingAttention(jobs, new Set(['evt-1', 'evt-2'])),
      ).toBeUndefined();
    });

    it('treats two entries for the same deliveryId as distinct by their event id', () => {
      // AC-5: a job taken from the same rider twice has two event ids and shows twice.
      const secondTake = makeJob({ id: 'evt-take-2', deliveryId: 'del-same' });
      const firstTake = makeJob({ id: 'evt-take-1', deliveryId: 'del-same' });

      expect(
        takenAwayNeedingAttention(
          [secondTake, firstTake],
          new Set(['evt-take-2']),
        ),
      ).toBe(firstTake);
    });
  });

  describe('takenAwayTitle (AC-1)', () => {
    it('returns the short English titles for REASSIGNED and DISPATCH_STOP', () => {
      expect(takenAwayTitle({ kind: 'REASSIGNED' })).toBe(
        'Given to another rider',
      );
      expect(takenAwayTitle({ kind: 'DISPATCH_STOP' })).toBe(
        'Dispatch stopped',
      );
    });

    it('returns the short Greek titles for REASSIGNED and DISPATCH_STOP', async () => {
      await i18n.changeLanguage('el');

      expect(takenAwayTitle({ kind: 'REASSIGNED' })).toBe(
        'Δόθηκε σε άλλον διανομέα',
      );
      expect(takenAwayTitle({ kind: 'DISPATCH_STOP' })).toBe('Παύση διανομών');
    });
  });

  describe('takenAwayPayText (AC-2)', () => {
    it('shows the ask dispatch line when payAmount is null (never a zero euro figure)', async () => {
      const english = takenAwayPayText({
        payAmount: null,
        currencyCode: 'EUR',
      });
      expect(english).toBe('Pay: ask dispatch');
      expect(english).not.toContain('0');
      expect(english).not.toContain('€');

      await i18n.changeLanguage('el');
      setAppLocale('el');
      const greek = takenAwayPayText({ payAmount: null, currencyCode: 'EUR' });
      expect(greek).toBe('Αμοιβή: ρωτήστε τον συντονισμό');
      expect(greek).not.toContain('0');
      expect(greek).not.toContain('€');
    });

    it('formats a zero payout plainly as €0.00 in English and 0,00 € in Greek', async () => {
      expect(takenAwayPayText({ payAmount: 0, currencyCode: 'EUR' })).toBe(
        'Pay: €0.00',
      );

      await i18n.changeLanguage('el');
      setAppLocale('el');
      // Intl.NumberFormat in Greek puts a non-breaking space before €.
      expect(takenAwayPayText({ payAmount: 0, currencyCode: 'EUR' })).toMatch(
        /^Αμοιβή: 0,00\s€$/,
      );
    });

    it('formats a non-zero payout matching the exact cents returned by the API', async () => {
      expect(takenAwayPayText({ payAmount: 450, currencyCode: 'EUR' })).toBe(
        'Pay: €4.50',
      );

      await i18n.changeLanguage('el');
      setAppLocale('el');
      expect(takenAwayPayText({ payAmount: 450, currencyCode: 'EUR' })).toMatch(
        /^Αμοιβή: 4,50\s€$/,
      );
    });
  });

  describe('loadTakenAwayAcknowledged and acknowledgeTakenAway (AC-5, AC-6)', () => {
    it('stores acknowledged event ids on the phone and loads them back', async () => {
      const now = 1_700_000_000_000;
      await acknowledgeTakenAway('evt-ack-1', now);

      const stored = await loadTakenAwayAcknowledged(now);
      expect(stored.has('evt-ack-1')).toBe(true);
      // Kept under its own key, separate from cancelledJobsAcknowledged.
      expect(await AsyncStorage.getItem('takenAwayJobsAcknowledged')).toContain(
        'evt-ack-1',
      );
      expect(
        await AsyncStorage.getItem('cancelledJobsAcknowledged'),
      ).toBeNull();
    });

    it('prunes acknowledged ids older than 24 hours while keeping recent ones', async () => {
      const now = 1_700_000_000_000;
      const twentyFiveHoursAgo = now - 25 * 60 * 60 * 1000;
      const twoHoursAgo = now - 2 * 60 * 60 * 1000;

      await AsyncStorage.setItem(
        'takenAwayJobsAcknowledged',
        JSON.stringify({
          'evt-old': twentyFiveHoursAgo,
          'evt-recent': twoHoursAgo,
        }),
      );

      const stored = await loadTakenAwayAcknowledged(now);
      expect(stored.has('evt-recent')).toBe(true);
      expect(stored.has('evt-old')).toBe(false);
    });

    it('returns an empty set safely when storage holds corrupt JSON', async () => {
      await AsyncStorage.setItem('takenAwayJobsAcknowledged', '{ bad json');

      const stored = await loadTakenAwayAcknowledged();
      expect(stored.size).toBe(0);
    });
  });

  describe('alertNewTakenAway (AC-9)', () => {
    it('rings once on the cancelled jobs channel for a new REASSIGNED entry', async () => {
      const job = makeJob({
        id: 'evt-ring-1',
        kind: 'REASSIGNED',
        restaurantName: 'Bakery Alpha',
      });

      const alerted = await alertNewTakenAway([job]);

      expect(alerted).toEqual(['evt-ring-1']);
      expect(notifee.createChannel).toHaveBeenCalledWith({
        id: CANCELLED_JOBS_CHANNEL_ID,
        name: 'Cancelled jobs',
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        sound: 'default',
        vibration: true,
        vibrationPattern: CANCELLED_VIBRATION,
      });
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(notifee.displayNotification).toHaveBeenCalledWith({
        id: 'taken-away-evt-ring-1',
        title: 'Given to another rider',
        body: 'Bakery Alpha',
        android: {
          channelId: CANCELLED_JOBS_CHANNEL_ID,
          smallIcon: 'ic_notification',
          importance: AndroidImportance.HIGH,
          vibrationPattern: CANCELLED_VIBRATION,
          pressAction: { id: 'default' },
        },
      });
    });

    it('does not ring a second time for an already alerted REASSIGNED entry', async () => {
      const job = makeJob({ id: 'evt-dup-1', kind: 'REASSIGNED' });

      expect(await alertNewTakenAway([job])).toEqual(['evt-dup-1']);
      (notifee.displayNotification as jest.Mock).mockClear();
      (notifee.createChannel as jest.Mock).mockClear();

      expect(await alertNewTakenAway([job])).toEqual([]);
      expect(notifee.displayNotification).not.toHaveBeenCalled();
      expect(notifee.createChannel).not.toHaveBeenCalled();
    });

    it('never rings for DISPATCH_STOP entries, and remembers them as alerted', async () => {
      const now = 1_700_000_000_000;
      const stopJob = makeJob({
        id: 'evt-stop-1',
        kind: 'DISPATCH_STOP',
        restaurantName: 'Souvlaki Bar',
      });

      const alerted = await alertNewTakenAway([stopJob], now);

      expect(alerted).toEqual([]);
      expect(notifee.createChannel).not.toHaveBeenCalled();
      expect(notifee.displayNotification).not.toHaveBeenCalled();

      const raw = await AsyncStorage.getItem('takenAwayJobsAlerted');
      expect(JSON.parse(raw!)).toEqual({ 'evt-stop-1': now });
    });

    it('rings only for REASSIGNED in a mixed list while remembering both', async () => {
      const now = 1_700_000_000_000;
      const reassigned = makeJob({
        id: 'evt-mix-r',
        kind: 'REASSIGNED',
        restaurantName: 'Cafe One',
      });
      const stop = makeJob({
        id: 'evt-mix-s',
        kind: 'DISPATCH_STOP',
        restaurantName: 'Cafe Two',
      });

      const alerted = await alertNewTakenAway([reassigned, stop], now);

      expect(alerted).toEqual(['evt-mix-r']);
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(notifee.displayNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'taken-away-evt-mix-r',
          body: 'Cafe One',
        }),
      );
      const raw = await AsyncStorage.getItem('takenAwayJobsAlerted');
      expect(JSON.parse(raw!)).toEqual({
        'evt-mix-r': now,
        'evt-mix-s': now,
      });
    });

    it('escapes HTML in the restaurant name on Android and leaves it plain on iOS', async () => {
      Platform.OS = 'android';
      await alertNewTakenAway([
        makeJob({
          id: 'evt-html-a',
          kind: 'REASSIGNED',
          restaurantName: '<b>Grill</b> & Co',
        }),
      ]);

      expect(notifee.displayNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'taken-away-evt-html-a',
          body: '&lt;b&gt;Grill&lt;/b&gt; &amp; Co',
        }),
      );

      (notifee.displayNotification as jest.Mock).mockClear();
      Platform.OS = 'ios';
      await alertNewTakenAway([
        makeJob({
          id: 'evt-html-i',
          kind: 'REASSIGNED',
          restaurantName: '<b>Grill</b> & Co',
        }),
      ]);

      expect(notifee.displayNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'taken-away-evt-html-i',
          body: '<b>Grill</b> & Co',
        }),
      );
    });

    it('prunes alerted ids older than 24 hours and recovers from corrupt storage', async () => {
      const now = 1_700_000_000_000;
      const expired = now - 25 * 60 * 60 * 1000;

      await AsyncStorage.setItem(
        'takenAwayJobsAlerted',
        JSON.stringify({ 'evt-old': expired }),
      );
      await alertNewTakenAway([makeJob({ id: 'evt-new' })], now);

      const saved = JSON.parse(
        (await AsyncStorage.getItem('takenAwayJobsAlerted'))!,
      );
      expect(saved['evt-new']).toBe(now);
      expect(saved['evt-old']).toBeUndefined();

      // Corrupt storage still alerts rather than staying silent.
      await AsyncStorage.setItem('takenAwayJobsAlerted', 'NOT_JSON');
      const recovered = await alertNewTakenAway(
        [makeJob({ id: 'evt-recover' })],
        now,
      );
      expect(recovered).toEqual(['evt-recover']);
    });
  });
});
