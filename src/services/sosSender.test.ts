import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SOS_NOT_ACTIVE_CODE,
  SosAnswer,
  SosIncident,
  SosPointToSend,
  SosService,
} from './sosService';
import sosService from './sosService';
import { AxiosError } from 'axios';
import { UClient } from './Client';
import {
  SOS_MAX_AGE_MS,
  SOS_POINTS_PER_REQUEST,
  getLastSosOutcome,
  resetSosSenderForTests,
  sendSos,
  subscribeSosOutcome,
} from './sosSender';
import {
  addSosPoint,
  endSos,
  loadSosRecord,
  loadSosRecords,
  markSosStarted,
  resetSosStoreForTests,
  SOS_MAX_WAITING_POINTS,
  startSos,
  subscribeSos,
  getSosRecord,
  stopSosForLogout,
} from './sosStore';
import { getSosClosedByCoop, setSosClosedByCoop } from './sosClosed';
import * as sosClosedModule from './sosClosed';

const incident = (
  id: string,
  state: SosIncident['state'] = 'ACTIVE',
): SosAnswer<SosIncident> => ({
  kind: 'ok',
  result: {
    id,
    state,
    deliveryId: null,
    startedAt: '2026-11-03T00:00:00.000Z',
  },
});

describe('sosSender (spec 0022, AC-4, AC-5, AC-6)', () => {
  let mockApi: jest.Mocked<SosService>;
  const courierId = 'rider-1';

  beforeEach(async () => {
    resetSosStoreForTests();
    resetSosSenderForTests();
    await AsyncStorage.clear();

    mockApi = {
      start: jest.fn(),
      getActive: jest.fn(),
      getState: jest.fn().mockResolvedValue({ kind: 'none' }),
      sendPoints: jest.fn(),
      end: jest.fn(),
    };
  });

  describe('call sharing and login check', () => {
    it('shares a single round when sendSos is called twice while in flight', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      let resolveStart!: (value: SosAnswer<SosIncident>) => void;
      mockApi.start.mockImplementation(
        () =>
          new Promise(resolve => {
            resolveStart = resolve;
          }),
      );

      const p1 = sendSos(courierId, mockApi, () => courierId);
      const p2 = sendSos(courierId, mockApi, () => courierId);

      expect(p1).toBe(p2);

      // Allow microtasks (loadSosRecord -> load -> AsyncStorage.getItem) to advance to api.start
      for (let i = 0; i < 10; i++) {
        await Promise.resolve();
      }
      expect(mockApi.start).toHaveBeenCalledTimes(1);

      resolveStart({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });

      const outcome = await p1;
      expect(outcome).toBe('idle');
    });

    it('stops before any request when another rider or nobody is logged in', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });

      // Nobody logged in
      const outcomeNobody = await sendSos(courierId, mockApi, () => undefined);
      expect(outcomeNobody).toBe('idle');
      expect(mockApi.start).not.toHaveBeenCalled();

      // Another rider logged in
      const outcomeOther = await sendSos(
        courierId,
        mockApi,
        () => 'another-rider',
      );
      expect(outcomeOther).toBe('idle');
      expect(mockApi.start).not.toHaveBeenCalled();
    });
  });

  describe('start order, tapAgeMs, deliveryId and responses', () => {
    it('sends tapAgeMs = now - heldAt (never negative) and deliveryId when set', async () => {
      await startSos(courierId, {
        clientId: 'c1',
        heldAt: 5000,
        deliveryId: 'del-99',
      });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: 'del-99',
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });

      const outcome = await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => 8000, // now = 8000 -> tapAgeMs = 3000
      );

      expect(mockApi.start).toHaveBeenCalledWith({
        clientId: 'c1',
        tapAgeMs: 3000,
        deliveryId: 'del-99',
      });
      expect(outcome).toBe('idle');

      const record = await loadSosRecord(courierId);
      expect(record?.incidentId).toBe('inc-1');
    });

    it('sends tapAgeMs = 0 if clock is earlier than heldAt (never negative)', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 10000 });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });

      await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => 5000, // clock earlier than heldAt
      );

      expect(mockApi.start).toHaveBeenCalledWith({
        clientId: 'c1',
        tapAgeMs: 0,
      });
    });

    it('clears record and returns endedByCoop when start answer state is not ACTIVE and no end waits', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-closed',
          state: 'CLOSED',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('endedByCoop');
      const record = await loadSosRecord(courierId);
      expect(record).toBeUndefined();
    });

    it('drops deliveryId and retries start immediately when start errors with non-retry status and deliveryId was set', async () => {
      await startSos(courierId, {
        clientId: 'c1',
        heldAt: 1000,
        deliveryId: 'del-dead',
      });

      // 404 delivery not found
      mockApi.start
        .mockResolvedValueOnce({
          kind: 'error',
          httpStatus: 404,
          code: 'DELIVERY_NOT_FOUND',
        })
        .mockResolvedValueOnce({
          kind: 'ok',
          result: {
            id: 'inc-1',
            state: 'ACTIVE',
            deliveryId: null,
            startedAt: '2026-11-03T00:00:00.000Z',
          },
        });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(mockApi.start).toHaveBeenCalledTimes(2);
      expect(mockApi.start).toHaveBeenNthCalledWith(1, {
        clientId: 'c1',
        tapAgeMs: expect.any(Number),
        deliveryId: 'del-dead',
      });
      expect(mockApi.start).toHaveBeenNthCalledWith(2, {
        clientId: 'c1',
        tapAgeMs: expect.any(Number),
      });
      expect(outcome).toBe('idle');
    });

    it('returns noSignal and drops nothing when start receives no answer (kind: none)', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      mockApi.start.mockResolvedValueOnce({ kind: 'none' });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('noSignal');
      expect(getLastSosOutcome()).toBe('noSignal');
      const record = await loadSosRecord(courierId);
      expect(record?.clientId).toBe('c1');
    });

    it('returns retry and keeps start when start receives 401, 408, 429, or 5xx', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });

      for (const status of [401, 408, 429, 500, 503]) {
        mockApi.start.mockResolvedValueOnce({
          kind: 'error',
          httpStatus: status,
        });
        const outcome = await sendSos(courierId, mockApi, () => courierId);
        expect(outcome).toBe('retry');
        const record = await loadSosRecord(courierId);
        expect(record?.clientId).toBe('c1');
      }
    });
  });

  describe('execution order: start, points, end', () => {
    it('executes in exact sequence: start -> points -> end', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        accuracyMetres: 8,
        takenAt: 1200,
      });
      await endSos(courierId, { kind: 'safe', tappedAt: 2000 });

      const callOrder: string[] = [];
      mockApi.start.mockImplementation(async () => {
        callOrder.push('start');
        return {
          kind: 'ok',
          result: {
            id: 'inc-1',
            state: 'ACTIVE',
            deliveryId: null,
            startedAt: '2026-11-03T00:00:00.000Z',
          },
        };
      });
      mockApi.sendPoints.mockImplementation(async () => {
        callOrder.push('sendPoints');
        return { kind: 'ok', result: { accepted: 1 } };
      });
      mockApi.end.mockImplementation(async () => {
        callOrder.push('end');
        return {
          kind: 'ok',
          result: {
            id: 'inc-1',
            state: 'AWAITING_CLOSE',
            deliveryId: null,
            startedAt: '2026-11-03T00:00:00.000Z',
          },
        };
      });

      const outcome = await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => 3000,
      );

      expect(callOrder).toEqual(['start', 'sendPoints', 'end']);
      expect(outcome).toBe('ended');
      expect(await loadSosRecord(courierId)).toBeUndefined();
    });
  });

  describe('points batching, ageMs, accuracyMetres, and status handling', () => {
    it('sends points oldest first in batches of at most 120 with ageMs = sendTime - takenAt and accuracyMetres only when known', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      // Simulate incident already started
      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });

      // Add 125 points
      for (let i = 0; i < 125; i++) {
        await addSosPoint(courierId, {
          latitude: 39.0 + i * 0.001,
          longitude: 22.0,
          ...(i % 2 === 0 ? { accuracyMetres: 10 } : {}),
          takenAt: 1000 + i * 100,
        });
      }

      mockApi.sendPoints.mockResolvedValue({
        kind: 'ok',
        result: { accepted: 120 },
      });

      const outcome = await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => 20000, // now = 20000
      );

      expect(outcome).toBe('idle');
      expect(mockApi.sendPoints).toHaveBeenCalledTimes(2);

      // First call has 120 points (batch 1)
      const firstBatch: SosPointToSend[] = mockApi.sendPoints.mock.calls[0][1];
      expect(firstBatch.length).toBe(SOS_POINTS_PER_REQUEST);
      expect(firstBatch[0].latitude).toBeCloseTo(39.0);
      expect(firstBatch[0].accuracyMetres).toBe(10);
      expect(firstBatch[0].ageMs).toBe(20000 - 1000);
      expect(firstBatch[1].accuracyMetres).toBeUndefined(); // unknown accuracy omitted

      // Second call has remaining 5 points (batch 2)
      const secondBatch: SosPointToSend[] = mockApi.sendPoints.mock.calls[1][1];
      expect(secondBatch.length).toBe(5);
      expect(secondBatch[0].latitude).toBeCloseTo(39.0 + 120 * 0.001);

      // All points dropped after successful sends
      const record = await loadSosRecord(courierId);
      expect(record?.points).toEqual([]);
    });

    it('clears record and returns endedByCoop on 409 SOS_NOT_ACTIVE with no end waiting, once the server says CLOSED', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        takenAt: 1200,
      });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });
      mockApi.sendPoints.mockResolvedValueOnce({
        kind: 'error',
        httpStatus: 409,
        code: SOS_NOT_ACTIVE_CODE,
      });
      mockApi.getState.mockResolvedValueOnce({ kind: 'ok', result: 'CLOSED' });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('endedByCoop');
      expect(mockApi.getState).toHaveBeenCalledWith('inc-1');
      expect(await loadSosRecord(courierId)).toBeUndefined();
    });

    it('keeps record and points, and says nothing, on 404 with no end waiting', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      await markSosStarted(courierId, 'c1', 'inc-1');
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        takenAt: 1200,
      });
      mockApi.sendPoints.mockResolvedValueOnce({
        kind: 'error',
        httpStatus: 404,
      });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('retry');
      expect((await loadSosRecord(courierId))?.points).toHaveLength(1);
    });

    it('drops waiting points and still sends end when 409 SOS_NOT_ACTIVE occurs with an end waiting', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        takenAt: 1200,
      });
      await endSos(courierId, { kind: 'safe', tappedAt: 1500 });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });
      mockApi.sendPoints.mockResolvedValueOnce({
        kind: 'error',
        httpStatus: 409,
        code: SOS_NOT_ACTIVE_CODE,
      });
      mockApi.end.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'AWAITING_CLOSE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(mockApi.end).toHaveBeenCalledTimes(1);
      expect(outcome).toBe('ended');
      expect(await loadSosRecord(courierId)).toBeUndefined();
    });

    it('drops that batch only on 400 error', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        takenAt: 1200,
      });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });
      // 400 bad points batch
      mockApi.sendPoints.mockResolvedValueOnce({
        kind: 'error',
        httpStatus: 400,
      });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('idle');
      const record = await loadSosRecord(courierId);
      // The 1 point in the batch was dropped
      expect(record?.points).toEqual([]);
    });

    it('returns noSignal and keeps points when sendPoints gets kind: none', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        takenAt: 1200,
      });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });
      mockApi.sendPoints.mockResolvedValueOnce({ kind: 'none' });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('noSignal');
      const record = await loadSosRecord(courierId);
      expect(record?.points.length).toBe(1);
    });
  });

  describe('end handling', () => {
    it('sends tapAgeMs = now - tappedAt on safe kind and clears record on ok, 409, or 404', async () => {
      for (const answer of [
        {
          kind: 'ok' as const,
          result: {
            id: 'inc-1',
            state: 'AWAITING_CLOSE' as const,
            deliveryId: null,
            startedAt: '2026-11-03T00:00:00.000Z',
          },
        },
        { kind: 'error' as const, httpStatus: 409 },
        { kind: 'error' as const, httpStatus: 404 },
      ]) {
        await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
        await endSos(courierId, { kind: 'safe', tappedAt: 2000 });

        mockApi.start.mockResolvedValueOnce({
          kind: 'ok',
          result: {
            id: 'inc-1',
            state: 'ACTIVE',
            deliveryId: null,
            startedAt: '2026-11-03T00:00:00.000Z',
          },
        });
        mockApi.end.mockResolvedValueOnce(answer);

        const outcome = await sendSos(
          courierId,
          mockApi,
          () => courierId,
          () => 5000,
        );

        expect(mockApi.end).toHaveBeenCalledWith('inc-1', 'safe', 3000);
        expect(outcome).toBe('ended');
        expect(await loadSosRecord(courierId)).toBeUndefined();
      }
    });

    it('returns noSignal and keeps record when end receives no answer', async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      await endSos(courierId, { kind: 'falseAlarm', tappedAt: 2000 });

      mockApi.start.mockResolvedValueOnce({
        kind: 'ok',
        result: {
          id: 'inc-1',
          state: 'ACTIVE',
          deliveryId: null,
          startedAt: '2026-11-03T00:00:00.000Z',
        },
      });
      mockApi.end.mockResolvedValueOnce({ kind: 'none' });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('noSignal');
      const record = await loadSosRecord(courierId);
      expect(record?.end?.kind).toBe('falseAlarm');
    });
  });

  describe('subscribeSosOutcome', () => {
    it('notifies listeners when lastOutcome changes', async () => {
      const listener = jest.fn();
      const unsubscribe = subscribeSosOutcome(listener);

      await startSos(courierId, { clientId: 'c1', heldAt: 1000 });
      mockApi.start.mockResolvedValueOnce({ kind: 'none' });

      await sendSos(courierId, mockApi, () => courierId);

      expect(listener).toHaveBeenCalled();
      expect(getLastSosOutcome()).toBe('noSignal');

      unsubscribe();
    });
  });

  // Row 73 review fix: more than one SOS kept for a rider is sent oldest
  // first, each whole (start, points, end) before the next one's start.
  describe('several SOS records for one rider (AC-4, AC-6)', () => {
    // An ended SOS whose end waits, then a new hold, both on the phone.
    const oldEndedThenNewHeld = async (oldStarted: boolean) => {
      await startSos(courierId, { clientId: 'c-old', heldAt: 1000 });
      if (oldStarted) {
        await markSosStarted(courierId, 'c-old', 'inc-old');
      }
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        takenAt: 1100,
      });
      await endSos(courierId, { kind: 'safe', tappedAt: 2000 });
      await startSos(courierId, { clientId: 'c-new', heldAt: 3000 });
      await addSosPoint(courierId, {
        latitude: 39.2,
        longitude: 22.2,
        takenAt: 3100,
      });
    };

    it('sends the old record whole (start, points, end) before the new one starts', async () => {
      await oldEndedThenNewHeld(false);

      const calls: string[] = [];
      mockApi.start.mockImplementation(async body => {
        calls.push(`start:${body.clientId}`);
        return incident(body.clientId === 'c-old' ? 'inc-old' : 'inc-new');
      });
      mockApi.sendPoints.mockImplementation(async (id, points) => {
        calls.push(`points:${id}:${points.length}`);
        return { kind: 'ok', result: { accepted: points.length } };
      });
      mockApi.end.mockImplementation(async id => {
        calls.push(`end:${id}`);
        return incident(id, 'AWAITING_CLOSE');
      });

      await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => 4000,
      );

      expect(calls).toEqual([
        'start:c-old',
        'points:inc-old:1',
        'end:inc-old',
        'start:c-new',
        'points:inc-new:1',
      ]);
      const left = await loadSosRecords(courierId);
      expect(left.map(record => record.clientId)).toEqual(['c-new']);
      expect(left[0].incidentId).toBe('inc-new');
    });

    it('does not send the new start while the old end gets no signal, then sends it once the old end lands', async () => {
      await oldEndedThenNewHeld(true);
      mockApi.sendPoints.mockResolvedValue({
        kind: 'ok',
        result: { accepted: 1 },
      });
      mockApi.end.mockResolvedValueOnce({ kind: 'none' });

      // Round 1: the old end gets no signal.
      const first = await sendSos(courierId, mockApi, () => courierId);

      expect(first).toBe('noSignal');
      expect(mockApi.end).toHaveBeenCalledTimes(1);
      expect(mockApi.end).toHaveBeenCalledWith(
        'inc-old',
        'safe',
        expect.any(Number),
      );
      expect(mockApi.start).not.toHaveBeenCalled();
      expect(
        (await loadSosRecords(courierId)).map(record => record.clientId),
      ).toEqual(['c-old', 'c-new']);

      // Round 2: the old end lands; the old one is cleared and the new start
      // goes in this round or the next one.
      mockApi.end.mockResolvedValueOnce(incident('inc-old', 'AWAITING_CLOSE'));
      mockApi.start.mockResolvedValue(incident('inc-new'));

      await sendSos(courierId, mockApi, () => courierId);
      expect(
        (await loadSosRecords(courierId)).map(record => record.clientId),
      ).toEqual(['c-new']);
      await sendSos(courierId, mockApi, () => courierId);

      expect(mockApi.end).toHaveBeenCalledTimes(2);
      expect(mockApi.start).toHaveBeenCalledTimes(1);
      expect(mockApi.start).toHaveBeenCalledWith(
        expect.objectContaining({ clientId: 'c-new' }),
      );
      const left = await loadSosRecords(courierId);
      expect(left.map(record => record.clientId)).toEqual(['c-new']);
      expect(left[0].incidentId).toBe('inc-new');
      // The end is sent before the new start.
      expect(mockApi.end.mock.invocationCallOrder[1]).toBeLessThan(
        mockApi.start.mock.invocationCallOrder[0],
      );
    });

    it('does not send the new start while the old start itself gets no signal', async () => {
      await oldEndedThenNewHeld(false);
      mockApi.start.mockResolvedValueOnce({ kind: 'none' });

      const outcome = await sendSos(courierId, mockApi, () => courierId);

      expect(outcome).toBe('noSignal');
      expect(mockApi.start).toHaveBeenCalledTimes(1);
      expect(mockApi.start).toHaveBeenCalledWith(
        expect.objectContaining({ clientId: 'c-old' }),
      );
      expect(mockApi.end).not.toHaveBeenCalled();
    });
  });

  // Row 73 review fix: every age is capped at the server's 7 days.
  describe('ages capped at SOS_MAX_AGE_MS (7 days)', () => {
    const now = 20 * 24 * 60 * 60 * 1000;
    const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;

    it('is 7 days', () => {
      expect(SOS_MAX_AGE_MS).toBe(7 * 24 * 60 * 60 * 1000);
    });

    it("caps the start's tapAgeMs for a hold more than 7 days ago", async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: eightDaysAgo });
      mockApi.start.mockResolvedValueOnce(incident('inc-1'));

      await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => now,
      );

      expect(mockApi.start).toHaveBeenCalledWith({
        clientId: 'c1',
        tapAgeMs: SOS_MAX_AGE_MS,
      });
    });

    it("caps each point's ageMs for a point taken more than 7 days ago, and leaves a recent one exact", async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: eightDaysAgo });
      await markSosStarted(courierId, 'c1', 'inc-1');
      await addSosPoint(courierId, {
        latitude: 39.1,
        longitude: 22.1,
        takenAt: eightDaysAgo,
      });
      await addSosPoint(courierId, {
        latitude: 39.2,
        longitude: 22.2,
        takenAt: now - 60000,
      });
      mockApi.sendPoints.mockResolvedValueOnce({
        kind: 'ok',
        result: { accepted: 2 },
      });

      await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => now,
      );

      const sent: SosPointToSend[] = mockApi.sendPoints.mock.calls[0][1];
      expect(sent.map(point => point.ageMs)).toEqual([SOS_MAX_AGE_MS, 60000]);
    });

    it("caps the end's tapAgeMs for an end tapped more than 7 days ago", async () => {
      await startSos(courierId, { clientId: 'c1', heldAt: eightDaysAgo });
      await markSosStarted(courierId, 'c1', 'inc-1');
      await endSos(courierId, { kind: 'falseAlarm', tappedAt: eightDaysAgo });
      mockApi.end.mockResolvedValueOnce(incident('inc-1', 'AWAITING_CLOSE'));

      await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => now,
      );

      expect(mockApi.end).toHaveBeenCalledWith(
        'inc-1',
        'falseAlarm',
        SOS_MAX_AGE_MS,
      );
    });
  });

  // Row 73 review nit: sent points are dropped by identity, not by count.
  describe('a fix landing on a full buffer while a batch is in flight', () => {
    it('every point taken is sent once and none is lost', async () => {
      const now = 10_000_000;
      await startSos(courierId, { clientId: 'c1', heldAt: 0 });
      await markSosStarted(courierId, 'c1', 'inc-1');
      for (let i = 0; i < SOS_MAX_WAITING_POINTS; i++) {
        await addSosPoint(courierId, {
          latitude: 39,
          longitude: 22,
          takenAt: 1000 + i,
        });
      }

      const sentTakenAt: number[] = [];
      let firstCall = true;
      mockApi.sendPoints.mockImplementation(async (_id, points) => {
        points.forEach(point => sentTakenAt.push(now - point.ageMs));
        if (firstCall) {
          firstCall = false;
          // A new fix while the first batch is on its way: the buffer is
          // full, so its oldest point (already in this batch) is trimmed.
          await addSosPoint(courierId, {
            latitude: 39,
            longitude: 22,
            takenAt: 1000 + SOS_MAX_WAITING_POINTS,
          });
        }
        return { kind: 'ok', result: { accepted: points.length } };
      });

      await sendSos(
        courierId,
        mockApi,
        () => courierId,
        () => now,
      );

      const expected = Array.from(
        { length: SOS_MAX_WAITING_POINTS + 1 },
        (_, i) => 1000 + i,
      );
      expect(sentTakenAt).toEqual(expected);
      expect((await loadSosRecord(courierId))?.points).toEqual([]);
    });
  });
});

