import {
  Keyboard,
  KeyboardEvent,
  KeyboardEventListener,
  KeyboardEventName,
  TextInput,
} from 'react-native';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { useWritingNote } from './useWritingNote';

type WatchedKeyboardEvent = 'keyboardDidShow' | 'keyboardDidHide';

// Captures handlers registered via Keyboard.addListener so tests can trigger
// keyboard show/hide events directly and verify listener cleanup on unmount.
function spyOnKeyboardListeners() {
  const handlers: Partial<Record<WatchedKeyboardEvent, KeyboardEventListener>> =
    {};
  const removeSpies: Partial<Record<WatchedKeyboardEvent, jest.Mock>> = {};

  const addListenerSpy = jest
    .spyOn(Keyboard, 'addListener')
    .mockImplementation(
      (eventName: KeyboardEventName, handler: KeyboardEventListener) => {
        const remove = jest.fn();
        if (
          eventName === 'keyboardDidShow' ||
          eventName === 'keyboardDidHide'
        ) {
          handlers[eventName] = handler;
          removeSpies[eventName] = remove;
        }
        return { remove } as any;
      },
    );

  return {
    addListenerSpy,
    emit: (eventName: WatchedKeyboardEvent) => {
      handlers[eventName]?.({} as KeyboardEvent);
    },
    getRemoveSpy: (eventName: WatchedKeyboardEvent) => removeSpies[eventName],
  };
}

describe('useWritingNote (row 234, review ruling)', () => {
  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('starts with writing set to false', () => {
    spyOnKeyboardListeners();

    const { result } = renderHook(() => useWritingNote());

    expect(result.current.writing).toBe(false);
    expect(result.current.noteRef.current).toBeNull();
  });

  it('sets writing to true on focus and back to false on blur', () => {
    spyOnKeyboardListeners();

    const { result } = renderHook(() => useWritingNote());

    act(() => {
      result.current.onFocus();
    });
    expect(result.current.writing).toBe(true);

    act(() => {
      result.current.onBlur();
    });
    expect(result.current.writing).toBe(false);
  });

  it('sets writing to false when keyboardDidHide fires even if the note box keeps focus', () => {
    const keyboard = spyOnKeyboardListeners();

    const { result } = renderHook(() => useWritingNote());

    // Simulate a focused TextInput (like Android after the back gesture hides the keyboard).
    (result.current.noteRef as { current: TextInput | null }).current = {
      isFocused: jest.fn(() => true),
    } as unknown as TextInput;

    act(() => {
      result.current.onFocus();
    });
    expect(result.current.writing).toBe(true);

    // Keyboard closes without firing onBlur.
    act(() => {
      keyboard.emit('keyboardDidHide');
    });
    expect(result.current.writing).toBe(false);
  });

  it('sets writing back to true on keyboardDidShow when noteRef.current.isFocused() is true', () => {
    const keyboard = spyOnKeyboardListeners();

    const { result } = renderHook(() => useWritingNote());

    const isFocusedMock = jest.fn(() => true);
    (result.current.noteRef as { current: TextInput | null }).current = {
      isFocused: isFocusedMock,
    } as unknown as TextInput;

    // Focus -> hide keyboard -> show keyboard again over the still-focused input.
    act(() => {
      result.current.onFocus();
    });
    act(() => {
      keyboard.emit('keyboardDidHide');
    });
    expect(result.current.writing).toBe(false);

    act(() => {
      keyboard.emit('keyboardDidShow');
    });
    expect(isFocusedMock).toHaveBeenCalled();
    expect(result.current.writing).toBe(true);
  });

  it('leaves writing false on keyboardDidShow when noteRef.current is not focused', () => {
    const keyboard = spyOnKeyboardListeners();

    const { result } = renderHook(() => useWritingNote());

    const isFocusedMock = jest.fn(() => false);
    (result.current.noteRef as { current: TextInput | null }).current = {
      isFocused: isFocusedMock,
    } as unknown as TextInput;

    act(() => {
      keyboard.emit('keyboardDidShow');
    });
    expect(isFocusedMock).toHaveBeenCalled();
    expect(result.current.writing).toBe(false);
  });

  it('leaves writing false on keyboardDidShow when noteRef.current is null (not mounted yet)', () => {
    const keyboard = spyOnKeyboardListeners();

    const { result } = renderHook(() => useWritingNote());
    expect(result.current.noteRef.current).toBeNull();

    act(() => {
      keyboard.emit('keyboardDidShow');
    });
    expect(result.current.writing).toBe(false);
  });

  it('removes both keyboard listeners on unmount', () => {
    const keyboard = spyOnKeyboardListeners();

    const { unmount } = renderHook(() => useWritingNote());

    const showRemove = keyboard.getRemoveSpy('keyboardDidShow');
    const hideRemove = keyboard.getRemoveSpy('keyboardDidHide');
    expect(showRemove).toBeDefined();
    expect(hideRemove).toBeDefined();
    expect(showRemove).not.toHaveBeenCalled();
    expect(hideRemove).not.toHaveBeenCalled();

    unmount();

    expect(showRemove).toHaveBeenCalledTimes(1);
    expect(hideRemove).toHaveBeenCalledTimes(1);
  });
});
