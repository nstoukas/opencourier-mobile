import { act, renderHook } from '@testing-library/react-native';
import * as dialog from '@app/services/dialog';
import { useFormOutcome } from './useFormOutcome';

// Spec 0091 (AC-5, AC-6): in the page while the rider is on it, in the dialog once they left.
describe('useFormOutcome', () => {
  let openDialog: jest.SpyInstance;

  beforeEach(() => {
    openDialog = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
  });
  afterEach(() => openDialog.mockRestore());

  const words = { title: 'Title', line: 'Line' };

  it('keeps what came of the send for the page', () => {
    const { result } = renderHook(() => useFormOutcome());

    act(() => result.current.tellFailure(words));
    expect(result.current.failure).toEqual(words);
    act(() => result.current.clearFailure());
    expect(result.current.failure).toBeNull();
    act(() => result.current.tellSent(words));
    expect(result.current.sent).toEqual(words);
    expect(openDialog).not.toHaveBeenCalled();
  });

  it.each(['tellFailure', 'tellSent'] as const)(
    '%s after the page was left says the same words in the dialog',
    name => {
      const { result, unmount } = renderHook(() => useFormOutcome());
      const tell = result.current[name];
      unmount();
      tell(words);

      expect(openDialog.mock.calls).toEqual([
        [{ title: 'Title', body: 'Line' }],
      ]);
    },
  );
});
