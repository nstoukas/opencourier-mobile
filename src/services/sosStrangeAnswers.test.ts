import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { AxiosError } from 'axios';
import { getSosClosedByCoop, setSosClosedByCoop } from './sosClosed';
import { resetSosSenderForTests, sendSos } from './sosSender';
import sosService from './sosService';
import {
  addSosPoint,
  endSos,
  loadSosRecord,
  resetSosStoreForTests,
  startSos,
} from './sosStore';

// Row 350: an SOS request believes only the co-op's own server. The real service
// (and the real sender) run over a real axios client whose network is faked, so
// an empty body arrives as '' and HTML as text, as on a phone.

type Wire = { status: number; body: string };

const PAGE = '<!DOCTYPE html><html><body>Free Wi-Fi: log in</body></html>';
const LOGIN_PAGES: [string, Wire][] = [
  ['HTML as 200', { status: 200, body: PAGE }],
  ['HTML as 400', { status: 400, body: PAGE }],
  ['HTML as 404', { status: 404, body: PAGE }],
];

const ok = (result: unknown): Wire => ({
  status: 201,
  body: JSON.stringify({ error: false, result }),
});
const refusal = (statusCode: number, code: string): Wire => ({
  status: statusCode,
  body: JSON.stringify({
    error: true,
    result: [{ code, message: 'No.', statusCode }],
  }),
});
const incident = (state = 'ACTIVE') => ({
  id: 'inc-1',
  state,
  deliveryId: null,
  startedAt: '2026-12-24T10:00:00.000Z',
});

