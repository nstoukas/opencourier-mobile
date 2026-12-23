import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useTranslation } from 'react-i18next';
import { ImageIcon } from 'phosphor-react-native/src/icons/Image';
import { Button, ButtonType } from '@app/components/Button/Button';
import { ChoiceGroup } from '@app/components/ChoiceGroup/ChoiceGroup';
import { FormFailure } from '@app/components/FormFailure/FormFailure';
import { FormPage } from '@app/components/FormPage/FormPage';
import { OrderLine } from '@app/components/OrderLine/OrderLine';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { SentPage } from '@app/components/SentPage/SentPage';
import { TextField } from '@app/components/TextField/TextField';
import { useFileComplaint } from '@app/hooks/useComplaints';
import { useFormOutcome } from '@app/hooks/useFormOutcome';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { tidyPickedPhotos } from '@app/services/complaintPhotoFiles';
import {
  COMPLAINT_PHOTO_MAX_BYTES,
  ComplaintPhoto,
  FileComplaintInput,
} from '@app/services/complaintService';
import { pageStyles } from '@app/styles/page';
import { color, radius, space } from '@app/styles/theme';
import { ComplaintCategory } from '@app/types/types';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_TEXT_MAX_LENGTH,
  complaintCategoryKey,
} from '@app/utilities/complaints';

type Props = MainScreenProp<MainScreens.FileComplaint>;

// Who a rider can complain about: the restaurant or the customer, never another rider (row 83).
type RiderAbout = FileComplaintInput['about'];
const ABOUT_CHOICES: { about: RiderAbout; label: string }[] = [
  { about: 'RESTAURANT', label: 'translations:complaint_about_restaurant' },
  { about: 'CUSTOMER', label: 'translations:complaint_about_customer' },
];

