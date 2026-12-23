import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { isNewAnswer } from '@app/hooks/useReviewRequests';
import { useReviewSeen } from './reviewSeen';

// Spec 0089 (AC-19): until the phone's list has loaded, no answer may be called new.
describe('useReviewSeen before the list has loaded', () => {
  it('is undefined, not an empty list, and then the stored ids', async () => {
    let finishRead: (raw: string) => void = () => {};
    jest
      .spyOn(AsyncStorage, 'getItem')
      .mockImplementation(() => new Promise(resolve => (finishRead = resolve)));

    const { result } = renderHook(() => useReviewSeen());
    expect(result.current).toBeUndefined();

    await act(async () => {
      finishRead(JSON.stringify(['a1']));
    });
    expect(result.current).toEqual(['a1']);
  });

  it('isNewAnswer is false for an answer while the list is unknown', () => {
    const request = { id: 'a1', status: 'ANSWERED' } as any;

    expect(isNewAnswer(request, undefined)).toBe(false);
    expect(isNewAnswer(request, [])).toBe(true);
    expect(isNewAnswer(request, ['a1'])).toBe(false);
  });
});