// Each request takes its answer from `answers`; undefined is no signal.
const fakeNetwork = (
  answerFor: (path: string, body: any) => Wire | undefined,
) => {
  const requests: { path: string; body: any }[] = [];
  const client = axios.create({
    adapter: async config => {
      const path = config.url ?? '';
      const body = config.data ? JSON.parse(config.data) : undefined;
      requests.push({ path, body });
      const answer = answerFor(path, body);
      if (!answer) {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      const response = {
        data: answer.body,
        status: answer.status,
        statusText: '',
        headers: {},
        config,
      };
      if (answer.status >= 300) {
        throw new AxiosError('Refused', undefined, config, {}, response);
      }
      return response;
    },
  });
  return { service: sosService(client), requests };
};

const serviceAnswering = (answer: Wire | undefined) =>
  fakeNetwork(() => answer).service;

describe('sosService: only the server own answers count (row 350)', () => {
  const POINTS = [{ latitude: 39.36, longitude: 22.94, ageMs: 0 }];

  describe('sendPoints', () => {
    it.each<[string, Wire]>([
      ...LOGIN_PAGES,
      ['an empty 200', { status: 200, body: '' }],
      ['JSON without a result', { status: 200, body: '{}' }],
      ['a null result', ok(null)],
      ['a result that counts nothing', ok({})],
      ['a count that is not a number', ok({ accepted: 'yes' })],
      ['a 400 with JSON that holds no code', { status: 400, body: '{}' }],
    ])('%s is no answer', async (_what, answer) => {
      expect(
        await serviceAnswering(answer).sendPoints('inc-1', POINTS),
      ).toEqual({ kind: 'none' });
    });

    // 0: the server took the request, and none of its positions was new.
    it.each([1, 0])('the server taking %s of them is sent', async accepted => {
      expect(
        await serviceAnswering(ok({ accepted })).sendPoints('inc-1', POINTS),
      ).toEqual({ kind: 'ok', result: { accepted } });
    });

    it.each([
      [400, 'VALIDATION_FAILED'],
      [404, 'SOS_NOT_FOUND'],
      [409, 'SOS_NOT_ACTIVE'],
      [500, 'INTERNAL_SERVER_ERROR'],
    ])('a refusal %s with its code is the server', async (status, code) => {
      expect(
        await serviceAnswering(refusal(status, code)).sendPoints(
          'inc-1',
          POINTS,
        ),
      ).toEqual({ kind: 'error', httpStatus: status, code });
    });
  });

  describe.each(LOGIN_PAGES)('%s', (_what, page) => {
    it('is no answer to a start, an end or a question about the SOS', async () => {
      const service = serviceAnswering(page);
      const none = { kind: 'none' };

      expect(await service.start({ clientId: 'c1', tapAgeMs: 0 })).toEqual(
        none,
      );
      expect(await service.end('inc-1', 'safe', 0)).toEqual(none);
      expect(await service.end('inc-1', 'falseAlarm', 0)).toEqual(none);
      expect(await service.getState('inc-1')).toEqual(none);
    });
  });

  describe('getActive', () => {
    it.each<[string, Wire]>([
      ['an empty body', { status: 200, body: '' }],
      ['a null result', { ...ok(null), status: 200 }],
    ])('%s means no SOS', async (_what, answer) => {
      expect(await serviceAnswering(answer).getActive()).toBeNull();
    });

    it('gives the SOS the server names', async () => {
      expect(await serviceAnswering(ok(incident())).getActive()).toEqual(
        incident(),
      );
    });

    it.each<[string, Wire | undefined]>([
      ...LOGIN_PAGES,
      ['no signal', undefined],
      ['blank text', { status: 200, body: ' \n' }],
      ['JSON without a result', { status: 200, body: '{}' }],
      ['JSON that is null', { status: 200, body: 'null' }],
      ['a result without an id', ok({ state: 'ACTIVE' })],
      ['an unknown state', ok({ id: 'inc-1', state: 'ONLINE' })],
      ['a refusal by the server', refusal(500, 'INTERNAL_SERVER_ERROR')],
    ])('%s throws: it is not known', async (_what, answer) => {
      await expect(serviceAnswering(answer).getActive()).rejects.toThrow();
    });
  });
});

describe('the sender behind a Wi-Fi login page (row 350)', () => {
  const rider = 'rider-1';
  let time: number;
  // What the network answers to everything instead of the server, if anything.
  let inTheWay: Wire | undefined;
  // What the co-op's server refuses positions with, if anything.
  let refusePoints: Wire | undefined;
  let stateNow: string;
  let network: ReturnType<typeof fakeNetwork>;
  // What the co-op's server really got.
  let got: { path: string; body: any }[];

  beforeEach(async () => {
    resetSosStoreForTests();
    resetSosSenderForTests();
    await AsyncStorage.clear();
    setSosClosedByCoop(false);
    time = 100_000;
    inTheWay = undefined;
    refusePoints = undefined;
    stateNow = 'ACTIVE';
    got = [];
    network = fakeNetwork((path, body) => {
      if (inTheWay) {
        return inTheWay;
      }
      got.push({ path, body });
      if (path.endsWith('/points')) {
        return refusePoints ?? ok({ accepted: body.points.length });
      }
      if (path.endsWith('/safe')) {
        return ok(incident('AWAITING_CLOSE'));
      }
      return ok(incident(stateNow));
    });
  });

  const send = () =>
    sendSos(
      rider,
      network.service,
      () => rider,
      () => time,
    );
  const position = (takenAt: number) =>
    addSosPoint(rider, { latitude: 39.36, longitude: 22.94, takenAt });
  const waiting = async () =>
    (await loadSosRecord(rider))?.points.map(point => point.takenAt);
  const shared = async () => {
    await startSos(rider, { clientId: 'c1', heldAt: time });
    await send();
    expect((await loadSosRecord(rider))?.incidentId).toBe('inc-1');
    got.length = 0;
  };

  describe.each(LOGIN_PAGES)('%s', (_what, page) => {
    it('the positions stay on the phone, and go once the server is back', async () => {
      await shared();
      await position(101_000);
      await position(102_000);
      time = 103_000;
      inTheWay = page;

      expect(await send()).toBe('noSignal');
      expect(await send()).toBe('noSignal');
      expect(await waiting()).toEqual([101_000, 102_000]);
      expect(got).toEqual([]);

      inTheWay = undefined;
      expect(await send()).toBe('idle');
      expect(got).toHaveLength(1);
      expect(got[0].path).toBe('sos/inc-1/points');
      // Taken 2 and 1 seconds before they were sent.
      expect(got[0].body.points.map((point: any) => point.ageMs)).toEqual([
        2000, 1000,
      ]);
      expect(await waiting()).toEqual([]);
    });

    it('"I\'m safe" is not dropped, nor the positions before it', async () => {
      await shared();
      await position(101_000);
      await endSos(rider, { kind: 'safe', tappedAt: 102_000 });
      time = 103_000;
      inTheWay = page;

      expect(await send()).toBe('noSignal');
      expect((await loadSosRecord(rider))?.end?.kind).toBe('safe');
      expect(await waiting()).toEqual([101_000]);

      inTheWay = undefined;
      expect(await send()).toBe('ended');
      expect(got.map(({ path }) => path)).toEqual([
        'sos/inc-1/points',
        'sos/inc-1/safe',
      ]);
      expect(await loadSosRecord(rider)).toBeUndefined();
    });

    it('"I\'m safe" with no position waiting is not dropped', async () => {
      await shared();
      await endSos(rider, { kind: 'safe', tappedAt: 102_000 });
      inTheWay = page;

      expect(await send()).toBe('noSignal');
      expect((await loadSosRecord(rider))?.end?.kind).toBe('safe');

      inTheWay = undefined;
      expect(await send()).toBe('ended');
      expect(got.map(({ path }) => path)).toEqual(['sos/inc-1/safe']);
    });

    it('a start waits, and still names the job when it goes', async () => {
      await startSos(rider, {
        clientId: 'c1',
        heldAt: time,
        deliveryId: 'del-7',
      });
      inTheWay = page;

      expect(await send()).toBe('noSignal');
      expect((await loadSosRecord(rider))?.incidentId).toBeUndefined();

      inTheWay = undefined;
      await send();
      expect(got[0]).toMatchObject({
        path: 'sos',
        body: { clientId: 'c1', deliveryId: 'del-7' },
      });
    });
  });

  describe("the server's own refusals are handled as before", () => {
    it('400: that batch is dropped', async () => {
      await shared();
      await position(101_000);
      refusePoints = refusal(400, 'VALIDATION_FAILED');

      expect(await send()).toBe('idle');
      expect(await waiting()).toEqual([]);
    });

    it('404: the positions stay', async () => {
      await shared();
      await position(101_000);
      refusePoints = refusal(404, 'SOS_NOT_FOUND');

      expect(await send()).toBe('retry');
      expect(await waiting()).toEqual([101_000]);
    });

    it('409 and the server says CLOSED: ended by the co-op', async () => {
      await shared();
      await position(101_000);
      refusePoints = refusal(409, 'SOS_NOT_ACTIVE');
      stateNow = 'CLOSED';

      expect(await send()).toBe('endedByCoop');
      expect(getSosClosedByCoop()).toBe(true);
      expect(await loadSosRecord(rider)).toBeUndefined();
    });
  });
});