// Spec 0052 (AC-2): the rider complains about the restaurant or the customer of one of their jobs,
// opened from the job in Earnings (its two month reach is the filing window, cross check 11). Only the
// co-op reads it: the restaurant is not told (cross check 5) and the customer is never contacted.
// Slice 2: one optional photo from the gallery. On Android the picker is the system Photo Picker, so the
// app needs no storage permission and sees only the photo the rider picks; there is no camera here
// (row 18 removed it). The picker hands back a JPEG at most 1600 px on a side at quality 0.8 (a PNG
// stays a PNG); the server checks it again and removes all metadata before keeping it.
export const FileComplaint = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const { deliveryId, deliveryLabel } = route.params;
  const { failure, sent, tellFailure, tellSent, clearFailure } =
    useFormOutcome();
  const send = useFileComplaint(tellSent, tellFailure);
  const [about, setAbout] = useState<RiderAbout | null>(null);
  const [category, setCategory] = useState<ComplaintCategory | null>(null);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<ComplaintPhoto | null>(null);

  const trimmed = text.trim();
  const canSend =
    !!about && !!category && trimmed.length > 0 && !send.isPending;

  const chooseAbout = (next: RiderAbout) => {
    // Each party has its own categories, so a category picked for the other one is cleared.
    if (next !== about) {
      setCategory(null);
    }
    setAbout(next);
    clearFailure();
  };

  // Row 83 review: the picker's copy of a photo leaves the phone once it is not needed. On leaving the
  // form without sending it goes here; after a filing the hook removes it. A ref (a value React keeps
  // between draws without drawing again) lets the cleanup read the latest photo and sending state.
  const latest = useRef({ photo, sending: send.isPending });
  latest.current = { photo, sending: send.isPending };
  useEffect(
    () => () => {
      if (!latest.current.sending) {
        tidyPickedPhotos(latest.current.photo?.uri);
      }
    },
    [],
  );

  const removePhoto = () => {
    tidyPickedPhotos(photo?.uri);
    setPhoto(null);
    clearFailure();
  };

  // Opens the gallery for one photo.
  const pickPhoto = async () => {
    clearFailure();
    let result;
    try {
      result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.8,
        includeBase64: false,
        includeExtra: false,
      });
    } catch {
      // The library answers with an errorCode today; this only keeps a rejection off the button press.
      tellFailure({ title: t('translations:complaint_photo_failed') });
      return;
    }
    if (result.didCancel) {
      return;
    }
    const asset = result.assets?.[0];
    if (result.errorCode || !asset?.uri) {
      // The code only: an error message can carry a file path.
      console.log('Could not pick a complaint photo', result.errorCode);
      tellFailure({ title: t('translations:complaint_photo_failed') });
      return;
    }
    if (asset.fileSize && asset.fileSize > COMPLAINT_PHOTO_MAX_BYTES) {
      tidyPickedPhotos(asset.uri);
      tellFailure({ title: t('translations:complaint_photo_too_big') });
      return;
    }
    // Android's picker writes two files; every one but the photo itself goes now.
    tidyPickedPhotos(undefined, asset.uri);
    const isPng = asset.type === 'image/png';
    setPhoto({
      uri: asset.uri,
      type: isPng ? 'image/png' : 'image/jpeg',
      name: isPng ? 'photo.png' : 'photo.jpg',
    });
  };

  const onSend = () => {
    if (!about || !category || !canSend) {
      return;
    }
    clearFailure();
    send.mutate({ deliveryId, about, category, text: trimmed, photo });
  };

  const goBack = () => navigation.goBack();

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader title={t('translations:complaint_title')} onBack={goBack} />
      {sent ? (
        <SentPage
          words={sent}
          button={{
            title: t('translations:session_notice_ok'),
            onPress: goBack,
          }}
        />
      ) : (
        <FormPage
          message={failure ? <FormFailure words={failure} /> : null}
          button={{
            title: t('translations:complaint_send'),
            onPress: onSend,
            disabled: !canSend,
            busy: send.isPending,
          }}>
          <OrderLine text={deliveryLabel} />
          <ChoiceGroup
            question={t('translations:complaint_who')}
            choices={ABOUT_CHOICES.map(item => ({
              value: item.about,
              title: t(item.label),
              testID: `complaint-about-${item.about}`,
            }))}
            chosen={about}
            onChoose={chooseAbout}
            disabled={send.isPending}
          />
          {about ? (
            <>
              <ChoiceGroup
                question={t('translations:complaint_what_happened')}
                choices={COMPLAINT_CATEGORIES[about].map(code => ({
                  value: code,
                  title: t(complaintCategoryKey(code)),
                  testID: `complaint-category-${code}`,
                }))}
                chosen={category}
                onChoose={code => {
                  setCategory(code);
                  clearFailure();
                }}
                disabled={send.isPending}
              />
              <TextField
                label={t('translations:complaint_text_label')}
                hint={t(
                  about === 'CUSTOMER'
                    ? 'translations:complaint_only_coop_customer'
                    : 'translations:complaint_only_coop_restaurant',
                )}
                value={text}
                onChangeText={next => {
                  setText(next);
                  clearFailure();
                }}
                editable={!send.isPending}
                multiline
                autoCapitalize="sentences"
                maxLength={COMPLAINT_TEXT_MAX_LENGTH}
                testID="complaint-text"
              />
              {photo ? (
                <View style={styles.photo}>
                  <Image
                    source={{ uri: photo.uri }}
                    style={styles.thumb}
                    accessibilityIgnoresInvertColors
                    testID="complaint-photo-thumb"
                  />
                  <View style={styles.photoSide}>
                    <Text style={pageStyles.body}>
                      {t('translations:complaint_photo_attached')}
                    </Text>
                    <Button
                      type={ButtonType.white}
                      title={t('translations:complaint_remove_photo')}
                      disabled={send.isPending}
                      onPress={removePhoto}
                    />
                  </View>
                </View>
              ) : (
                <Button
                  type={ButtonType.white}
                  title={t('translations:complaint_add_photo')}
                  icon={ImageIcon}
                  iconPosition="left"
                  disabled={send.isPending}
                  onPress={pickPhoto}
                />
              )}
              <Text style={pageStyles.small}>
                {t('translations:complaint_photo_hint')}
              </Text>
            </>
          ) : null}
        </FormPage>
      )}
    </ScreenSafeArea>
  );
};

const THUMB_SIZE = space['12'] * 2;

const styles = StyleSheet.create({
  photo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: radius.lg,
    backgroundColor: color.muted,
  },
  photoSide: {
    flex: 1,
    gap: space['2'],
  },
});
