import { AxiosError } from 'axios';
import { services } from '@app/services/service';
import { Order } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';
import { checkAfterNoAnswer, gotNoAnswer } from './afterNoAnswer';

// Helper to build an AxiosError that received an HTTP response from the server.
const makeAnsweredAxiosError = (status: number, message = 'Request failed') => {
  const error = new AxiosError(message);
  error.response = {
    status,
    statusText: message,
    headers: {},
    config: {} as any,
    data: { error: true },
  };
  return error;
};

describe('afterNoAnswer (scope row 208)', () => {
  let getInProgressOrdersSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    getInProgressOrdersSpy = jest
      .spyOn(services.orderService, 'getInProgressOrders')
      .mockResolvedValue([]);
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    getInProgressOrdersSpy.mockRestore();
    logSpy.mockRestore();
  });

  describe('gotNoAnswer', () => {
    it('returns true for an Axios network error with no response', () => {
      const networkError = new AxiosError('Network Error');
      expect(gotNoAnswer(networkError)).toBe(true);
    });

    it('returns true for an Axios timeout error (ECONNABORTED) with no response', () => {
      const timeoutError = new AxiosError(
        'timeout of 10000ms exceeded',
        'ECONNABORTED',
      );
      expect(gotNoAnswer(timeoutError)).toBe(true);
    });

    it('returns true for an Axios 502 Bad Gateway response (proxy gave up waiting)', () => {
      expect(gotNoAnswer(makeAnsweredAxiosError(502, 'Bad Gateway'))).toBe(
        true,
      );
    });

    it('returns true for an Axios 504 Gateway Timeout response (proxy gave up waiting)', () => {
      expect(gotNoAnswer(makeAnsweredAxiosError(504, 'Gateway Timeout'))).toBe(
        true,
      );
    });

    it('returns false for answered Axios errors (404, 409, 500)', () => {
      expect(gotNoAnswer(makeAnsweredAxiosError(404, 'Not Found'))).toBe(false);
      expect(gotNoAnswer(makeAnsweredAxiosError(409, 'Conflict'))).toBe(false);
      expect(
        gotNoAnswer(makeAnsweredAxiosError(500, 'Internal Server Error')),
      ).toBe(false);
    });

    it('returns false for other server answers (500, 503, 400)', () => {
      expect(
        gotNoAnswer(makeAnsweredAxiosError(500, 'Internal Server Error')),
      ).toBe(false);
      expect(
        gotNoAnswer(makeAnsweredAxiosError(503, 'Service Unavailable')),
      ).toBe(false);
      expect(gotNoAnswer(makeAnsweredAxiosError(400, 'Bad Request'))).toBe(
        false,
      );
    });

    it('returns false for non-Axios errors and non-error values', () => {
      expect(gotNoAnswer(new Error('Network Error'))).toBe(false);
      expect(gotNoAnswer(null)).toBe(false);
      expect(gotNoAnswer(undefined)).toBe(false);
      expect(gotNoAnswer('timeout')).toBe(false);
      expect(gotNoAnswer({ message: 'no response' })).toBe(false);
    });
  });

  describe('checkAfterNoAnswer', () => {
    const jobA = { id: 'del-1', status: OrderStatus.accepted } as Order;
    const jobB = {
      id: 'del-2',
      status: OrderStatus.courier_arrived_at_pickup_location,
    } as Order;

    it('reads in-progress jobs once and returns LANDED when the list is empty', async () => {
      getInProgressOrdersSpy.mockResolvedValueOnce([]);

      const outcome = await checkAfterNoAnswer('del-1');

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      expect(outcome).toBe('LANDED');
    });

    it('returns LANDED when other jobs remain but the target order is gone', async () => {
      getInProgressOrdersSpy.mockResolvedValueOnce([jobB]);

      const outcome = await checkAfterNoAnswer('del-1');

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      expect(outcome).toBe('LANDED');
    });

    it('returns NOT_LANDED when the target order is still among the rider jobs', async () => {
      getInProgressOrdersSpy.mockResolvedValueOnce([jobB, jobA]);

      const outcome = await checkAfterNoAnswer('del-1');

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      expect(outcome).toBe('NOT_LANDED');
    });

    it('never throws and returns UNKNOWN when re-reading jobs gets no answer', async () => {
      const timeoutError = new AxiosError(
        'timeout of 10000ms exceeded',
        'ECONNABORTED',
      );
      getInProgressOrdersSpy.mockRejectedValueOnce(timeoutError);

      await expect(checkAfterNoAnswer('del-1')).resolves.toBe('UNKNOWN');
      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
    });

    it('never throws and returns UNKNOWN when re-reading jobs fails with any other error', async () => {
      getInProgressOrdersSpy.mockRejectedValueOnce(
        makeAnsweredAxiosError(503, 'Service Unavailable'),
      );
      await expect(checkAfterNoAnswer('del-1')).resolves.toBe('UNKNOWN');

      getInProgressOrdersSpy.mockRejectedValueOnce(new Error('Unexpected'));
      await expect(checkAfterNoAnswer('del-1')).resolves.toBe('UNKNOWN');

      getInProgressOrdersSpy.mockRejectedValueOnce('string rejection');
      await expect(checkAfterNoAnswer('del-1')).resolves.toBe('UNKNOWN');
    });

    it('logs only the error message on failure, never the full error object', async () => {
      const errorWithHeaders = new AxiosError('Network Error');
      // Attach a fake auth header to ensure the whole AxiosError is never logged.
      errorWithHeaders.config = {
        headers: { Authorization: 'Bearer secret-token' },
      } as any;
      getInProgressOrdersSpy.mockRejectedValueOnce(errorWithHeaders);

      await checkAfterNoAnswer('del-1');

      expect(logSpy).toHaveBeenCalledWith(
        'Could not check the jobs again',
        'Network Error',
      );
      const serializedCalls = JSON.stringify(logSpy.mock.calls);
      expect(serializedCalls).not.toContain('secret-token');
    });
  });

  describe('no_answer_unknown translations', () => {
    it('provides the exact non-failure sentence in English and Greek', () => {
      expect(en.no_answer_unknown).toBe(
        'No connection. Check your jobs when you have signal.',
      );
      expect(el.no_answer_unknown).toBe(
        'Δεν υπάρχει σύνδεση. Ελέγξτε τις παραγγελίες σας όταν έχετε σήμα.',
      );
    });
  });
});
