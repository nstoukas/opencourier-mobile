import { hasServerText, renderServerText } from '@app/localization/serverText';

// Spec 0014 and row 207: a dispatch stop's sentence, built on the server, said in the rider's language from its code
// (a key of `server.notice`) when the app has a text for it (spec 0054, AC-6), else the server's English `message`.
// The Home banner and the stop notice both word it here, so they never disagree.
export const dispatchStopSentence = (stop: {
  message: string;
  messageCode?: string | null;
  messageParams?: Record<string, unknown> | null;
}): string =>
  stop.messageCode && hasServerText(`server.notice.${stop.messageCode}`)
    ? renderServerText(
        `server.notice.${stop.messageCode}`,
        stop.messageParams ?? undefined,
      )
    : stop.message;
