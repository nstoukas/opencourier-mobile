import {
  fromNotificationData,
  OFFER_ENDED_PUSH_KEYS,
  OFFER_PUSH_KEYS,
  OfferAlertData,
  parseOfferMessage,
  toNotificationData,
} from './offerMessage';

// The offer from a parsed push, or a failed test when it is not an offer.
const offerOf = (data: Record<string, unknown>): OfferAlertData => {
  const parsed = parseOfferMessage(data);
  if (parsed?.kind !== 'offer') {
    throw new Error(`not an offer: ${JSON.stringify(parsed)}`);
  }
  return parsed.offer;
};

describe('offerMessage (spec 0003, AC-4, AC-10)', () => {
  const validData = {
    type: 'NEW_DELIVERY_OFFER',
    deliveryId: 'del-msg-123',
    offeredAt: '2026-10-26T10:00:00.000Z',
    offerExpiresAt: '2026-10-26T10:01:00.000Z',
    serverNow: '2026-10-26T10:00:10.000Z',
    payTotal: '650',
    currencyCode: 'EUR',
    restaurantName: 'Volos Bakery',
    dropoffArea: 'Dimitriadis',
    // The quote's single km, still sent for apps older than row 100.
    distanceKm: '3.1',
    toPickupMetres: '1834',
    toDropoffMetres: '1012',
    minutes: '6',
    insistent: '0',
  };

  it('AC-4: parses complete NEW_DELIVERY_OFFER message and computes msLeftAtSend from server times', () => {
    const parsed = parseOfferMessage(validData);

    expect(parsed).not.toBeNull();
    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer).toEqual({
        payWeather: 0,
        deliveryId: 'del-msg-123',
        offeredAt: '2026-10-26T10:00:00.000Z',
        msLeftAtSend: 50000, // 10:01:00 - 10:00:10 = 50s = 50000ms
        payTotal: 650,
        currencyCode: 'EUR',
        restaurantName: 'Volos Bakery',
        dropoffArea: 'Dimitriadis',
        trip: { toPickupMetres: 1834, toDropoffMetres: 1012, minutes: 6 },
        insistent: false,
        legNumber: null,
        legCount: null,
        partnerDeliveryId: null,
        addOn: false,
        calm: false,
      });
    }
  });

  it('parses insistent="1" flag as insistent: true', () => {
    const parsed = parseOfferMessage({
      ...validData,
      insistent: '1',
    });

    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer.insistent).toBe(true);
    }
  });

  it('parses offer with no deadline as msLeftAtSend: null', () => {
    const parsed = parseOfferMessage({
      ...validData,
      offerExpiresAt: '',
    });

    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer.msLeftAtSend).toBeNull();
    }
  });

  it('parses OFFER_ENDED message', () => {
    const parsed = parseOfferMessage({
      type: 'OFFER_ENDED',
      deliveryId: 'del-ended-1',
      reason: 'EXPIRED',
    });

    expect(parsed).toEqual({
      kind: 'ended',
      deliveryId: 'del-ended-1',
      reason: 'EXPIRED',
      offeredAt: null,
    });
  });

  it('Row 154 & 155: parses OFFER_ENDED with offeredAt and reason ANSWERED', () => {
    const parsed = parseOfferMessage({
      type: 'OFFER_ENDED',
      deliveryId: 'del-ended-2',
      reason: 'ANSWERED',
      offeredAt: '2026-11-24T18:00:00.000Z',
    });

    expect(parsed).toEqual({
      kind: 'ended',
      deliveryId: 'del-ended-2',
      reason: 'ANSWERED',
      offeredAt: '2026-11-24T18:00:00.000Z',
    });
  });

  it('Spec 0058 (AC-4): parses OFFER_ENDED with reason WITHDRAWN (with and without offeredAt)', () => {
    expect(
      parseOfferMessage({
        type: 'OFFER_ENDED',
        deliveryId: 'del-withdrawn-1',
        reason: 'WITHDRAWN',
        offeredAt: '2026-12-01T19:00:00.000Z',
      }),
    ).toEqual({
      kind: 'ended',
      deliveryId: 'del-withdrawn-1',
      reason: 'WITHDRAWN',
      offeredAt: '2026-12-01T19:00:00.000Z',
    });

    // Untimed hand offer withdrawn: empty offeredAt becomes null
    expect(
      parseOfferMessage({
        type: 'OFFER_ENDED',
        deliveryId: 'del-withdrawn-2',
        reason: 'WITHDRAWN',
        offeredAt: '',
      }),
    ).toEqual({
      kind: 'ended',
      deliveryId: 'del-withdrawn-2',
      reason: 'WITHDRAWN',
      offeredAt: null,
    });
  });

  it('Row 155: treats empty string offeredAt as null on OFFER_ENDED', () => {
    const parsed = parseOfferMessage({
      type: 'OFFER_ENDED',
      deliveryId: 'del-ended-3',
      reason: 'EXPIRED',
      offeredAt: '',
    });

    expect(parsed).toEqual({
      kind: 'ended',
      deliveryId: 'del-ended-3',
      reason: 'EXPIRED',
      offeredAt: null,
    });
  });

  it('rejects malformed or incomplete messages', () => {
    // Missing data object
    expect(parseOfferMessage(undefined)).toBeNull();
    expect(parseOfferMessage({})).toBeNull();

    // Missing deliveryId
    expect(
      parseOfferMessage({
        type: 'NEW_DELIVERY_OFFER',
        restaurantName: 'Test',
      }),
    ).toBeNull();
    expect(
      parseOfferMessage({
        type: 'NEW_DELIVERY_OFFER',
        deliveryId: '',
      }),
    ).toBeNull();

    // Unknown or invalid type
    expect(
      parseOfferMessage({
        type: 'UNKNOWN_TYPE',
        deliveryId: 'del-1',
      }),
    ).toBeNull();
  });

  it('AC-10: allow list excludes customer personal data (name, phone, houseNumber, notes, items)', () => {
    const rawWithCustomer = {
      ...validData,
      customerName: 'Secret Customer',
      customerPhone: '+306900000000',
      houseNumber: '42',
      customerNotes: 'Door code 1234',
      items: '2x Souvlaki',
    };

    const parsed = parseOfferMessage(rawWithCustomer);
    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      const keys = Object.keys(parsed.offer);
      expect(keys).not.toContain('customerName');
      expect(keys).not.toContain('customerPhone');
      expect(keys).not.toContain('houseNumber');
      expect(keys).not.toContain('customerNotes');
      expect(keys).not.toContain('items');
    }
  });

  it('toNotificationData and fromNotificationData roundtrip correctly', () => {
    const offer: OfferAlertData = {
      deliveryId: 'del-roundtrip',
      offeredAt: '2026-10-26T10:00:00.000Z',
      msLeftAtSend: 30000,
      payTotal: 450,
      currencyCode: 'EUR',
      restaurantName: 'Co-op Grill',
      dropoffArea: 'Port Area',
      trip: { toPickupMetres: 1800, toDropoffMetres: 950, minutes: 8 },
      insistent: true,
    };

    const deadlineAt = 1700000000000;
    const notificationData = toNotificationData(offer, deadlineAt);

    expect(notificationData.kind).toBe('offer-alert');
    expect(notificationData.deliveryId).toBe('del-roundtrip');
    expect(notificationData.insistent).toBe('1');
    expect(notificationData.payTotal).toBe('450');

    const restored = fromNotificationData(notificationData);
    expect(restored).toEqual({
      payWeather: 0,
      deliveryId: 'del-roundtrip',
      offeredAt: '2026-10-26T10:00:00.000Z',
      deadlineAt,
      payTotal: 450,
      currencyCode: 'EUR',
      restaurantName: 'Co-op Grill',
      dropoffArea: 'Port Area',
      trip: { toPickupMetres: 1800, toDropoffMetres: 950, minutes: 8 },
      insistent: true,
      legNumber: null,
      legCount: null,
      partnerDeliveryId: null,
      addOn: false,
      calm: false,
    });
  });

  // Row 10 (spec 0046, AC-7): multi-leg orders carry legNumber and legCount
  it('parses legNumber and legCount as numbers from string numbers', () => {
    const parsed = parseOfferMessage({
      ...validData,
      legNumber: '1',
      legCount: '2',
    });

    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer.legNumber).toBe(1);
      expect(parsed.offer.legCount).toBe(2);
    }
  });

  it('parses empty string or non-numeric legNumber and legCount as null (single delivery)', () => {
    const parsedEmpty = parseOfferMessage({
      ...validData,
      legNumber: '',
      legCount: '',
    });
    expect(parsedEmpty?.kind).toBe('offer');
    if (parsedEmpty?.kind === 'offer') {
      expect(parsedEmpty.offer.legNumber).toBeNull();
      expect(parsedEmpty.offer.legCount).toBeNull();
    }
  });

  it('toNotificationData and fromNotificationData roundtrip preserves legNumber and legCount', () => {
    const offer: OfferAlertData = {
      deliveryId: 'del-leg-roundtrip',
      offeredAt: '2026-10-26T10:00:00.000Z',
      msLeftAtSend: 30000,
      payTotal: 450,
      currencyCode: 'EUR',
      restaurantName: 'Co-op Grill',
      dropoffArea: 'Port Area',
      trip: { toPickupMetres: 1800, toDropoffMetres: 950, minutes: 8 },
      insistent: false,
      legNumber: 1,
      legCount: 2,
    };

    const deadlineAt = 1700000000000;
    const notificationData = toNotificationData(offer, deadlineAt);
    expect(notificationData.legNumber).toBe('1');
    expect(notificationData.legCount).toBe('2');

    const restored = fromNotificationData(notificationData);
    expect(restored?.legNumber).toBe(1);
    expect(restored?.legCount).toBe(2);
  });

  // Spec 0048 (cross check 11): stacked offers carry partnerDeliveryId
  it('parses partnerDeliveryId when present in push message', () => {
    const parsed = parseOfferMessage({
      ...validData,
      partnerDeliveryId: 'del-partner-789',
    });

    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer.partnerDeliveryId).toBe('del-partner-789');
    }
  });

  it('parses empty string partnerDeliveryId as null', () => {
    const parsed = parseOfferMessage({
      ...validData,
      partnerDeliveryId: '',
    });

    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer.partnerDeliveryId).toBeNull();
    }
  });

  it('toNotificationData and fromNotificationData roundtrip preserves partnerDeliveryId', () => {
    const offer: OfferAlertData = {
      deliveryId: 'del-stack-roundtrip',
      offeredAt: '2026-10-26T10:00:00.000Z',
      msLeftAtSend: 30000,
      payTotal: 450,
      currencyCode: 'EUR',
      restaurantName: 'Co-op Grill',
      dropoffArea: 'Port Area',
      trip: { toPickupMetres: 1800, toDropoffMetres: 950, minutes: 8 },
      insistent: false,
      partnerDeliveryId: 'del-partner-roundtrip',
    };

    const deadlineAt = 1700000000000;
    const notificationData = toNotificationData(offer, deadlineAt);
    expect(notificationData.partnerDeliveryId).toBe('del-partner-roundtrip');

    const restored = fromNotificationData(notificationData);
    expect(restored?.partnerDeliveryId).toBe('del-partner-roundtrip');
  });

  // Spec 0048 (row 81, cross check 2): add-on offers carry addOn and calm flags
  it('parses addOn and calm flags as booleans from string flags', () => {
    const parsed = parseOfferMessage({
      ...validData,
      addOn: '1',
      calm: '1',
    });

    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer.addOn).toBe(true);
      expect(parsed.offer.calm).toBe(true);
    }
  });

  it('parses missing or non-1 addOn and calm as false', () => {
    const parsed = parseOfferMessage({
      ...validData,
      addOn: '0',
      calm: '',
    });

    expect(parsed?.kind).toBe('offer');
    if (parsed?.kind === 'offer') {
      expect(parsed.offer.addOn).toBe(false);
      expect(parsed.offer.calm).toBe(false);
    }
  });

  it('toNotificationData and fromNotificationData roundtrip preserves addOn and calm', () => {
    const offer: OfferAlertData = {
      deliveryId: 'del-addon-roundtrip',
      offeredAt: '2026-10-26T10:00:00.000Z',
      msLeftAtSend: 30000,
      payTotal: 450,
      currencyCode: 'EUR',
      restaurantName: 'Co-op Grill',
      dropoffArea: 'Port Area',
      trip: { toPickupMetres: 1800, toDropoffMetres: 950, minutes: 8 },
      insistent: false,
      addOn: true,
      calm: true,
    };

    const deadlineAt = 1700000000000;
    const notificationData = toNotificationData(offer, deadlineAt);
    expect(notificationData.addOn).toBe('1');
    expect(notificationData.calm).toBe('1');

    const restored = fromNotificationData(notificationData);
    expect(restored?.addOn).toBe(true);
    expect(restored?.calm).toBe(true);
  });

  it('fromNotificationData rejects malformed notification data (not kind offer-alert or empty deliveryId)', () => {
    expect(fromNotificationData(undefined)).toBeNull();
    expect(fromNotificationData({})).toBeNull();
    expect(
      fromNotificationData({
        kind: 'other-notification',
        deliveryId: 'del-1',
      }),
    ).toBeNull();
    expect(
      fromNotificationData({
        kind: 'offer-alert',
        deliveryId: '',
      }),
    ).toBeNull();
  });
  describe('the trip (row 100, decision 100.2)', () => {
    it('reads toPickupMetres, toDropoffMetres and minutes into trip as numbers', () => {
      const offer = offerOf(validData);
      expect(offer.trip).toEqual({
        toPickupMetres: 1834,
        toDropoffMetres: 1012,
        minutes: 6,
      });
      expect(typeof offer.trip.toPickupMetres).toBe('number');
      expect(typeof offer.trip.toDropoffMetres).toBe('number');
      expect(typeof offer.trip.minutes).toBe('number');
    });

    it('reads an empty figure as null (routing down)', () => {
      const offer = offerOf({
        ...validData,
        toPickupMetres: '',
        toDropoffMetres: '',
        minutes: '',
      });
      expect(offer.trip).toEqual({
        toPickupMetres: null,
        toDropoffMetres: null,
        minutes: null,
      });
    });

    it('reads a missing figure as null (a server older than row 100)', () => {
      // The push as it was before row 100: no trip keys at all.
      const older = Object.fromEntries(
        Object.entries(validData).filter(
          ([key]) =>
            !['toPickupMetres', 'toDropoffMetres', 'minutes'].includes(key),
        ),
      );
      expect(offerOf(older).trip).toEqual({
        toPickupMetres: null,
        toDropoffMetres: null,
        minutes: null,
      });
    });

    it('reads junk as null, figure by figure', () => {
      expect(
        offerOf({
          ...validData,
          toPickupMetres: 'abc',
          toDropoffMetres: '1012',
          minutes: '6',
        }).trip,
      ).toEqual({ toPickupMetres: null, toDropoffMetres: 1012, minutes: 6 });
      expect(
        offerOf({
          ...validData,
          toPickupMetres: '1834',
          toDropoffMetres: 'NaN',
          minutes: '6',
        }).trip,
      ).toEqual({ toPickupMetres: 1834, toDropoffMetres: null, minutes: 6 });
      expect(
        offerOf({
          ...validData,
          toPickupMetres: '1834',
          toDropoffMetres: '1012',
          minutes: 'soon',
        }).trip,
      ).toEqual({ toPickupMetres: 1834, toDropoffMetres: 1012, minutes: null });
      // FCM data is strings: a value of another type is not trusted either.
      expect(
        offerOf({
          ...validData,
          toPickupMetres: 1834,
          toDropoffMetres: { m: 1 },
          minutes: 'Infinity',
        }).trip,
      ).toEqual({ toPickupMetres: null, toDropoffMetres: null, minutes: null });
    });

    it('keeps one leg when only that leg is known', () => {
      expect(
        offerOf({
          ...validData,
          toPickupMetres: '',
          toDropoffMetres: '1012',
          minutes: '',
        }).trip,
      ).toEqual({ toPickupMetres: null, toDropoffMetres: 1012, minutes: null });
    });

    it("never carries the quote's distanceKm, even when the trip is unknown", () => {
      const offer = offerOf({
        ...validData,
        distanceKm: '3.1',
        toPickupMetres: '',
        toDropoffMetres: '',
        minutes: '',
      });
      expect(Object.keys(offer)).not.toContain('distanceKm');
      expect(offer.trip).toEqual({
        toPickupMetres: null,
        toDropoffMetres: null,
        minutes: null,
      });
      // Nowhere in the offer, in metres or in km.
      expect(JSON.stringify(offer)).not.toContain('3.1');
      expect(JSON.stringify(offer)).not.toContain('3100');

      const stored = toNotificationData(offer, null);
      expect(Object.keys(stored)).not.toContain('distanceKm');
      expect(JSON.stringify(stored)).not.toContain('3.1');
    });
  });

  describe('the stored alert data keeps the trip (row 100)', () => {
    const offer: OfferAlertData = {
      deliveryId: 'del-trip-store',
      offeredAt: '2026-10-26T10:00:00.000Z',
      msLeftAtSend: 30000,
      payTotal: 450,
      currencyCode: 'EUR',
      restaurantName: 'Co-op Grill',
      dropoffArea: 'Port Area',
      trip: { toPickupMetres: 1834, toDropoffMetres: 1012, minutes: 6 },
      insistent: false,
    };

    it.each([
      [
        'all known',
        { toPickupMetres: 1834, toDropoffMetres: 1012, minutes: 6 },
      ],
      [
        'all unknown',
        { toPickupMetres: null, toDropoffMetres: null, minutes: null },
      ],
      [
        'the restaurant leg only',
        { toPickupMetres: 1834, toDropoffMetres: null, minutes: null },
      ],
      [
        'the customer leg and minutes',
        { toPickupMetres: null, toDropoffMetres: 1012, minutes: 6 },
      ],
      ['zero metres', { toPickupMetres: 0, toDropoffMetres: 0, minutes: 0 }],
      [
        'a fraction',
        { toPickupMetres: 1834.6, toDropoffMetres: 1012, minutes: 6 },
      ],
    ])('round trips the trip with %s', (_name, trip) => {
      const data = toNotificationData({ ...offer, trip }, 1700000000000);
      // notifee data must be strings.
      Object.values(data).forEach(value => expect(typeof value).toBe('string'));
      expect(fromNotificationData(data)?.trip).toEqual(trip);
    });
  });

  describe('OFFER_ENDED push keys (row 190)', () => {
    it('exports OFFER_ENDED_PUSH_KEYS with deliveryId, reason, and offeredAt in order', () => {
      expect([...OFFER_ENDED_PUSH_KEYS]).toEqual([
        'deliveryId',
        'reason',
        'offeredAt',
      ]);
    });

    it('parses an OFFER_ENDED push into kind ended with deliveryId, reason, and offeredAt', () => {
      const parsed = parseOfferMessage({
        type: 'OFFER_ENDED',
        deliveryId: 'del-ended-190',
        reason: 'WITHDRAWN',
        offeredAt: '2026-12-03T01:00:00.000Z',
      });

      expect(parsed).toEqual({
        kind: 'ended',
        deliveryId: 'del-ended-190',
        reason: 'WITHDRAWN',
        offeredAt: '2026-12-03T01:00:00.000Z',
      });
    });

    it('turns empty string or missing offeredAt into null and handles missing or non-string fields safely', () => {
      expect(
        parseOfferMessage({
          type: 'OFFER_ENDED',
          deliveryId: 'del-ended-empty',
          reason: 'EXPIRED',
          offeredAt: '',
        }),
      ).toEqual({
        kind: 'ended',
        deliveryId: 'del-ended-empty',
        reason: 'EXPIRED',
        offeredAt: null,
      });

      expect(
        parseOfferMessage({
          type: 'OFFER_ENDED',
          deliveryId: 'del-ended-nonstring',
          reason: 404,
          offeredAt: { iso: '2026-12-03T01:00:00.000Z' },
        }),
      ).toEqual({
        kind: 'ended',
        deliveryId: 'del-ended-nonstring',
        reason: '',
        offeredAt: null,
      });
    });

    it('ignores unexpected extra keys on an OFFER_ENDED push', () => {
      const parsed = parseOfferMessage({
        type: 'OFFER_ENDED',
        deliveryId: 'del-ended-extra',
        reason: 'ANSWERED',
        offeredAt: '2026-12-03T01:05:00.000Z',
        customerName: 'Should Not Leak',
        extraField: 'ignored',
      });

      expect(parsed).toEqual({
        kind: 'ended',
        deliveryId: 'del-ended-extra',
        reason: 'ANSWERED',
        offeredAt: '2026-12-03T01:05:00.000Z',
      });
      expect(Object.keys(parsed ?? {}).sort()).toEqual([
        'deliveryId',
        'kind',
        'offeredAt',
        'reason',
      ]);
    });

    it('returns null for OFFER_ENDED when deliveryId is missing, empty, or non-string', () => {
      expect(
        parseOfferMessage({
          type: 'OFFER_ENDED',
          reason: 'EXPIRED',
          offeredAt: '2026-12-03T01:00:00.000Z',
        }),
      ).toBeNull();

      expect(
        parseOfferMessage({
          type: 'OFFER_ENDED',
          deliveryId: '',
          reason: 'EXPIRED',
          offeredAt: '',
        }),
      ).toBeNull();

      expect(
        parseOfferMessage({
          type: 'OFFER_ENDED',
          deliveryId: 123,
          reason: 'EXPIRED',
          offeredAt: '',
        }),
      ).toBeNull();
    });
  });

  describe('spec 0083 (AC-9): offer push keeps area only and OFFER_CARD_PAYLOAD_KEYS is unchanged', () => {
    it('keeps OFFER_PUSH_KEYS (copy of backend OFFER_CARD_PAYLOAD_KEYS) unchanged with dropoffArea and no street or house number key', () => {
      expect([...OFFER_PUSH_KEYS]).toEqual([
        'deliveryId',
        'offeredAt',
        'offerExpiresAt',
        'serverNow',
        'payTotal',
        'payWeather',
        'currencyCode',
        'restaurantName',
        'dropoffArea',
        'distanceKm',
        'toPickupMetres',
        'toDropoffMetres',
        'minutes',
        'insistent',
        'boxSize',
        'legNumber',
        'legCount',
        'offerGroupId',
        'partnerDeliveryId',
        'addOn',
        'calm',
      ]);
      expect(OFFER_PUSH_KEYS).toContain('dropoffArea');
      for (const forbidden of [
        'street',
        'dropoffStreet',
        'houseNumber',
        'dropoffHouseNumber',
        'dropoffPlace',
        'dropoffAddress',
        'dropoffLocation',
      ]) {
        expect(OFFER_PUSH_KEYS).not.toContain(forbidden);
      }
    });

    it('drops any street or house number fields when parsing an offer push and roundtripping notification data', () => {
      const parsed = parseOfferMessage({
        ...validData,
        dropoffArea: 'Κέντρο',
        street: 'Κωνσταντά',
        dropoffStreet: 'Κωνσταντά 112',
        houseNumber: '112',
        dropoffPlace: 'Κέντρο, Κωνσταντά 112',
      });

      expect(parsed?.kind).toBe('offer');
      if (parsed?.kind !== 'offer') {
        return;
      }
      expect(parsed.offer.dropoffArea).toBe('Κέντρο');
      expect(JSON.stringify(parsed.offer)).not.toContain('Κωνσταντά');
      expect(JSON.stringify(parsed.offer)).not.toContain('112');

      const stored = toNotificationData(parsed.offer, 1700000000000);
      expect(stored.dropoffArea).toBe('Κέντρο');
      expect(JSON.stringify(stored)).not.toContain('Κωνσταντά');
      expect(JSON.stringify(stored)).not.toContain('112');

      const restored = fromNotificationData({
        ...stored,
        street: 'Κωνσταντά',
        dropoffStreet: 'Κωνσταντά 112',
      });
      expect(restored?.dropoffArea).toBe('Κέντρο');
      expect(JSON.stringify(restored)).not.toContain('Κωνσταντά');
    });
  });

  describe('spec 0112 (AC-15): payWeather in offer push and stored notification data', () => {
    it('reads payWeather from the push and preserves it through toNotificationData / fromNotificationData', () => {
      const offer = offerOf({ ...validData, payWeather: '60' });
      expect(offer.payWeather).toBe(60);

      const stored = toNotificationData(offer, 1700000000000);
      expect(stored.payWeather).toBe('60');

      const restored = fromNotificationData(stored);
      expect(restored?.payWeather).toBe(60);
    });

    it('still parses a push from an older server without payWeather as payWeather 0', () => {
      const withoutWeather = { ...validData };
      delete (withoutWeather as Record<string, unknown>).payWeather;

      const offer = offerOf(withoutWeather);
      expect(offer.payWeather).toBe(0);
      expect(offer.payTotal).toBe(650);
    });

    it.each(['', 'abc', 'NaN', 'Infinity'])(
      'treats non-numeric or empty payWeather (%p) as 0 when parsing push and notification data',
      bad => {
        const offer = offerOf({ ...validData, payWeather: bad });
        expect(offer.payWeather).toBe(0);

        const stored = toNotificationData(offer, 1700000000000);
        const restored = fromNotificationData({ ...stored, payWeather: bad });
        expect(restored?.payWeather).toBe(0);
      },
    );

    it('restores payWeather as 0 when stored notification data predates payWeather', () => {
      const stored = toNotificationData(offerOf(validData), 1700000000000);
      const olderStored: Record<string, unknown> = { ...stored };
      delete olderStored.payWeather;

      const restored = fromNotificationData(olderStored as typeof stored);
      expect(restored?.payWeather).toBe(0);
    });
  });
});