// Spec 0093 (AC-6): the sender marks the SOS as closed by the co-op before the SOS goes, so the screen
// showing it knows why it went. The rider's own end is never marked.
describe('sosSender: closed by the co-op (spec 0093, AC-6)', () => {
  const rider = 'rider-1';
  let api: jest.Mocked<SosService>;
  // Whether the mark stood at each moment the store no longer held the SOS.
  let markWhenGone: boolean[];
  let unsubscribe: () => void;

  beforeEach(async () => {
    resetSosStoreForTests();
    resetSosSenderForTests();
    await AsyncStorage.clear();
    setSosClosedByCoop(false);
    api = {
      start: jest.fn(),
      getActive: jest.fn(),
      getState: jest.fn().mockResolvedValue({ kind: 'none' }),
      sendPoints: jest.fn(),
      end: jest.fn(),
    };
    markWhenGone = [];
    await startSos(rider, { clientId: 'c1', heldAt: 1000 });
    unsubscribe = subscribeSos(() => {
      if (!getSosRecord(rider)) {
        markWhenGone.push(getSosClosedByCoop());
      }
    });
  });

  afterEach(() => {
    unsubscribe();
    setSosClosedByCoop(false);
  });

  const send = () => sendSos(rider, api, () => rider);
  const point = { latitude: 39.36, longitude: 22.94, takenAt: 1500 };

  it('a start answered as already closed: marked before the SOS goes', async () => {
    api.start.mockResolvedValue(incident('inc-1', 'CLOSED' as any));

    expect(await send()).toBe('endedByCoop');
    expect(markWhenGone).toEqual([true]);
  });

  it('points refused with 409 and the server says CLOSED: marked before the SOS goes', async () => {
    await markSosStarted(rider, 'c1', 'inc-1');
    await addSosPoint(rider, point);
    api.sendPoints.mockResolvedValue({
      kind: 'error',
      httpStatus: 409,
      code: SOS_NOT_ACTIVE_CODE,
    });
    api.getState.mockResolvedValue({ kind: 'ok', result: 'CLOSED' });

    expect(await send()).toBe('endedByCoop');
    expect(markWhenGone).toEqual([true]);
  });

  it('points refused with 404: never marked, and the SOS does not go', async () => {
    await markSosStarted(rider, 'c1', 'inc-1');
    await addSosPoint(rider, point);
    api.sendPoints.mockResolvedValue({ kind: 'error', httpStatus: 404 });

    expect(await send()).toBe('retry');
    expect(markWhenGone).toEqual([]);
    expect(getSosClosedByCoop()).toBe(false);
    expect((await loadSosRecord(rider))?.points).toEqual([point]);
  });

  it("the rider's own end is never marked, also when the co-op had closed it", async () => {
    await markSosStarted(rider, 'c1', 'inc-1');
    await addSosPoint(rider, point);
    await endSos(rider, { kind: 'safe', tappedAt: 2000 });
    api.sendPoints.mockResolvedValue({
      kind: 'error',
      httpStatus: 409,
      code: SOS_NOT_ACTIVE_CODE,
    } as any);
    api.end.mockResolvedValue({ kind: 'ok', result: {} } as any);

    await send();

    expect(getSosClosedByCoop()).toBe(false);
  });
});

