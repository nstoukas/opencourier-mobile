import notifee, {
  AndroidImportance,
  AndroidStyle,
  AndroidVisibility,
} from '@notifee/react-native';
import { Platform } from 'react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import {
  ALERT_GRACE_AFTER_DEADLINE_MS,
  cancelAllOfferAlerts,
  cancelEndedOfferAlert,
  cancelOfferAlert,
  displayedOfferAlerts,
  ensureOfferChannels,
  isOfferAlertDisplayed,
  offerAlertLineList,
  offerAlertLines,
  offerSummary,
  OFFERS_CHANNEL_ID,
  OFFERS_INSISTENT_CHANNEL_ID,
  OFFERS_CALM_CHANNEL_ID,
  showOfferAlert,
} from './offerAlert';
import { OfferAlertData, parseOfferMessage } from './offerMessage';

describe('offerAlert (spec 0003, AC-3, AC-6, AC-7, Decisions 58.13, 58.15)', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'android';
  });

  afterAll(() => {
    Platform.OS = originalOS;
  });

  const baseOffer: OfferAlertData = {
    deliveryId: 'del-alert-1',
    offeredAt: '2026-10-26T10:00:00.000Z',
    msLeftAtSend: 30000,
    payTotal: 550, // €5.50
    currencyCode: 'EUR',
    restaurantName: 'Pizza Roma',
    dropoffArea: 'Iasonos',
    trip: { toPickupMetres: 1834, toDropoffMetres: 1012, minutes: 6 },
    insistent: false,
  };

  it('creates channels for offers (normal), offers-insistent (longer vibration), offers-calm (short buzz), and notices (silent)', async () => {
    await ensureOfferChannels();

    expect(notifee.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: OFFERS_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        sound: 'offer_ring',
        vibration: true,
      }),
    );

    expect(notifee.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: OFFERS_INSISTENT_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        sound: 'offer_ring',
        vibration: true,
        vibrationPattern: [300, 800, 300, 800, 300, 800, 300, 1500],
      }),
    );

    expect(notifee.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: OFFERS_CALM_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        vibration: true,
        vibrationPattern: [200, 300],
      }),
    );

    expect(notifee.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'offer-notices',
        importance: AndroidImportance.HIGH,
        vibration: false,
      }),
    );
  });

  it('AC-3: posts a notification with id=deliveryId, PUBLIC visibility, loopSound, ongoing, fullScreenAction, and actions', async () => {
    const receivedAt = 100000;
    jest.spyOn(Date, 'now').mockReturnValue(100000);

    await showOfferAlert(baseOffer, receivedAt, 'full-screen');

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'del-alert-1',
        title: expect.stringContaining('€5.50'),
        body: expect.stringContaining('Pizza Roma to Iasonos'),
        android: expect.objectContaining({
          channelId: OFFERS_CHANNEL_ID,
          importance: AndroidImportance.HIGH,
          visibility: AndroidVisibility.PUBLIC,
          loopSound: true,
          ongoing: true,
          autoCancel: false,
          lightUpScreen: true,
          fullScreenAction: {
            id: 'open-offer',
            launchActivity: 'com.opendeli.OfferAlertActivity',
          },
          pressAction: {
            id: 'open-offer',
            launchActivity: 'com.opendeli.OfferAlertActivity',
          },
          actions: [
            {
              title: 'Accept',
              pressAction: { id: 'accept' },
            },
            {
              title: 'Decline',
              pressAction: { id: 'decline' },
            },
          ],
        }),
      }),
    );
  });

  it('AC-3 and AC-6 local stop: sets chronometer countdown to deadline and timeoutAfter to deadline plus 5s', async () => {
    // Decision 58.11 / spec: local stop grace period must be literal 5000 ms (5s)
    expect(ALERT_GRACE_AFTER_DEADLINE_MS).toBe(5000);

    const receivedAt = 100000;
    const now = 100000;
    jest.spyOn(Date, 'now').mockReturnValue(now);

    const offerWithDeadline: OfferAlertData = {
      ...baseOffer,
      msLeftAtSend: 20000, // 20s left
    };

    await showOfferAlert(offerWithDeadline, receivedAt, 'full-screen');

    const expectedDeadline = 120000; // receivedAt (100000) + 20000
    const expectedStopAfter = 25000; // deadline (120000) + literal 5000 - now (100000)

    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'del-alert-1',
        android: expect.objectContaining({
          showChronometer: true,
          chronometerDirection: 'down',
          timestamp: expectedDeadline,
          timeoutAfter: expectedStopAfter,
        }),
      }),
    );
  });

  it('posts no chronometer or timeoutAfter when offer has no deadline (expiry off)', async () => {
    const offerNoDeadline: OfferAlertData = {
      ...baseOffer,
      msLeftAtSend: null,
    };

    await showOfferAlert(offerNoDeadline, Date.now(), 'full-screen');

    const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
    expect(call.android.showChronometer).toBeUndefined();
    expect(call.android.chronometerDirection).toBeUndefined();
    expect(call.android.timestamp).toBeUndefined();
    expect(call.android.timeoutAfter).toBeUndefined();
  });

  it('drops notification immediately if deadline plus 5s grace has already passed at display time', async () => {
    const receivedAt = 100000;
    // Current time is 30s past receivedAt, while msLeft was only 20s (so 20s + 5s = 25s, already passed)
    jest.spyOn(Date, 'now').mockReturnValue(130000);

    const staleOffer: OfferAlertData = {
      ...baseOffer,
      msLeftAtSend: 20000,
    };

    await showOfferAlert(staleOffer, receivedAt, 'full-screen');

    expect(notifee.displayNotification).not.toHaveBeenCalled();
  });

  it('AC-7: uses channel offers normally, offers-insistent when message has insistent true', async () => {
    // Normal offer
    await showOfferAlert(
      { ...baseOffer, insistent: false },
      Date.now(),
      'heads-up',
    );
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        android: expect.objectContaining({
          channelId: OFFERS_CHANNEL_ID,
        }),
      }),
    );

    (notifee.displayNotification as jest.Mock).mockClear();

    // Insistent re-send (2 minutes re-send from backend)
    await showOfferAlert(
      { ...baseOffer, insistent: true },
      Date.now(),
      'heads-up',
    );
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        android: expect.objectContaining({
          channelId: OFFERS_INSISTENT_CHANNEL_ID,
        }),
      }),
    );
  });

  it('AC-12: heads-up style omits fullScreenAction', async () => {
    await showOfferAlert(baseOffer, Date.now(), 'heads-up');

    const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
    expect(call.android.fullScreenAction).toBeUndefined();
    expect(call.android.pressAction).toEqual({
      id: 'open-offer',
      launchActivity: 'com.opendeli.OfferAlertActivity',
    });
  });

  it('cancelOfferAlert calls notifee.cancelNotification', async () => {
    await cancelOfferAlert('del-to-cancel');
    expect(notifee.cancelNotification).toHaveBeenCalledWith('del-to-cancel');
  });

  describe('cancelEndedOfferAlert (Rows 154 and 155 review)', () => {
    it('cancels the alert unconditionally when offeredAt is null (older server)', async () => {
      await cancelEndedOfferAlert('del-legacy', null);
      expect(notifee.cancelNotification).toHaveBeenCalledWith('del-legacy');
    });

    it('cancels the alert when displayed alert has matching offeredAt', async () => {
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
        {
          id: 'del-match',
          notification: {
            id: 'del-match',
            android: { channelId: OFFERS_CHANNEL_ID },
            data: {
              kind: 'offer-alert',
              deliveryId: 'del-match',
              offeredAt: '2026-11-24T18:00:00.000Z',
            },
          },
        },
      ]);

      await cancelEndedOfferAlert('del-match', '2026-11-24T18:00:00.000Z');
      expect(notifee.cancelNotification).toHaveBeenCalledWith('del-match');
    });

    it('keeps (does NOT cancel) the alert when displayed alert has a DIFFERENT offeredAt', async () => {
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
        {
          id: 'del-diff',
          notification: {
            id: 'del-diff',
            android: { channelId: OFFERS_CHANNEL_ID },
            data: {
              kind: 'offer-alert',
              deliveryId: 'del-diff',
              offeredAt: '2026-11-24T18:05:00.000Z', // newer offer
            },
          },
        },
      ]);

      await cancelEndedOfferAlert('del-diff', '2026-11-24T18:00:00.000Z'); // older offer ended
      expect(notifee.cancelNotification).not.toHaveBeenCalledWith('del-diff');
    });

    it('cancels the alert when displayed alert has no offeredAt stored in data', async () => {
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
        {
          id: 'del-no-time',
          notification: {
            id: 'del-no-time',
            android: { channelId: OFFERS_CHANNEL_ID },
            data: {
              kind: 'offer-alert',
              deliveryId: 'del-no-time',
            },
          },
        },
      ]);

      await cancelEndedOfferAlert('del-no-time', '2026-11-24T18:00:00.000Z');
      expect(notifee.cancelNotification).toHaveBeenCalledWith('del-no-time');
    });

    it('cancels the alert when no displayed alert is found for the delivery', async () => {
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([]);

      await cancelEndedOfferAlert('del-not-found', '2026-11-24T18:00:00.000Z');
      expect(notifee.cancelNotification).toHaveBeenCalledWith('del-not-found');
    });
  });

  it('displayedOfferAlerts filters for notifications on all offer channels (including calm channel) and cancelAllOfferAlerts cancels each', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      {
        id: 'del-1',
        notification: {
          id: 'del-1',
          android: { channelId: OFFERS_CHANNEL_ID },
          data: { kind: 'offer-alert', deliveryId: 'del-1' },
        },
      },
      {
        id: 'del-2',
        notification: {
          id: 'del-2',
          android: { channelId: OFFERS_INSISTENT_CHANNEL_ID },
          data: { kind: 'offer-alert', deliveryId: 'del-2' },
        },
      },
      {
        id: 'del-calm',
        notification: {
          id: 'del-calm',
          android: { channelId: OFFERS_CALM_CHANNEL_ID },
          data: { kind: 'offer-alert', deliveryId: 'del-calm' },
        },
      },
      {
        id: 'other-notif',
        notification: {
          id: 'other-notif',
          android: { channelId: 'general' },
          data: {},
        },
      },
    ]);

    const active = await displayedOfferAlerts();
    // All 3 offer channels are included; unrelated channels are filtered out
    expect(active).toHaveLength(3);
    expect(active.map(a => a.notificationId)).toEqual([
      'del-1',
      'del-2',
      'del-calm',
    ]);

    // isOfferAlertDisplayed detects alerts on normal, insistent, and calm channels
    expect(await isOfferAlertDisplayed('del-calm')).toBe(true);
    expect(await isOfferAlertDisplayed('other-notif')).toBe(false);

    // cancelAllOfferAlerts (runs on logout) cancels all 3, including calm add-on alert
    await cancelAllOfferAlerts();
    expect(notifee.cancelNotification).toHaveBeenCalledWith('del-1');
    expect(notifee.cancelNotification).toHaveBeenCalledWith('del-2');
    expect(notifee.cancelNotification).toHaveBeenCalledWith('del-calm');
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('other-notif');
  });
  // Row 100 (decision 100.2, spec 0019 AC-3): the alert words the trip like
  // the offer card, in the card's order: the two km, the minutes, then where
  // from and where to. Unknown figures are left out, as on the card.
  describe('the alert says what the card says (row 100)', () => {
    const DISTANCES = '1.8 km to the restaurant · 1.0 km to the customer';
    const MINUTES = 'About 6 min';
    const PLACE = 'Pizza Roma to Iasonos';
    const noTrip = {
      toPickupMetres: null,
      toDropoffMetres: null,
      minutes: null,
    };

    it('offerAlertLines: all figures known gives the card lines', () => {
      expect(offerAlertLines(baseOffer)).toEqual({
        weather: '',
        distances: DISTANCES,
        minutes: MINUTES,
        leg: '',
        place: PLACE,
      });
    });

    it('offerSummary: all figures known, in the card order', () => {
      expect(offerSummary(baseOffer)).toBe(
        `${DISTANCES} · ${MINUTES} · ${PLACE}`,
      );
    });

    it('routing down (all null): only the restaurant and the area', () => {
      const offer = { ...baseOffer, trip: noTrip };
      expect(offerAlertLines(offer)).toEqual({
        weather: '',
        distances: '',
        minutes: '',
        leg: '',
        place: PLACE,
      });
      expect(offerSummary(offer)).toBe(PLACE);
    });

    it('one leg unknown: only the known leg, and no minutes when minutes is null', () => {
      const pickupOnly = {
        ...baseOffer,
        trip: { toPickupMetres: 1834, toDropoffMetres: null, minutes: null },
      };
      expect(offerAlertLines(pickupOnly)).toEqual({
        weather: '',
        distances: '1.8 km to the restaurant',
        minutes: '',
        leg: '',
        place: PLACE,
      });
      expect(offerSummary(pickupOnly)).toBe(
        `1.8 km to the restaurant · ${PLACE}`,
      );

      const dropoffOnly = {
        ...baseOffer,
        trip: { toPickupMetres: null, toDropoffMetres: 1012, minutes: 6 },
      };
      expect(offerAlertLines(dropoffOnly)).toEqual({
        weather: '',
        distances: '1.0 km to the customer',
        minutes: MINUTES,
        leg: '',
        place: PLACE,
      });
      expect(offerSummary(dropoffOnly)).toBe(
        `1.0 km to the customer · ${MINUTES} · ${PLACE}`,
      );
    });

    it('minutes known, both legs unknown: minutes then the place', () => {
      const offer = {
        ...baseOffer,
        trip: { toPickupMetres: null, toDropoffMetres: null, minutes: 6 },
      };
      expect(offerSummary(offer)).toBe(`${MINUTES} · ${PLACE}`);
    });

    it('an empty area gives the restaurant alone', () => {
      expect(offerAlertLines({ ...baseOffer, dropoffArea: '' }).place).toBe(
        'Pizza Roma',
      );
      expect(
        offerSummary({ ...baseOffer, dropoffArea: '', trip: noTrip }),
      ).toBe('Pizza Roma');
      expect(offerSummary({ ...baseOffer, dropoffArea: '' })).toBe(
        `${DISTANCES} · ${MINUTES} · Pizza Roma`,
      );
    });

    // Row 10 (spec 0046, AC-7): the alert shows "Leg 1 of 2" in the card's order.
    it('offerAlertLines and summary with legNumber and legCount shows Leg 1 of 2', () => {
      const legOffer = {
        ...baseOffer,
        legNumber: 1,
        legCount: 2,
      };
      expect(offerAlertLines(legOffer)).toEqual({
        weather: '',
        distances: DISTANCES,
        minutes: MINUTES,
        leg: 'Leg 1 of 2',
        place: PLACE,
      });
      expect(offerAlertLineList(legOffer)).toEqual([
        DISTANCES,
        MINUTES,
        'Leg 1 of 2',
        PLACE,
      ]);
      expect(offerSummary(legOffer)).toBe(
        `${DISTANCES} · ${MINUTES} · Leg 1 of 2 · ${PLACE}`,
      );
    });

    it('single delivery (null or missing leg): no leg line in list or summary', () => {
      const singleOffer = {
        ...baseOffer,
        legNumber: null,
        legCount: null,
      };
      expect(offerAlertLines(singleOffer).leg).toBe('');
      expect(offerAlertLineList(singleOffer)).toEqual([
        DISTANCES,
        MINUTES,
        PLACE,
      ]);
      expect(offerSummary(singleOffer)).toBe(
        `${DISTANCES} · ${MINUTES} · ${PLACE}`,
      );
    });

    it('showOfferAlert for a multi-leg offer includes Leg 1 of 2 in body and expanded text', async () => {
      const legOffer = {
        ...baseOffer,
        legNumber: 1,
        legCount: 2,
      };
      await showOfferAlert(legOffer, Date.now(), 'full-screen');

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.title).toBe('New offer: €5.50');
      expect(call.body).toBe(
        `${DISTANCES} · ${MINUTES} · Leg 1 of 2 · ${PLACE}`,
      );
      expect(call.android.style.text).toBe(
        `${DISTANCES}<br>${MINUTES}<br>Leg 1 of 2<br>${PLACE}`,
      );
    });

    it('shows no €/km, items or customer name', () => {
      const summary = offerSummary(baseOffer);
      expect(summary).not.toMatch(/\/\s*km/);
      expect(summary).not.toContain('€');
      expect(summary).not.toMatch(/item/i);
      expect(summary).not.toMatch(/customer name/i);
    });

    it('showOfferAlert: the body is the card lines in order, the title carries the total', async () => {
      await showOfferAlert(baseOffer, Date.now(), 'full-screen');

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.title).toBe('New offer: €5.50');
      expect(call.body).toBe(`${DISTANCES} · ${MINUTES} · ${PLACE}`);
    });

    it('showOfferAlert with routing down: the body is the restaurant and area only', async () => {
      await showOfferAlert(
        { ...baseOffer, trip: noTrip },
        Date.now(),
        'heads-up',
      );

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.title).toBe('New offer: €5.50');
      expect(call.body).toBe(PLACE);
    });

    it("a push with the quote's distanceKm never shows it, with or without the trip", async () => {
      const push = {
        type: 'NEW_DELIVERY_OFFER',
        deliveryId: 'del-legacy-km',
        offeredAt: '2026-10-26T10:00:00.000Z',
        offerExpiresAt: '',
        serverNow: '',
        payTotal: '550',
        currencyCode: 'EUR',
        restaurantName: 'Pizza Roma',
        dropoffArea: 'Iasonos',
        distanceKm: '3.7',
        insistent: '0',
      };

      for (const trip of [
        { toPickupMetres: '', toDropoffMetres: '', minutes: '' },
        { toPickupMetres: '1834', toDropoffMetres: '1012', minutes: '6' },
      ]) {
        (notifee.displayNotification as jest.Mock).mockClear();
        const parsed = parseOfferMessage({ ...push, ...trip });
        if (parsed?.kind !== 'offer') {
          throw new Error('not an offer');
        }
        await showOfferAlert(parsed.offer, Date.now(), 'full-screen');

        const call = (notifee.displayNotification as jest.Mock).mock
          .calls[0][0];
        const shown = `${call.title} ${call.body}`;
        expect(shown).not.toContain('3.7');
        expect(shown).not.toContain('3700');
        expect(JSON.stringify(call.data)).not.toContain('3.7');
        expect(call.body).toBe(
          trip.minutes === '' ? PLACE : `${DISTANCES} · ${MINUTES} · ${PLACE}`,
        );
      }
    });

    it('keeps the area alone and never puts a street into a lock screen notification or full screen alert data (spec 0083, AC-9)', async () => {
      const parsed = parseOfferMessage({
        type: 'NEW_DELIVERY_OFFER',
        deliveryId: 'del-ac9-1',
        offeredAt: '2026-12-22T10:00:00.000Z',
        offerExpiresAt: '',
        serverNow: '',
        payTotal: '550',
        currencyCode: 'EUR',
        restaurantName: 'Pizza Roma',
        dropoffArea: 'Κέντρο',
        street: 'Κωνσταντά',
        dropoffStreet: 'Κωνσταντά 112',
        houseNumber: '112',
        toPickupMetres: '1834',
        toDropoffMetres: '1012',
        minutes: '6',
        insistent: '0',
      });
      if (parsed?.kind !== 'offer') {
        throw new Error('expected offer message');
      }

      await showOfferAlert(parsed.offer, Date.now(), 'full-screen');

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.body).toContain('Pizza Roma to Κέντρο');
      expect(call.android.style.text).toContain('Pizza Roma to Κέντρο');
      const serialized = JSON.stringify(call);
      expect(serialized).not.toContain('Κωνσταντά');
      expect(serialized).not.toContain('112');
    });

    // Row 100 review: one ordered list of the alert's lines, read by the
    // notification body, the expanded notification and the full screen.
    describe('offerAlertLineList, the one source of the order', () => {
      const trips = [
        { toPickupMetres: 1834, toDropoffMetres: 1012, minutes: 6 },
        { toPickupMetres: 1834, toDropoffMetres: null, minutes: null },
        { toPickupMetres: null, toDropoffMetres: 1012, minutes: 6 },
        { toPickupMetres: null, toDropoffMetres: null, minutes: 6 },
        noTrip,
      ];

      it('lists the known lines in the card order, unknown ones left out', () => {
        expect(offerAlertLineList(baseOffer)).toEqual([
          DISTANCES,
          MINUTES,
          PLACE,
        ]);
        expect(
          offerAlertLineList({
            ...baseOffer,
            trip: {
              toPickupMetres: 1834,
              toDropoffMetres: null,
              minutes: null,
            },
          }),
        ).toEqual(['1.8 km to the restaurant', PLACE]);
        expect(offerAlertLineList({ ...baseOffer, trip: noTrip })).toEqual([
          PLACE,
        ]);
      });

      it.each(trips)(
        'offerSummary is offerAlertLineList joined with " · " (%o)',
        trip => {
          for (const dropoffArea of ['Iasonos', '']) {
            const offer = { ...baseOffer, trip, dropoffArea };
            expect(offerSummary(offer)).toBe(
              offerAlertLineList(offer).join(' · '),
            );
          }
        },
      );
    });

    // Row 100 review: a collapsed notification cuts its one line body, so the
    // expanded one (Android BIGTEXT) shows each line on its own row. notifee
    // reads Android notification text as HTML: rows are split by <br>, and a
    // restaurant's name must not be able to add markup.
    describe('the expanded notification on Android (BIGTEXT, HTML)', () => {
      const escaped = (line: string) =>
        line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const shownWith = async (offer: OfferAlertData) => {
        (notifee.displayNotification as jest.Mock).mockClear();
        await showOfferAlert(offer, Date.now(), 'full-screen');
        expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
        return (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      };

      it('all figures known: BIGTEXT with the three lines joined by <br>, in the card order', async () => {
        const call = await shownWith(baseOffer);

        expect(call.android.style).toEqual({
          type: AndroidStyle.BIGTEXT,
          text: `${DISTANCES}<br>${MINUTES}<br>${PLACE}`,
        });
        expect(call.android.style.text).not.toContain('\n');
      });

      it('unknown lines are left out of the expanded text', async () => {
        const pickupOnly = await shownWith({
          ...baseOffer,
          trip: { toPickupMetres: 1834, toDropoffMetres: null, minutes: null },
        });
        expect(pickupOnly.android.style.text).toBe(
          `1.8 km to the restaurant<br>${PLACE}`,
        );

        const minutesOnly = await shownWith({
          ...baseOffer,
          trip: { toPickupMetres: null, toDropoffMetres: null, minutes: 6 },
        });
        expect(minutesOnly.android.style.text).toBe(`${MINUTES}<br>${PLACE}`);
      });

      it('routing down: the expanded text is the place line only', async () => {
        const call = await shownWith({ ...baseOffer, trip: noTrip });

        expect(call.android.style.type).toBe(AndroidStyle.BIGTEXT);
        expect(call.android.style.text).toBe(PLACE);
      });

      it('each line is HTML escaped (&, <, >), so a name cannot add markup', async () => {
        const offer = {
          ...baseOffer,
          restaurantName: '<b>Bold</b> & Co',
          dropoffArea: 'A>B',
        };
        const call = await shownWith(offer);

        expect(call.android.style.text).toBe(
          `${DISTANCES}<br>${MINUTES}<br>&lt;b&gt;Bold&lt;/b&gt; &amp; Co to A&gt;B`,
        );
        expect(call.android.style.text).toBe(
          offerAlertLineList(offer).map(escaped).join('<br>'),
        );
        expect(call.android.style.text).not.toContain('<b>');
      });

      it('the one line body is the summary, HTML escaped', async () => {
        const offer = {
          ...baseOffer,
          restaurantName: '<b>Bold</b> & Co',
        };
        const call = await shownWith(offer);

        expect(call.body).toBe(
          `${DISTANCES} · ${MINUTES} · &lt;b&gt;Bold&lt;/b&gt; &amp; Co to Iasonos`,
        );
        expect(call.body).toBe(escaped(offerSummary(offer)));
        expect(call.body).not.toContain('<b>');
      });

      it('a name with no markup is sent unchanged', async () => {
        const call = await shownWith(baseOffer);

        expect(call.body).toBe(`${DISTANCES} · ${MINUTES} · ${PLACE}`);
      });
    });

    describe('on iOS the body is plain text', () => {
      beforeEach(() => {
        Platform.OS = 'ios';
      });

      it('the body is the plain summary, not escaped', async () => {
        const offer = {
          ...baseOffer,
          restaurantName: '<b>Bold</b> & Co',
        };
        await showOfferAlert(offer, Date.now(), 'full-screen');

        const call = (notifee.displayNotification as jest.Mock).mock
          .calls[0][0];
        expect(call.body).toBe(
          `${DISTANCES} · ${MINUTES} · <b>Bold</b> & Co to Iasonos`,
        );
        expect(call.body).toBe(offerSummary(offer));
        expect(call.body).not.toContain('&lt;');
        expect(call.body).not.toContain('&amp;');
      });
    });
  });

  describe('stacked offer alert (spec 0048, cross check 11, AC-8)', () => {
    const stackOffer: OfferAlertData = {
      ...baseOffer,
      partnerDeliveryId: 'del-partner-999',
    };

    it('names no pay, has title "Two orders together", body "Open the app...", and no actions', async () => {
      await showOfferAlert(stackOffer, Date.now(), 'full-screen');

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];

      expect(call.title).toBe('Two orders together');
      expect(call.title).not.toContain('€');
      expect(call.body).toBe('Open the app to see both orders and their stops');
      expect(call.android.actions).toEqual([]);
      expect(call.android.fullScreenAction).toEqual({
        id: 'default',
        launchActivity: 'default',
      });
      expect(call.android.style.text).toBe(
        'Open the app to see both orders and their stops',
      );
    });

    it('opens default activity even when heads-up mode (pressAction has default)', async () => {
      await showOfferAlert(stackOffer, Date.now(), 'heads-up');

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.android.fullScreenAction).toBeUndefined();
      expect(call.android.actions).toEqual([]);
    });

    it('retains single offer behavior when partnerDeliveryId is null or undefined', async () => {
      await showOfferAlert(
        { ...baseOffer, partnerDeliveryId: null },
        Date.now(),
        'full-screen',
      );

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.title).toContain('€5.50');
      expect(call.android.actions).toHaveLength(2);
      expect(call.android.fullScreenAction?.launchActivity).toBe(
        'com.opendeli.OfferAlertActivity',
      );
    });
  });

  describe('add-on offer alert (spec 0048, row 81, cross check 2)', () => {
    const calmAddOnOffer: OfferAlertData = {
      ...baseOffer,
      addOn: true,
      calm: true,
    };

    const regularAddOnOffer: OfferAlertData = {
      ...baseOffer,
      addOn: true,
      calm: false,
    };

    it('calm add-on (while carrying food): quiet channel, no loopSound, no lightUpScreen, never full screen, opens app', async () => {
      await showOfferAlert(calmAddOnOffer, Date.now(), 'full-screen');

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];

      expect(call.title).toBe('One more order on the way: €5.50');
      expect(call.body).toBe(
        'Open the app when you are stopped to see what it adds',
      );
      expect(call.android.channelId).toBe(OFFERS_CALM_CHANNEL_ID);
      expect(call.android.loopSound).toBe(false);
      expect(call.android.lightUpScreen).toBe(false);
      expect(call.android.fullScreenAction).toBeUndefined();
      expect(call.android.actions).toEqual([]);
      expect(call.android.pressAction).toEqual({
        id: 'default',
        launchActivity: 'default',
      });
      expect(call.android.style.text).toBe(
        'Open the app when you are stopped to see what it adds',
      );
    });

    it('regular add-on (before pickup): standard channel, loops sound, lights screen, opens app on full-screen and tap', async () => {
      await showOfferAlert(regularAddOnOffer, Date.now(), 'full-screen');

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];

      expect(call.title).toBe('One more order on the way: €5.50');
      expect(call.body).toBe(
        'Open the app when you are stopped to see what it adds',
      );
      expect(call.android.channelId).toBe(OFFERS_CHANNEL_ID);
      expect(call.android.loopSound).toBe(true);
      expect(call.android.lightUpScreen).toBe(true);
      expect(call.android.fullScreenAction).toEqual({
        id: 'default',
        launchActivity: 'default',
      });
      expect(call.android.actions).toEqual([]);
      expect(call.android.pressAction).toEqual({
        id: 'default',
        launchActivity: 'default',
      });
    });

    it('regular add-on with insistent true uses OFFERS_INSISTENT_CHANNEL_ID', async () => {
      await showOfferAlert(
        { ...regularAddOnOffer, insistent: true },
        Date.now(),
        'heads-up',
      );

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.android.channelId).toBe(OFFERS_INSISTENT_CHANNEL_ID);
      expect(call.android.loopSound).toBe(true);
      expect(call.android.actions).toEqual([]);
    });

    it('retains single offer behavior when addOn is false or missing', async () => {
      await showOfferAlert(
        { ...baseOffer, addOn: false },
        Date.now(),
        'full-screen',
      );

      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
      expect(call.title).toBe('New offer: €5.50');
      expect(call.android.actions).toHaveLength(2);
      expect(call.android.fullScreenAction?.launchActivity).toBe(
        'com.opendeli.OfferAlertActivity',
      );
    });
  });

  describe('harsh weather supplement in offer alerts (spec 0112, AC-15, AC-21, row 419)', () => {
    const DISTANCES = '1.8 km to the restaurant · 1.0 km to the customer';
    const MINUTES = 'About 6 min';
    const PLACE = 'Pizza Roma to Iasonos';

    afterEach(async () => {
      await i18n.changeLanguage('en');
      setAppLocale('en');
    });

    it('single offer with payWeather: puts "Includes harsh weather" (no plus sign) in lines, body and BIGTEXT without changing the title pay', async () => {
      const offer: OfferAlertData = { ...baseOffer, payWeather: 60 };

      expect(offerAlertLines(offer).weather).toBe(
        'Includes harsh weather €0.60',
      );
      expect(offerAlertLines(offer).weather).not.toContain('+');
      expect(offerAlertLineList(offer)).toEqual([
        'Includes harsh weather €0.60',
        DISTANCES,
        MINUTES,
        PLACE,
      ]);

      await showOfferAlert(offer, Date.now(), 'full-screen');
      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];

      expect(call.title).toBe('New offer: €5.50');
      expect(call.body).toBe(
        `${DISTANCES} · ${MINUTES} · ${PLACE} · Includes harsh weather €0.60`,
      );
      expect(call.android.style.text).toBe(
        `Includes harsh weather €0.60<br>${DISTANCES}<br>${MINUTES}<br>${PLACE}`,
      );
      expect(call.data.payWeather).toBe('60');
    });

    it('puts the supplement LAST in the one-line body (offerSummary), keeps it FIRST in offerAlertLineList and BIGTEXT, and leaves a body without a supplement unchanged', async () => {
      const withWeather: OfferAlertData = {
        ...baseOffer,
        payWeather: 60,
        legNumber: 1,
        legCount: 2,
      };

      // Expanded text, full-screen alert and offerAlertLineList keep harsh weather FIRST.
      expect(offerAlertLineList(withWeather)).toEqual([
        'Includes harsh weather €0.60',
        DISTANCES,
        MINUTES,
        'Leg 1 of 2',
        PLACE,
      ]);
      // Collapsed one-line body puts harsh weather LAST so both distances stay before Android's cut line.
      expect(offerSummary(withWeather)).toBe(
        `${DISTANCES} · ${MINUTES} · Leg 1 of 2 · ${PLACE} · Includes harsh weather €0.60`,
      );

      await showOfferAlert(withWeather, Date.now(), 'full-screen');
      const withWeatherCall = (notifee.displayNotification as jest.Mock).mock
        .calls[0][0];
      expect(withWeatherCall.body).toBe(
        `${DISTANCES} · ${MINUTES} · Leg 1 of 2 · ${PLACE} · Includes harsh weather €0.60`,
      );
      expect(withWeatherCall.android.style.text).toBe(
        `Includes harsh weather €0.60<br>${DISTANCES}<br>${MINUTES}<br>Leg 1 of 2<br>${PLACE}`,
      );

      // Routing down (no trip): place still comes before harsh weather in summary, after it in BIGTEXT/list.
      const routingDown: OfferAlertData = {
        ...baseOffer,
        payWeather: 60,
        trip: { toPickupMetres: null, toDropoffMetres: null, minutes: null },
      };
      expect(offerAlertLineList(routingDown)).toEqual([
        'Includes harsh weather €0.60',
        PLACE,
      ]);
      expect(offerSummary(routingDown)).toBe(
        `${PLACE} · Includes harsh weather €0.60`,
      );

      // Without a supplement (0 or omitted), the one-line body is unchanged and matches the line list joined.
      for (const payWeather of [0, undefined] as const) {
        (notifee.displayNotification as jest.Mock).mockClear();
        const plain: OfferAlertData = { ...baseOffer, payWeather };
        const expectedBody = `${DISTANCES} · ${MINUTES} · ${PLACE}`;

        expect(offerAlertLineList(plain)).toEqual([DISTANCES, MINUTES, PLACE]);
        expect(offerSummary(plain)).toBe(expectedBody);

        await showOfferAlert(plain, Date.now(), 'full-screen');
        const plainCall = (notifee.displayNotification as jest.Mock).mock
          .calls[0][0];
        expect(plainCall.body).toBe(expectedBody);
        expect(plainCall.android.style.text).toBe(
          `${DISTANCES}<br>${MINUTES}<br>${PLACE}`,
        );
      }
    });

    it('add-on offer with payWeather (regular and calm): includes "Includes harsh weather" (no plus sign) in body and BIGTEXT', async () => {
      for (const calm of [false, true]) {
        (notifee.displayNotification as jest.Mock).mockClear();
        const addOn: OfferAlertData = {
          ...baseOffer,
          addOn: true,
          calm,
          payWeather: 60,
        };

        await showOfferAlert(addOn, Date.now(), 'full-screen');
        const call = (notifee.displayNotification as jest.Mock).mock
          .calls[0][0];

        expect(call.title).toBe('One more order on the way: €5.50');
        expect(call.body).toBe(
          'Open the app when you are stopped to see what it adds · Includes harsh weather €0.60',
        );
        expect(call.body).not.toContain('+');
        expect(call.android.style.text).toBe(
          'Open the app when you are stopped to see what it adds<br>Includes harsh weather €0.60',
        );
      }
    });

    it('pair (stacked) offer: shows NO harsh weather line even when payWeather is positive', async () => {
      const stackOffer: OfferAlertData = {
        ...baseOffer,
        partnerDeliveryId: 'del-partner-999',
        payWeather: 60,
      };

      await showOfferAlert(stackOffer, Date.now(), 'full-screen');
      const call = (notifee.displayNotification as jest.Mock).mock.calls[0][0];

      expect(call.title).toBe('Two orders together');
      expect(call.body).toBe('Open the app to see both orders and their stops');
      expect(call.android.style.text).toBe(
        'Open the app to see both orders and their stops',
      );
      expect(call.body).not.toMatch(/harsh weather/i);
    });

    it.each([0, undefined, Number.NaN])(
      'keeps single and add-on alerts unchanged when payWeather is %p',
      async payWeather => {
        const single: OfferAlertData = { ...baseOffer, payWeather };
        expect(offerAlertLines(single).weather).toBe('');
        await showOfferAlert(single, Date.now(), 'full-screen');
        const singleCall = (notifee.displayNotification as jest.Mock).mock
          .calls[0][0];
        expect(singleCall.body).toBe(`${DISTANCES} · ${MINUTES} · ${PLACE}`);

        (notifee.displayNotification as jest.Mock).mockClear();
        const addOn: OfferAlertData = {
          ...baseOffer,
          addOn: true,
          calm: true,
          payWeather,
        };
        await showOfferAlert(addOn, Date.now(), 'full-screen');
        const addOnCall = (notifee.displayNotification as jest.Mock).mock
          .calls[0][0];
        expect(addOnCall.body).toBe(
          'Open the app when you are stopped to see what it adds',
        );
      },
    );

    it('formats harsh weather in Greek money format with no plus sign in single and add-on alerts', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      await showOfferAlert(
        { ...baseOffer, payWeather: 60 },
        Date.now(),
        'full-screen',
      );
      const singleCall = (notifee.displayNotification as jest.Mock).mock
        .calls[0][0];
      expect(singleCall.body).toMatch(/ · Περιλαμβάνει κακοκαιρία 0,60\s€$/);
      expect(singleCall.body).not.toContain('+');
      expect(singleCall.android.style.text).toMatch(
        /^Περιλαμβάνει κακοκαιρία 0,60\s€<br>/,
      );

      (notifee.displayNotification as jest.Mock).mockClear();
      await showOfferAlert(
        { ...baseOffer, addOn: true, calm: false, payWeather: 60 },
        Date.now(),
        'full-screen',
      );
      const addOnCall = (notifee.displayNotification as jest.Mock).mock
        .calls[0][0];
      expect(addOnCall.body).toMatch(/ · Περιλαμβάνει κακοκαιρία 0,60\s€$/);
      expect(addOnCall.body).not.toContain('+');
      expect(addOnCall.android.style.text).toMatch(
        /<br>Περιλαμβάνει κακοκαιρία 0,60\s€$/,
      );
    });
  });
});
