import { act, cleanup, renderHook } from '@testing-library/react-native';
import {
  addDonePay,
  clearDoneNotice,
  setDoneNotice,
  useDoneNotice,
} from './doneNotice';

// Spec 0087 (AC-11 to AC-13): one notice, the newest, and its pay only while it is still that job's.
describe('doneNotice store', () => {
  const euros = (cents: number) => ({ cents, currencyCode: 'EUR' });
  let done: { current: ReturnType<typeof useDoneNotice> };

  beforeEach(() => {
    clearDoneNotice();
    done = renderHook(() => useDoneNotice()).result;
  });

  afterEach(() => {
    cleanup();
    clearDoneNotice();
  });

  const delivered = (deliveryId: string) =>
    act(() => setDoneNotice({ kind: 'delivered', deliveryId }));
  const pay = (deliveryId: string, cents: number) =>
    act(() => addDonePay(deliveryId, euros(cents)));

  it('adds the pay to the delivered notice of that job', () => {
    delivered('del-a');
    pay('del-a', 338);
    expect(done.current).toEqual({
      kind: 'delivered',
      deliveryId: 'del-a',
      pay: euros(338),
    });
  });

  it('keeps only the newest, and the older job late pay does not reach it (critical)', () => {
    delivered('del-a');
    delivered('del-b');
    pay('del-a', 338);
    expect(done.current).toEqual({ kind: 'delivered', deliveryId: 'del-b' });
  });

  it('a late pay does not bring back a closed notice', () => {
    delivered('del-a');
    act(() => clearDoneNotice());
    pay('del-a', 338);
    expect(done.current).toBeNull();
  });

  it('a late pay is not put on a food notice of the same job', () => {
    act(() => setDoneNotice({ kind: 'food-returned', deliveryId: 'del-a' }));
    pay('del-a', 338);
    expect(done.current).toEqual({
      kind: 'food-returned',
      deliveryId: 'del-a',
    });
  });

  it.each([0, -10])('says no money for a pay of %i cents (critical)', cents => {
    delivered('del-a');
    pay('del-a', cents);
    expect(done.current).toEqual({ kind: 'delivered', deliveryId: 'del-a' });
  });
});