// Row 341: with the location off no positions go out, so the phone asks how the SOS stands. A false
// "the co-op closed it" is the worst mistake here: only the server's own word CLOSED may say it.
describe('sosSender: asking how the SOS stands (row 341)', () => {
  const rider = 'rider-1';
  let api: jest.Mocked<SosService>;
  // The phone's clock, moved by hand.
  let time: number;

  beforeEach(async () => {
    resetSosStoreForTests();
    resetSosSenderForTests();
    await AsyncStorage.clear();
    setSosClosedByCoop(false);
    time = 100_000;
    api = {
      start: jest.fn().mockResolvedValue(incident('inc-1')),
      getActive: jest.fn(),
      getState: jest.fn().mockResolvedValue({ kind: 'ok', result: 'ACTIVE' }),
      sendPoints: jest
        .fn()
        .mockResolvedValue({ kind: 'ok', result: { accepted: 1 } }),
      end: jest.fn().mockResolvedValue(incident('inc-1', 'AWAITING_CLOSE')),
    };
    await startSos(rider, { clientId: 'c1', heldAt: time });
  });

  afterEach(() => setSosClosedByCoop(false));

  const send = (service: SosService = api) =>
    sendSos(
      rider,
      service,
      () => rider,
      () => time,
    );

  // An SOS the server already has, as the phone finds it after a restart.
  const reachedServer = () => markSosStarted(rider, 'c1', 'inc-1');

  const expectStillOn = async () => {
    expect(await loadSosRecord(rider)).toMatchObject({ incidentId: 'inc-1' });
    expect(getSosClosedByCoop()).toBe(false);
  };

  // The question stays unanswered until `answer` is called.
  const holdTheQuestion = () => {
    let answer!: (state: SosIncident['state']) => void;
    let asked!: () => void;
    const inFlight = new Promise<void>(resolve => {
      asked = resolve;
    });
    api.getState.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          answer = state => resolve({ kind: 'ok', result: state });
          asked();
        }),
    );
    return { inFlight, answer: (s: SosIncident['state']) => answer(s) };
  };

  it('asks once the server was silent 30 s after the start, not before', async () => {
    await send(); // the start reaches the server now
    time += 29_999;
    await send();
    expect(api.getState).not.toHaveBeenCalled();

    time += 1;
    await send();
    expect(api.getState).toHaveBeenCalledTimes(1);
    expect(api.getState).toHaveBeenCalledWith('inc-1');
  });

  it('counts the 30 s from the last accepted position', async () => {
    await reachedServer();
    await addSosPoint(rider, {
      latitude: 39.36,
      longitude: 22.94,
      takenAt: time,
    });
    await send();
    time += 29_999;
    await send();
    expect(api.getState).not.toHaveBeenCalled();

    time += 1;
    await send();
    expect(api.getState).toHaveBeenCalledTimes(1);
  });

  it('asks at once after a restart', async () => {
    await reachedServer();
    await send();
    expect(api.getState).toHaveBeenCalledTimes(1);
  });

  it('asks when the phone clock was set back', async () => {
    await send();
    time -= 60 * 60 * 1000;
    await send();
    expect(api.getState).toHaveBeenCalledTimes(1);
  });

  it('CLOSED ends it as closed by the co-op, marked before the SOS goes', async () => {
    await reachedServer();
    const markWhenGone: boolean[] = [];
    const unsubscribe = subscribeSos(() => {
      if (!getSosRecord(rider)) {
        markWhenGone.push(getSosClosedByCoop());
      }
    });
    api.getState.mockResolvedValue({ kind: 'ok', result: 'CLOSED' });

    expect(await send()).toBe('endedByCoop');
    unsubscribe();

    expect(markWhenGone).toEqual([true]);
    expect(await loadSosRecords(rider)).toEqual([]);
    expect(getLastSosOutcome()).toBe('endedByCoop');
  });

  it('ACTIVE changes nothing and starts the 30 s again', async () => {
    await reachedServer();
    expect(await send()).toBe('idle');
    await expectStillOn();

    time += 29_999;
    await send();
    expect(api.getState).toHaveBeenCalledTimes(1);

    time += 1;
    await send();
    expect(api.getState).toHaveBeenCalledTimes(2);
  });

  it('AWAITING_CLOSE ends it with no word about the co-op', async () => {
    await reachedServer();
    api.getState.mockResolvedValue({ kind: 'ok', result: 'AWAITING_CLOSE' });

    expect(await send()).toBe('ended');
    expect(await loadSosRecords(rider)).toEqual([]);
    expect(getSosClosedByCoop()).toBe(false);
  });

  // The real service over a fake HTTP client, so what the server (or a Wi-Fi
  // page) really sends is what gets judged.
  const refused = (status: number) => () => {
    const error = new AxiosError('refused');
    error.response = {
      status,
      data: { error: true, result: [{ code: 'ANY' }] },
    } as AxiosError['response'];
    return Promise.reject(error);
  };
  const answered = (data: unknown) => () =>
    Promise.resolve({ status: 200, data });

  it.each([401, 404, 409, 500])(
    '%s changes nothing and is asked again 30 s later, not every round',
    async status => {
      await reachedServer();
      const get = jest.fn(refused(status));
      const real = sosService({ get } as unknown as UClient);
      const service = { ...api, getState: real.getState };

      expect(await send(service)).toBe('idle');
      await expectStillOn();

      time += 29_999;
      await send(service);
      expect(get).toHaveBeenCalledTimes(1);
      time += 1;
      await send(service);
      expect(get).toHaveBeenCalledTimes(2);
      await expectStillOn();
    },
  );

  it.each<[string, () => Promise<unknown>]>([
    ['no signal', () => Promise.reject(new AxiosError('Network Error'))],
    ['an HTML page with 200', answered('<html>Log in to CLOSED Wi-Fi</html>')],
    ['an empty 200', answered('')],
    ['a null body', answered(null)],
    ['a body without state', answered({ result: {} })],
    ['a null result', answered({ result: null })],
    ['a state outside the result', answered({ state: 'CLOSED' })],
    ['an unknown state', answered({ result: { state: 'DONE' } })],
  ])(
    '%s changes nothing and is asked again next round',
    async (_name, reply) => {
      await reachedServer();
      const get = jest.fn(reply);
      const real = sosService({ get } as unknown as UClient);
      const service = { ...api, getState: real.getState };

      expect(await send(service)).toBe('idle');
      await expectStillOn();

      time += 5000;
      await send(service);
      expect(get).toHaveBeenCalledTimes(2);
      await expectStillOn();
    },
  );

  it('does not ask while positions go out', async () => {
    await reachedServer();
    for (let i = 0; i < 24; i++) {
      await addSosPoint(rider, {
        latitude: 39.36,
        longitude: 22.94,
        takenAt: time,
      });
      await send();
      time += 5000;
    }
    expect(api.sendPoints).toHaveBeenCalledTimes(24);
    expect(api.getState).not.toHaveBeenCalled();
  });

  it('does not ask while the start has not reached the server', async () => {
    api.start.mockResolvedValue({ kind: 'none' });
    await send();
    api.start.mockResolvedValue({ kind: 'error', httpStatus: 500 });
    time += 60_000;
    await send();
    expect(api.getState).not.toHaveBeenCalled();
  });

  it("does not ask while the rider's own end waits to be sent", async () => {
    await reachedServer();
    await endSos(rider, { kind: 'safe', tappedAt: time });
    api.end.mockResolvedValue({ kind: 'none' });
    await send();
    time += 60_000;
    await send();
    expect(api.getState).not.toHaveBeenCalled();
  });

  it.each<SosIncident['state']>(['ACTIVE', 'CLOSED', 'AWAITING_CLOSE'])(
    '"I\'m safe" tapped while the question is in flight goes out in the same round (%s)',
    async state => {
      await reachedServer();
      const question = holdTheQuestion();
      const first = send();
      await question.inFlight;

      await endSos(rider, { kind: 'safe', tappedAt: time });
      question.answer(state);

      expect(await first).toBe('ended');
      expect(api.end).toHaveBeenCalledWith('inc-1', 'safe', 0);
      expect(getSosClosedByCoop()).toBe(false);
    },
  );
});

