import { act, renderHook } from '@testing-library/react-native';
import { Keyboard } from 'react-native';
import { useKeyboardShown } from './useKeyboardShown';

// Spec 0087 (AC-10, review fix): the sheet makes room while the rider types.
describe('useKeyboardShown', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('follows the keyboard and removes its listeners on unmount', () => {
    const listeners: Record<string, () => void> = {};
    const removes: jest.Mock[] = [];
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, handler) => {
      listeners[event] = handler as () => void;
      const remove = jest.fn();
      removes.push(remove);
      return { remove } as any;
    });
    const { result, unmount } = renderHook(() => useKeyboardShown());
    expect(result.current).toBe(false);

    act(() => listeners.keyboardDidShow());
    expect(result.current).toBe(true);
    act(() => listeners.keyboardDidHide());
    expect(result.current).toBe(false);

    unmount();
    expect(removes).toHaveLength(2);
    removes.forEach(remove => expect(remove).toHaveBeenCalledTimes(1));
  });
});
