// Row 237 (test round F14, "Εφτασα", "Ηχος"): in Roboto, Android's font, the Greek capitals Έ, Ή, Ί and Ύ
// draw their accent left of where the letter starts (a negative left side bearing, up to 0.07 of the
// font size), and Android cuts every text at its own left edge, so a label that starts with one of them
// lost its accent. Greek capitals keep their accent in ordinary text, so this is a cut, not a spelling
// rule. A hair space (0.1 of the font size in Roboto, wider than the overhang) in front makes room.
// Screen readers skip it, and React Native Testing Library trims it when matching text.
// Written as an escape so it shows: the character itself is invisible, and an editor could swap it for a plain space.
const HAIR_SPACE = '\u200A';
const OVERHANGING_CAPITAL = /^[ΈΉΊΎ]/;

/** The text with room in front for an accent that hangs left of its first letter. */
export const withRoomForAccent = (text: string): string =>
  OVERHANGING_CAPITAL.test(text) ? `${HAIR_SPACE}${text}` : text;
