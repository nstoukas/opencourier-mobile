// Spec 0085 (AC-10): how long the "This offer has ended" notice stays.
import { act, cleanup, renderHook } from '@testing-library/react-native';
import {
  clearOfferAnswerResult,
  setEndedOffer,
} from '@app/services/offerAnswerResult';
import { useEndedOfferNotice } from './useEndedOfferNotice';

describe('useEndedOfferNotice (spec 0085, AC-10)', () => {
  const ended = { id: 'gone', title: 'This offer has ended' };

  afterEach(() => {
    cleanup();
    act(() => clearOfferAnswerResult());
  });

  const mount = (ids: string[]) =>
    renderHook((orderKeys: string[]) => useEndedOfferNotice(orderKeys), {
      initialProps: ids,
    });

  const end = () => act(() => setEndedOffer(ended));

  it('stays while the orders already on the phone stay or leave', () => {
    const { result, rerender } = mount(['job-1', 'offer-2']);
    end();

    expect(result.current).toEqual(ended);
    rerender(['job-1', 'offer-2']);
    rerender(['offer-2']);
    rerender([]);
    expect(result.current).toEqual(ended);
  });

  it('goes when an order that was not there arrives', () => {
    const { result, rerender } = mount(['job-1']);
    end();

    rerender(['job-1', 'offer-new']);

    expect(result.current).toBeNull();
  });

  it('the same order offered again, with a new offeredAt, is new', () => {
    const { result, rerender } = mount(['gone@10:00', 'job-1']);
    end();
    rerender(['job-1']);

    rerender(['gone@11:00', 'job-1']);

    expect(result.current).toBeNull();
  });

  it('a second notice counts what is on the phone from when it was made', () => {
    const { result, rerender } = mount([]);
    end();
    rerender(['offer-new']);
    expect(result.current).toBeNull();

    act(() => setEndedOffer({ id: 'gone-2', title: 'Ended' }));
    rerender(['offer-new']);

    expect(result.current?.id).toBe('gone-2');
  });

  it('a newer ended offer takes the place of the older one', () => {
    const { result } = mount([]);
    end();
    act(() => setEndedOffer({ id: 'gone-2', title: 'Another sentence' }));

    expect(result.current).toEqual({
      id: 'gone-2',
      title: 'Another sentence',
    });
  });
});
