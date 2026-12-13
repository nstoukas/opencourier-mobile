import { hasServerText, renderServerText } from '@app/localization/serverText';

// Row 263: the admin's own words for a stop ("road closed at the port"), sent as `reasonText` among the sentence's
// values when they wrote some, else ''. They are shown as written, never translated.
export const stopReasonText = (
  params: Record<string, unknown> | null | undefined,
): string =>
  typeof params?.reasonText === 'string' ? params.reasonText.trim() : '';

// Spec 0014 and row 207: a dispatch stop's sentence, built on the server, said in the rider's language from its code
// (a key of `server.notice`) when the app has a text for it (spec 0054, AC-6), else the server's English `message`.
// The Home banner and the stop notice both word it here, so they never disagree. Row 263: the admin's written
// reason follows the sentence, as the server's English already has it.
export const dispatchStopSentence = (stop: {
  message: string;
  messageCode?: string | null;
  messageParams?: Record<string, unknown> | null;
}): string => {
  if (
    !stop.messageCode ||
    !hasServerText(`server.notice.${stop.messageCode}`)
  ) {
    return stop.message;
  }
  const sentence = renderServerText(
    `server.notice.${stop.messageCode}`,
    stop.messageParams ?? undefined,
  );
  const reasonText = stopReasonText(stop.messageParams);
  // Row 263 ruling: joined with a colon, the sentence's closing full stop dropped, as the backend's English does.
  return reasonText
    ? `${sentence.replace(/\.\s*$/, '')}: ${reasonText}`
    : sentence;
};
