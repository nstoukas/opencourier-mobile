import { useEffect, useRef, useState } from 'react';
import { Keyboard, TextInput } from 'react-native';

// Row 234: true while the rider writes a note, so a form can repeat the choice above it.
// Blur alone is not enough (row 234 review): Android's back gesture closes the keyboard and
// leaves the box focused, so no blur comes. The keyboard hiding ends the writing too, and the
// keyboard coming back over the still focused box starts it again.
export const useWritingNote = () => {
  // A handle on the note box, to ask whether it still has focus when the keyboard shows.
  const noteRef = useRef<TextInput>(null);
  const [writing, setWriting] = useState(false);

  // useEffect runs after the screen is drawn; the function it returns runs when the screen
  // goes away, and here it removes the keyboard listeners again.
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      if (noteRef.current?.isFocused()) {
        setWriting(true);
      }
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () =>
      setWriting(false),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  return {
    noteRef,
    writing,
    onFocus: () => setWriting(true),
    onBlur: () => setWriting(false),
  };
};
