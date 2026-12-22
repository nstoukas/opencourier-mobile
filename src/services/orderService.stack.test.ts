import orderService from './orderService';
import { UClient } from './Client';

describe('orderService.stack (spec 0048, AC-5)', () => {
  describe('acceptOrder for a stack (partnerId provided)', () => {
    it('calls accept on the primary id, then marks BOTH orders as dispatched', async () => {
      const mockPost = jest.fn().mockResolvedValue({ data: { result: 'ok' } });
      const client = { post: mockPost } as unknown as UClient;
      const service = orderService(client);

      await service.acceptOrder({
        id: 'order-1',
        partnerId: 'order-2',
        automatic: false,
      });

      // 1. Accepts order-1 with empty body (since automatic is false)
      expect(mockPost).toHaveBeenNthCalledWith(
        1,
        'deliveries/order-1/accept',
        {},
      );

      // 2. Marks partner order-2 as dispatched
      expect(mockPost).toHaveBeenNthCalledWith(
        2,
        'deliveries/order-2/mark-as-dispatched',
        {},
      );

      // 3. Marks primary order-1 as dispatched
      expect(mockPost).toHaveBeenNthCalledWith(
        3,
        'deliveries/order-1/mark-as-dispatched',
        {},
      );

      expect(mockPost).toHaveBeenCalledTimes(3);
    });

    it('passes automatic: true to the accept endpoint if specified', async () => {
      const mockPost = jest.fn().mockResolvedValue({ data: { result: 'ok' } });
      const client = { post: mockPost } as unknown as UClient;
      const service = orderService(client);

      await service.acceptOrder({
        id: 'order-1',
        partnerId: 'order-2',
        automatic: true,
      });

      expect(mockPost).toHaveBeenNthCalledWith(1, 'deliveries/order-1/accept', {
        automatic: true,
      });
    });

    it('for single order without partnerId: only marks id as dispatched', async () => {
      const mockPost = jest.fn().mockResolvedValue({ data: { result: 'ok' } });
      const client = { post: mockPost } as unknown as UClient;
      const service = orderService(client);

      await service.acceptOrder({
        id: 'order-single',
      });

      expect(mockPost).toHaveBeenCalledTimes(2);
      expect(mockPost).toHaveBeenNthCalledWith(
        1,
        'deliveries/order-single/accept',
        {},
      );
      expect(mockPost).toHaveBeenNthCalledWith(
        2,
        'deliveries/order-single/mark-as-dispatched',
        {},
      );
    });

    it('when marking partner as dispatched fails, catches the error, logs a warning, and still marks primary order as dispatched', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const mockPost = jest.fn().mockImplementation((url: string) => {
        if (url === 'deliveries/order-2/mark-as-dispatched') {
          return Promise.reject(new Error('Network error on partner dispatch'));
        }
        return Promise.resolve({ data: { result: 'ok' } });
      });
      const client = { post: mockPost } as unknown as UClient;
      const service = orderService(client);

      // acceptOrder should resolve successfully without throwing
      await expect(
        service.acceptOrder({
          id: 'order-1',
          partnerId: 'order-2',
          automatic: false,
        }),
      ).resolves.toEqual({ data: { result: 'ok' } });

      // 1. Accepts order-1
      expect(mockPost).toHaveBeenNthCalledWith(
        1,
        'deliveries/order-1/accept',
        {},
      );

      // 2. Attempted to mark partner order-2 as dispatched (which rejected)
      expect(mockPost).toHaveBeenNthCalledWith(
        2,
        'deliveries/order-2/mark-as-dispatched',
        {},
      );

      // 3. Warning was logged for the partner dispatch failure
      expect(warnSpy).toHaveBeenCalledWith(
        'Could not mark the other order order-2 as dispatched',
        expect.any(Error),
      );

      // 4. Primary order-1 was still marked as dispatched!
      expect(mockPost).toHaveBeenNthCalledWith(
        3,
        'deliveries/order-1/mark-as-dispatched',
        {},
      );

      warnSpy.mockRestore();
    });

    it('when marking primary order as dispatched fails, acceptOrder resolves and logs a warning (row 80 review)', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const dispatchError = new Error('Primary dispatch failed');
      const mockPost = jest.fn().mockImplementation((url: string) => {
        if (url === 'deliveries/order-1/mark-as-dispatched') {
          return Promise.reject(dispatchError);
        }
        return Promise.resolve({ data: { result: 'ok' } });
      });
      const client = { post: mockPost } as unknown as UClient;
      const service = orderService(client);

      await expect(
        service.acceptOrder({
          id: 'order-1',
          partnerId: 'order-2',
          automatic: false,
        }),
      ).resolves.toEqual({ data: null, error: null });

      expect(warnSpy).toHaveBeenCalledWith(
        'Could not mark order order-1 as dispatched',
        dispatchError,
      );
      warnSpy.mockRestore();
    });

    it('when both partner and primary dispatch fail, acceptOrder still resolves and logs both warnings', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const partnerError = new Error('Partner dispatch failed');
      const primaryError = new Error('Primary dispatch failed');
      const mockPost = jest.fn().mockImplementation((url: string) => {
        if (url === 'deliveries/order-2/mark-as-dispatched') {
          return Promise.reject(partnerError);
        }
        if (url === 'deliveries/order-1/mark-as-dispatched') {
          return Promise.reject(primaryError);
        }
        return Promise.resolve({ data: { result: 'ok' } });
      });
      const client = { post: mockPost } as unknown as UClient;
      const service = orderService(client);

      await expect(
        service.acceptOrder({
          id: 'order-1',
          partnerId: 'order-2',
          automatic: false,
        }),
      ).resolves.toEqual({ data: null, error: null });

      expect(warnSpy).toHaveBeenCalledWith(
        'Could not mark the other order order-2 as dispatched',
        partnerError,
      );
      expect(warnSpy).toHaveBeenCalledWith(
        'Could not mark order order-1 as dispatched',
        primaryError,
      );
      warnSpy.mockRestore();
    });
  });
});
