import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useStillOpen } from '@app/hooks/useStillOpen';
import { refusalText } from '@app/localization/serverText';
import {
  fetchSignedInPhones,
  SignedInPhones,
  signOutOtherPhones,
} from '@app/services/account/accountApi';
import { errorCodeOf } from '@app/services/account/sessionEndNotice';
import { showDialog } from '@app/services/dialog';
import { QueryKeys } from '@app/utilities/queryKeys';

const KEY = [QueryKeys.signedInPhones];

// Spec 0117: the phones signed in to the rider's own account, and signing out the others.
export const useSignedInPhones = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const stillOpen = useStillOpen();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | undefined>(undefined);
  // Read on each visit, never saved on the phone (it is not in the persisted queries).
  const query = useQuery({
    queryKey: KEY,
    queryFn: fetchSignedInPhones,
    gcTime: 0,
    staleTime: 0,
  });
  const others = query.data ? query.data.total - 1 : 0;

  const signOutOthers = async () => {
    setBusy(true);
    setFailed(undefined);
    try {
      await signOutOtherPhones();
      // Only this phone is left, said here too in case the read below gets no answer.
      queryClient.setQueryData<SignedInPhones>(KEY, old => {
        const logins = old?.logins.filter(phone => phone.isThisPhone) ?? [];
        return old && { total: logins.length, logins };
      });
    } catch (error) {
      const refusal = errorCodeOf(error);
      const status = (error as { response?: { status?: number } })?.response
        ?.status;
      // An open SOS is the server's own sentence. After a 401 the session's own notice says why.
      const why =
        refusal.code === 'SIGN_OUT_DURING_SOS'
          ? refusalText(refusal)
          : t('translations:signed_in_phones_sign_out_failed');
      if (status !== 401) {
        if (stillOpen()) {
          setFailed(why);
        } else {
          // The rider went back before the answer came.
          showDialog({ title: why });
        }
      }
    } finally {
      await queryClient.invalidateQueries({ queryKey: KEY });
      setBusy(false);
    }
  };

  const askSignOutOthers = () =>
    showDialog({
      title: t('translations:signed_in_phones_question', { count: others }),
      buttons: [
        {
          text: t('translations:signed_in_phones_sign_out'),
          tone: 'destructive',
          onPress: signOutOthers,
        },
        { text: t('translations:cancel'), tone: 'cancel' },
      ],
    });

  // A sign out can work and its answer get lost. The list then shows only this phone, and the list is right.
  const failedNow = others > 0 ? failed : undefined;

  return { query, others, busy, failed: failedNow, askSignOutOthers };
};
