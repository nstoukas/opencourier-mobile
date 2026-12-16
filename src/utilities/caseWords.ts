// Spec 0078 (AC-7): the co-op erases what people wrote in a complaint or a request some time after it closes. The
// server then sends the text empty, with the day it was erased. These two say what stands in its place.

type Translate = (key: string) => string;

// What a place on a card shows: someone's words, or that they were erased.
export type CaseWords = { text: string; erased: boolean };

// Null when there is nothing to show: nobody wrote there. `erasedAt` is missing from an older server.
export const caseWords = (
  text: string | null | undefined,
  erasedAt: string | null | undefined,
): CaseWords | null => {
  if (erasedAt) {
    return { text: '', erased: true };
  }
  return text ? { text, erased: false } : null;
};

// Dispatch's sentence on a job's card: one line, opened by a tap. Erased words have nothing to open.
export const noteOnJob = (
  text: string | null | undefined,
  erasedAt: string | null | undefined,
  t: Translate,
): { note: string | undefined; opens: boolean } => {
  const words = caseWords(text?.trim(), erasedAt);
  return {
    note: words?.erased ? t('translations:text_erased') : words?.text,
    opens: !!words && !words.erased,
  };
};
