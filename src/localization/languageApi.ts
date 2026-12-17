import { client } from '@app/services/Client';
import { queryClient } from '@app/services/queryClient';
import { QueryKeys } from '@app/utilities/queryKeys';
import { currentLanguage, type AppLanguage } from './appLanguage';

// What the server words in the rider's saved language: the drop off area (spec 0072) of an offer, a job, an
// Earnings month and one delivery's detail. The app words the rest itself, gets both languages at once (chat
// replies, removal reasons), or sends the language with the request (how it works, what changed). The chat's
// "Reported: ..." line is the server's too, but it is stored as it was written, so asking again would not change it.
const WORDED_BY_THE_SERVER = [
  QueryKeys.newOrders,
  QueryKeys.inProgressOrders,
  QueryKeys.earningsMonth,
  QueryKeys.earningsDelivery,
  // The one time privacy notice, worded in the rider's language (review of spec 0078 slice 4).
  QueryKeys.riderPrivacyNotice,
];

// Spec 0054 (AC-1): `PUT courier/v1/courier/language` with { language }, stored as the rider's
// `User.language`, which the server words mails in. The phone's own choice always wins: it is sent
// when the rider picks one in Settings and again after every login (decision 47.34).
export const putCourierLanguage = async (
  language: AppLanguage,
): Promise<void> => {
  await client.put('courier/language', { language });
  // Row 284: the server has the new language now, so what it worded in the old one is asked for again. Not
  // awaited: the language is saved, whatever these reads do. A failed send above throws before this line.
  WORDED_BY_THE_SERVER.forEach(key =>
    queryClient.invalidateQueries({ queryKey: [key] }),
  );
};

/** After a login: tell the server the language this phone shows. Never fails the login. */
export const sendLanguageToServer = (): void => {
  putCourierLanguage(currentLanguage()).catch(error =>
    console.log('Could not send the language to the server', error),
  );
};