// Row 345. A small server that follows the backend's own rules (`SosService`, `startOrReturn`), so a test
// says what the rider and the co-op did and checks what the server ended up with.
type FakeIncident = {
  id: string;
  clientId: string;
  deliveryId: string | null;
  state: SosIncident['state'];
  end?: 'safe' | 'falseAlarm';
  // When each stored position was taken, by the phone's clock.
  points: number[];
};
type Request = 'start' | 'points' | 'state' | 'end';

const fakeServer = (now: () => number) => {
  const incidents: FakeIncident[] = [];
  // Every request that reached the server, in order.
  const log: string[] = [];
  // The jobs that are this rider's.
  const jobs = new Set<string>();
  // What happens while the next request of a kind is on its way: after the server handled it, before the
  // phone hears the answer.
  const whileInFlight: Partial<Record<Request, () => Promise<unknown>>> = {};
  // Answers used in place of the next one of a kind. The server has still done its part.
  const nextAnswer: Partial<Record<Request, SosAnswer<never>>> = {};

  const handle = async <T>(
    kind: Request,
    entry: string,
    answer: SosAnswer<T>,
  ): Promise<SosAnswer<T>> => {
    log.push(entry);
    const meanwhile = whileInFlight[kind];
    const instead = nextAnswer[kind];
    delete whileInFlight[kind];
    delete nextAnswer[kind];
    await meanwhile?.();
    return instead ?? answer;
  };
  const refuse = (httpStatus: number, code?: string): SosAnswer<never> => ({
    kind: 'error',
    httpStatus,
    code,
  });
  const byId = (id: string) => incidents.find(one => one.id === id);
  const show = (one: FakeIncident) => incident(one.id, one.state);

  const startOrReturn = (
    clientId: string,
    deliveryId?: string,
  ): SosAnswer<SosIncident> => {
    if (deliveryId && !jobs.has(deliveryId)) {
      return refuse(404);
    }
    const known =
      incidents.find(one => one.clientId === clientId) ??
      incidents.find(one => one.state === 'ACTIVE');
    if (known) {
      return show(known);
    }
    const made: FakeIncident = {
      id: `inc-${incidents.length + 1}`,
      clientId,
      deliveryId: deliveryId ?? null,
      state: 'ACTIVE',
      points: [],
    };
    incidents.push(made);
    return show(made);
  };

  const api: SosService = {
    start: async ({ clientId, deliveryId }) =>
      handle('start', `start ${clientId}`, startOrReturn(clientId, deliveryId)),
    getActive: async () => null,
    getState: async id => {
      const one = byId(id);
      return handle<SosIncident['state']>(
        'state',
        `state ${id}`,
        one ? { kind: 'ok', result: one.state } : refuse(404),
      );
    },
    sendPoints: async (id, points) => {
      const one = byId(id);
      if (one?.state === 'ACTIVE') {
        one.points.push(...points.map(point => now() - point.ageMs));
      }
      return handle<{ accepted: number }>(
        'points',
        `points ${id}`,
        !one
          ? refuse(404)
          : one.state === 'ACTIVE'
          ? { kind: 'ok', result: { accepted: points.length } }
          : refuse(409, SOS_NOT_ACTIVE_CODE),
      );
    },
    end: async (id, kind) => {
      const one = byId(id);
      if (one?.state === 'ACTIVE') {
        one.state = 'AWAITING_CLOSE';
        one.end = kind;
      }
      return handle(
        'end',
        `end ${id}`,
        !one
          ? refuse(404)
          : one.state === 'CLOSED'
          ? refuse(409, 'SOS_CLOSED')
          : show(one),
      );
    },
  };

  return {
    api,
    incidents,
    log,
    jobs,
    whileInFlight,
    nextAnswer,
    // The co-op closes it, or the rider ends it on another phone.
    becomes: (id: string, state: 'AWAITING_CLOSE' | 'CLOSED') => {
      byId(id)!.state = state;
    },
  };
};

