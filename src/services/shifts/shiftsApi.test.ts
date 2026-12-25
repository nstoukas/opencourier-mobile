import { client } from '@app/services/Client';
import { actOnBooking, bookShift, fetchShifts } from './shiftsApi';

jest.mock('@app/services/Client', () => ({
  client: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

// Spec 0027: the shift calls, and the server's clock as an offset from the phone's.
describe('shiftsApi (spec 0027)', () => {
  const schedule = {
    serverNow: '2026-11-06T10:00:05.000Z',
    occurrences: [],
    myBookings: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('fetchShifts', () => {
    it("GETs 'shifts' and answers data.result", async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: schedule },
      });
      const result = await fetchShifts();
      expect(client.get).toHaveBeenCalledWith('shifts');
      expect(result.serverNow).toBe(schedule.serverNow);
      expect(result.occurrences).toEqual([]);
      expect(result.myBookings).toEqual([]);
    });

    it("clockOffsetMs is the server's clock minus the request's midpoint on the phone", async () => {
      // Sent at 10:00:00.000 and answered at 10:00:02.000 by the phone's clock: midpoint 10:00:01.000.
      const nowSpy = jest
        .spyOn(Date, 'now')
        .mockReturnValueOnce(Date.parse('2026-11-06T10:00:00.000Z'))
        .mockReturnValueOnce(Date.parse('2026-11-06T10:00:02.000Z'));
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: schedule },
      });
      const result = await fetchShifts();
      expect(nowSpy).toHaveBeenCalledTimes(2);
      // The server said 10:00:05: four seconds ahead of the phone.
      expect(result.clockOffsetMs).toBe(4000);
    });

    it('a phone clock ahead of the server gives a negative offset', async () => {
      jest
        .spyOn(Date, 'now')
        .mockReturnValueOnce(Date.parse('2026-11-06T10:05:00.000Z'))
        .mockReturnValueOnce(Date.parse('2026-11-06T10:05:00.000Z'));
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: schedule },
      });
      expect((await fetchShifts()).clockOffsetMs).toBe(-(5 * 60_000 - 5000));
    });

    it('an unreadable serverNow gives an offset of 0', async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: { ...schedule, serverNow: 'nope' } },
      });
      expect((await fetchShifts()).clockOffsetMs).toBe(0);
    });

    it('keeps optional closed and note fields when sent, and accepts old schedules without them (spec 0111)', async () => {
      const withClosed = {
        serverNow: '2026-11-06T10:00:05.000Z',
        occurrences: [
          {
            shiftSlotId: 'slot-1',
            date: '2026-12-25',
            startsAt: '2026-12-25T17:00:00.000Z',
            endsAt: '2026-12-25T21:00:00.000Z',
            startTime: '19:00',
            endTime: '23:00',
            riderCap: 0,
            placesTaken: 0,
            myBookingId: null,
            openSwap: null,
            closed: true,
            note: 'Christmas',
          },
          {
            // Older server: no closed or note field at all.
            shiftSlotId: 'slot-2',
            date: '2026-12-26',
            startsAt: '2026-12-26T17:00:00.000Z',
            endsAt: '2026-12-26T21:00:00.000Z',
            startTime: '19:00',
            endTime: '23:00',
            riderCap: 3,
            placesTaken: 1,
            myBookingId: null,
            openSwap: null,
          },
        ],
        myBookings: [
          {
            id: 'b-1',
            shiftSlotId: 'slot-1',
            date: '2026-12-25',
            startsAt: '2026-12-25T17:00:00.000Z',
            endsAt: '2026-12-25T21:00:00.000Z',
            startTime: '19:00',
            endTime: '23:00',
            swapOfferedAt: null,
            dropUntil: '2026-12-25T17:00:00.000Z',
            dropUntilText: '19:00 today',
            slotRemoved: false,
            dateClosed: true,
            dateNote: 'Christmas',
          },
        ],
      };
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: withClosed },
      });

      const result = await fetchShifts();
      expect(result.occurrences[0].closed).toBe(true);
      expect(result.occurrences[0].note).toBe('Christmas');
      expect(result.occurrences[1].closed).toBeUndefined();
      expect(result.occurrences[1].note).toBeUndefined();
      expect(result.myBookings[0].dateClosed).toBe(true);
      expect(result.myBookings[0].dateNote).toBe('Christmas');
    });
  });

  describe('changes', () => {
    it("bookShift POSTs 'shifts/bookings' with the slot and the date", async () => {
      (client.post as jest.Mock).mockResolvedValue({
        data: { result: { id: 'b1' } },
      });
      const result = await bookShift('slot-1', '2026-11-06');
      expect(client.post).toHaveBeenCalledWith('shifts/bookings', {
        shiftSlotId: 'slot-1',
        date: '2026-11-06',
      });
      expect(result).toEqual({ id: 'b1' });
    });

    it.each(['drop', 'swap', 'swap/withdraw', 'take'] as const)(
      "actOnBooking POSTs 'shifts/bookings/<id>/%s'",
      async action => {
        (client.post as jest.Mock).mockResolvedValue({
          data: { result: { id: 'b1' } },
        });
        await actOnBooking('b1', action);
        expect(client.post).toHaveBeenCalledWith(
          `shifts/bookings/b1/${action}`,
        );
      },
    );

    it('escapes the booking id in the path', async () => {
      (client.post as jest.Mock).mockResolvedValue({ data: { result: {} } });
      await actOnBooking('a/b?c', 'drop');
      expect(client.post).toHaveBeenCalledWith(
        'shifts/bookings/a%2Fb%3Fc/drop',
      );
    });
  });
});