describe('sosSender: who ended the SOS, and a hold made again (row 345)', () => {
  const rider = 'rider-1';
  let time: number;
  let server: ReturnType<typeof fakeServer>;

  beforeEach(async () => {
    resetSosStoreForTests();
    resetSosSenderForTests();
    await AsyncStorage.clear();
    setSosClosedByCoop(false);
    time = 100_000;
    server = fakeServer(() => time);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    setSosClosedByCoop(false);
  });

  const send = () =>
    sendSos(
      rider,
      server.api,
      () => rider,
      () => time,
    );
  // Each of these happens one second after the last, and gives its moment back.
  const tick = () => (time += 1000);
  const hold = async (clientId: string, deliveryId?: string) => {
    const heldAt = tick();
    await startSos(rider, { clientId, heldAt, deliveryId });
    return heldAt;
  };
  const position = async () => {
    const takenAt = tick();
    await addSosPoint(rider, { latitude: 39.36, longitude: 22.94, takenAt });
    return takenAt;
  };
  const safe = () => endSos(rider, { kind: 'safe', tappedAt: tick() });

  // The SOS c1 is inc-1 at the server, and the phone knows.
  const shared = async () => {
    await hold('c1');
    await send();
    expect(server.incidents).toHaveLength(1);
    server.log.length = 0;
  };
  const waiting = async () =>
    (await loadSosRecord(rider))?.points.map(point => point.takenAt);
  const nothingSaid = () => {
    expect(getSosClosedByCoop()).toBe(false);
    expect(getLastSosOutcome()).not.toBe('endedByCoop');
  };
  // The phone shares inc-2, which has these positions and no others.
  const goesOnAsTheNewOne = async (clientId: string, points: number[]) => {
    expect(server.incidents.map(one => one.id)).toEqual(['inc-1', 'inc-2']);
    expect(server.incidents[1]).toMatchObject({
      clientId,
      state: 'ACTIVE',
      points,
    });
    const records = await loadSosRecords(rider);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ incidentId: 'inc-2', points: [] });
    expect(records[0].again).toBeUndefined();
    expect(records[0].end).toBeUndefined();
    nothingSaid();
  };

  // The three places where the phone hears that the SOS is over. Each leaves the phone one round away.
  const PLACES: [string, Request, () => Promise<void>][] = [
    [
      'positions refused with 409',
      'points',
      async () => {
        await shared();
        await position();
      },
    ],
    [
      'a start sent a second time',
      'start',
      async () => {
        await hold('c1');
        server.nextAnswer.start = { kind: 'none' };
        expect(await send()).toBe('noSignal');
        server.log.length = 0;
      },
    ],
    [
      'the question with the location off',
      'state',
      async () => {
        await shared();
        tick();
        time += 30_000;
      },
    ],
  ];

  describe.each(PLACES)('%s', (_name, request, reach) => {
    it('CLOSED: said to be the co-op, and the SOS goes (R1)', async () => {
      await reach();
      server.becomes('inc-1', 'CLOSED');

      expect(await send()).toBe('endedByCoop');
      expect(getSosClosedByCoop()).toBe(true);
      expect(await loadSosRecords(rider)).toEqual([]);
    });

    it('AWAITING_CLOSE: the SOS just goes, never marked on the way (R2)', async () => {
      await reach();
      server.becomes('inc-1', 'AWAITING_CLOSE');
      const mark = jest.spyOn(sosClosedModule, 'setSosClosedByCoop');

      expect(await send()).toBe('ended');
      expect(mark).not.toHaveBeenCalledWith(true);
      nothingSaid();
      expect(await loadSosRecords(rider)).toEqual([]);
      expect(server.incidents).toHaveLength(1);
    });

    describe.each(['CLOSED', 'AWAITING_CLOSE'] as const)(
      'over (%s), and meanwhile in flight',
      state => {
        it('a hold: a new incident, with the positions since (R5)', async () => {
          await reach();
          server.becomes('inc-1', state);
          const mark = jest.spyOn(sosClosedModule, 'setSosClosedByCoop');
          let since = 0;
          server.whileInFlight[request] = async () => {
            await position();
            await hold('c2');
            since = await position();
          };

          await send();
          await send();

          expect(mark).not.toHaveBeenCalledWith(true);
          await goesOnAsTheNewOne('c2', [since]);
        });

        it('a hold with the location off: a new incident (R5)', async () => {
          await reach();
          server.becomes('inc-1', state);
          server.whileInFlight[request] = () => hold('c2');
          const mark = jest.spyOn(sosClosedModule, 'setSosClosedByCoop');

          await send();
          await send();

          expect(mark).not.toHaveBeenCalledWith(true);
          await goesOnAsTheNewOne('c2', []);
        });

        it('"I\'m safe": never shown as closed by the co-op (R7)', async () => {
          await reach();
          server.becomes('inc-1', state);
          server.whileInFlight[request] = safe;
          const mark = jest.spyOn(sosClosedModule, 'setSosClosedByCoop');

          expect(await send()).toBe('ended');
          expect(mark).not.toHaveBeenCalledWith(true);
          nothingSaid();
          expect(await loadSosRecords(rider)).toEqual([]);
          expect(server.incidents).toHaveLength(1);
        });

        it('a hold, then "I\'m safe": the new SOS is made and ended (R7)', async () => {
          await reach();
          server.becomes('inc-1', state);
          server.whileInFlight[request] = async () => {
            await hold('c2');
            await safe();
          };
          const mark = jest.spyOn(sosClosedModule, 'setSosClosedByCoop');

          await send();
          await send();

          expect(mark).not.toHaveBeenCalledWith(true);
          expect(server.incidents).toHaveLength(2);
          expect(server.incidents[1]).toMatchObject({
            clientId: 'c2',
            state: 'AWAITING_CLOSE',
            end: 'safe',
          });
          expect(await loadSosRecords(rider)).toEqual([]);
          nothingSaid();
        });

        // The tap's write is only queued when the answer arrives: it lands in the
        // store before the removal does, so the mark must be decided there.
        it.each<[string, () => Promise<unknown>]>([
          ['"I\'m safe"', () => safe()],
          ['a hold', () => hold('c2')],
        ])(
          '%s still being stored as the answer arrives: never marked (R7)',
          async (_what, tap) => {
            await reach();
            server.becomes('inc-1', state);
            let stored: Promise<unknown> | undefined;
            server.whileInFlight[request] = async () => {
              // The tap's save takes a while, as a slow phone's would.
              const setItem = AsyncStorage.setItem as jest.Mock;
              const save = setItem.getMockImplementation()!;
              setItem.mockImplementationOnce(async (...args) => {
                await new Promise(resolve => setTimeout(resolve, 20));
                return save(...args);
              });
              stored = tap();
            };
            const mark = jest.spyOn(sosClosedModule, 'setSosClosedByCoop');

            await send();
            await stored;

            expect(stored).toBeDefined();
            expect(mark).not.toHaveBeenCalledWith(true);
          },
        );
      },
    );
  });

  describe('positions refused with 409, and no word that it is over (R3)', () => {
    it.each<[string, SosAnswer<never>]>([
      ['no answer', { kind: 'none' }],
      ['a 404', { kind: 'error', httpStatus: 404 }],
      ['a 500', { kind: 'error', httpStatus: 500 }],
    ])(
      '%s to the question: all stays, and a later round settles it',
      async (_name, answer) => {
        await shared();
        const taken = await position();
        server.becomes('inc-1', 'CLOSED');
        server.nextAnswer.state = answer;

        await send();
        expect(server.log).toEqual(['points inc-1', 'state inc-1']);
        nothingSaid();
        expect(await waiting()).toEqual([taken]);

        expect(await send()).toBe('endedByCoop');
        expect(await loadSosRecords(rider)).toEqual([]);
      },
    );

    it('ACTIVE to the question: all stays, and the positions go next round', async () => {
      await shared();
      const taken = await position();
      server.incidents[0].points = [];
      server.nextAnswer.points = {
        kind: 'error',
        httpStatus: 409,
        code: SOS_NOT_ACTIVE_CODE,
      };

      const outcome = await send();
      expect(['retry', 'idle', 'noSignal']).toContain(outcome);
      expect(server.log).toEqual(['points inc-1', 'state inc-1']);
      nothingSaid();
      expect(await waiting()).toEqual([taken]);

      await send();
      expect(await waiting()).toEqual([]);
      nothingSaid();
    });
  });

  describe('positions refused with 404 (R4)', () => {
    it('is not the server saying closed: the SOS and the positions stay, round after round', async () => {
      await shared();
      const taken = await position();
      for (let i = 0; i < 3; i++) {
        server.nextAnswer.points = { kind: 'error', httpStatus: 404 };
        await send();
        nothingSaid();
        expect(await waiting()).toEqual([taken]);
      }
    });

    it('with the rider\'s own "I\'m safe" waiting, the end is still sent', async () => {
      await shared();
      await position();
      await safe();
      server.nextAnswer.points = { kind: 'error', httpStatus: 404 };

      expect(await send()).toBe('ended');
      expect(server.incidents[0].end).toBe('safe');
      expect(await loadSosRecords(rider)).toEqual([]);
      nothingSaid();
    });
  });

  describe('a hold made again after the first SOS ended, unheard by the phone (R5)', () => {
    beforeEach(async () => {
      await shared();
      await position();
      server.becomes('inc-1', 'CLOSED');
    });

    it('is a new incident, with the positions since that hold and not older ones', async () => {
      const heldAt = await hold('c2');
      // A fix of the very moment of the hold belongs to the new SOS.
      await addSosPoint(rider, {
        latitude: 39.36,
        longitude: 22.94,
        takenAt: heldAt,
      });
      const after = await position();

      await send();

      await goesOnAsTheNewOne('c2', [heldAt, after]);
      // The old one is not asked for or sent to first.
      expect(server.log).toEqual(['start c2', 'points inc-2']);
    });

    it('is sent again when its start got no answer, and makes one incident', async () => {
      await hold('c2');
      const after = await position();
      server.nextAnswer.start = { kind: 'none' };

      expect(await send()).toBe('noSignal');
      nothingSaid();
      await send();

      expect(server.log.filter(one => one === 'start c2')).toHaveLength(2);
      await goesOnAsTheNewOne('c2', [after]);
    });

    it('is sent again without its job when the job is refused', async () => {
      await hold('c2', 'not-mine');
      const after = await position();

      await send();

      expect(server.incidents[1].deliveryId).toBeNull();
      await goesOnAsTheNewOne('c2', [after]);
    });

    it('carries its job to the new incident', async () => {
      server.jobs.add('del-2');
      await hold('c2', 'del-2');

      await send();

      expect(server.incidents[1].deliveryId).toBe('del-2');
      await goesOnAsTheNewOne('c2', []);
    });

    it('a third hold while the second is in flight: the phone goes on with the new incident', async () => {
      await hold('c2');
      let since = 0;
      server.whileInFlight.start = async () => {
        await hold('c3');
        since = await position();
      };

      await send();
      await send();

      await goesOnAsTheNewOne('c2', [since]);
    });

    it("a third hold after the second one's new SOS was closed too is a third incident", async () => {
      await hold('c2');
      await send();
      server.becomes('inc-2', 'CLOSED');
      await hold('c3');
      const since = await position();

      await send();

      expect(server.incidents).toHaveLength(3);
      expect(server.incidents[2]).toMatchObject({
        clientId: 'c3',
        state: 'ACTIVE',
        points: [since],
      });
      expect(await loadSosRecord(rider)).toMatchObject({ incidentId: 'inc-3' });
      nothingSaid();
    });

    it('a third hold keeps the positions taken since the second', async () => {
      await hold('c2');
      const between = await position();
      server.nextAnswer.start = { kind: 'none' };
      await send(); // inc-2 exists, the phone has not heard
      await hold('c3');
      const after = await position();

      await send();

      await goesOnAsTheNewOne('c2', [between, after]);
    });

    it('survives a logout and an app restart', async () => {
      await hold('c2');
      await stopSosForLogout(rider);
      resetSosStoreForTests();
      resetSosSenderForTests();

      await send();

      await goesOnAsTheNewOne('c2', []);
    });

    it('survives a logout while its start is in flight', async () => {
      await hold('c2');
      let loggedIn: string | undefined = rider;
      server.whileInFlight.start = async () => {
        loggedIn = undefined;
        await stopSosForLogout(rider);
      };
      await sendSos(
        rider,
        server.api,
        () => loggedIn,
        () => time,
      );

      await send();

      await goesOnAsTheNewOne('c2', []);
    });

    it('a new SOS closed in its turn is said, once the rider has not held again', async () => {
      await hold('c2');
      server.nextAnswer.start = { kind: 'none' };
      await send();
      server.becomes('inc-2', 'CLOSED');

      expect(await send()).toBe('endedByCoop');
      expect(await loadSosRecords(rider)).toEqual([]);
      expect(server.incidents).toHaveLength(2);
    });

    it('made at the very moment the closed SOS goes away is not lost: a new incident', async () => {
      const real = sosClosedModule.setSosClosedByCoop;
      let held: Promise<unknown> | undefined;
      jest
        .spyOn(sosClosedModule, 'setSosClosedByCoop')
        .mockImplementation(value => {
          real(value);
          if (value && !held) {
            held = hold('c2');
          }
        });

      expect(await send()).toBe('endedByCoop');
      await held;
      await send();

      expect(held).toBeDefined();
      expect(server.incidents.map(one => one.id)).toEqual(['inc-1', 'inc-2']);
      expect(server.incidents[1]).toMatchObject({
        clientId: 'c2',
        state: 'ACTIVE',
      });
      const records = await loadSosRecords(rider);
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        clientId: 'c2',
        incidentId: 'inc-2',
      });
      // The mark is beginSos's to clear (useSos.test.tsx): a hold here goes
      // to the store only.
    });
  });

  describe('a hold made again while the first SOS is still active (R6)', () => {
    it('makes no second incident, keeps the waiting positions, and is sent once', async () => {
      await shared();
      const before = await position();
      await hold('c2');
      const after = await position();

      await send();
      await position();
      await send();
      time += 60_000;
      await send();

      expect(server.incidents).toHaveLength(1);
      expect(server.incidents[0].points.slice(0, 2)).toEqual([before, after]);
      expect(server.incidents[0].points).toHaveLength(3);
      expect(server.log.filter(one => one.startsWith('start'))).toEqual([
        'start c2',
      ]);
      const record = await loadSosRecord(rider);
      expect(record).toMatchObject({ clientId: 'c1', incidentId: 'inc-1' });
      expect(record?.again).toBeUndefined();
      nothingSaid();
    });

    it('also before the first start was answered', async () => {
      await hold('c1');
      const before = await position();
      server.whileInFlight.start = () => hold('c2');

      await send();
      await send();

      expect(server.incidents).toHaveLength(1);
      expect(server.incidents[0].points).toEqual([before]);
      expect(server.log.filter(one => one === 'start c2')).toHaveLength(1);
      nothingSaid();
    });

    it('then "I\'m safe" ends that one SOS', async () => {
      await shared();
      await hold('c2');
      await safe();

      expect(await send()).toBe('ended');
      expect(server.incidents).toHaveLength(1);
      expect(server.incidents[0].end).toBe('safe');
      nothingSaid();
    });
  });
});
