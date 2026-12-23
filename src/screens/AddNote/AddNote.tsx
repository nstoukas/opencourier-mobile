import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { AddressNotesRules } from '@app/components/AddressNotesRules/AddressNotesRules';
import { FoldedPart } from '@app/components/FoldedPart/FoldedPart';
import { FormFailure } from '@app/components/FormFailure/FormFailure';
import { FormPage } from '@app/components/FormPage/FormPage';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { TextField } from '@app/components/TextField/TextField';
import {
  isPersonalDataWarning,
  noteFailureKey,
} from '@app/hooks/useAddressNotes';
import { useFormOutcome } from '@app/hooks/useFormOutcome';
import { useJobContact } from '@app/hooks/useJobContact';
import { RootScreen, RootScreenProp } from '@app/navigation/types';
import {
  hasSeenAddressNotesRules,
  markAddressNotesRulesSeen,
} from '@app/services/addressNotesRules';
import { showDialog } from '@app/services/dialog';
import { services } from '@app/services/service';
import { pageStyles } from '@app/styles/page';
import { space } from '@app/styles/theme';
import { looksLikePersonalData } from '@app/utilities/addressNotes/personalDataCheck';
import { QueryKeys } from '@app/utilities/queryKeys';

type Props = RootScreenProp<RootScreen.AddNoteModal>;

// The server's limit for a note (spec 0053, AC-2).
export const ADDRESS_NOTE_MAX_LENGTH = 255;

// A sheet takes about 0.3 s to slide away.
const KEYBOARD_AFTER_SHEET_MS = 500;

// Spec 0053: a rider's note about one stop of a job they hold (AC-2), or an edit of their own note.
// Before sending, the app checks the text for a name, phone or email and asks Edit or Save anyway
// (AC-4); the server checks again and answers 422 for a note sent without the confirmation. The
// first time a rider adds a note the rules come first (AC-8). A page of its own since spec 0091 (AC-14).
export const AddNote = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { deliveryId, stop, noteToEdit, place } = route.params;
  const { data: contact } = useJobContact(false);
  const { failure, tellFailure, clearFailure, stillOpen } = useFormOutcome();
  const [note, setNote] = useState<string>(noteToEdit?.note ?? '');
  const [saving, setSaving] = useState(false);
  // null while the phone is still reading whether the rules were seen.
  const [showRules, setShowRules] = useState<boolean | null>(
    noteToEdit ? false : null,
  );

  useEffect(() => {
    if (noteToEdit) {
      return;
    }
    let cancelled = false;
    hasSeenAddressNotesRules().then(seen => {
      if (!cancelled) {
        setShowRules(!seen);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [noteToEdit]);

  const onRulesRead = () => {
    setShowRules(false);
    markAddressNotesRulesSeen().catch(() => undefined);
  };

  const send = async (confirmed: boolean) => {
    const text = note.trim();
    setSaving(true);
    clearFailure();
    try {
      if (noteToEdit) {
        await services.commentService.updateComment({
          id: noteToEdit.id,
          note: text,
          confirmed,
        });
      } else if (deliveryId && stop) {
        await services.commentService.createComment({
          deliveryId,
          stop,
          note: text,
          ...(confirmed ? { confirmed: true } : {}),
        });
      }
      await queryClient.invalidateQueries({
        queryKey: [QueryKeys.inProgressOrders],
      });
      if (stillOpen()) {
        navigation.goBack();
      }
    } catch (error) {
      if (isPersonalDataWarning(error)) {
        // The server's copy of the check found something this phone's did not (an older app).
        if (stillOpen()) {
          warn();
        } else {
          // The rider left before the answer: nothing to edit any more, so it only says the note was not kept.
          tellFailure({
            title: t('translations:address_note_failed_title'),
            line: t('translations:address_note_warning'),
          });
        }
      } else {
        // Row 82 review: a 404 is a job handed back or a note deleted meanwhile, not a connection problem.
        const key = noteFailureKey(
          error,
          noteToEdit
            ? 'translations:address_note_gone'
            : 'translations:address_note_job_gone',
        );
        tellFailure({
          title: t('translations:address_note_failed_title'),
          line: t(
            key === 'translations:address_note_failed'
              ? 'translations:address_note_save_failed'
              : key,
          ),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  // AC-4: Edit, back and a tap outside keep the page open and send nothing; Save anyway sends it with the
  // rider's confirmation.
  const warn = () =>
    showDialog({
      title: t('translations:address_note_warning_title'),
      body: t('translations:address_note_warning'),
      buttons: [
        { text: t('translations:address_note_warning_edit') },
        {
          text: t('translations:address_note_warning_save'),
          tone: 'quiet',
          onPress: () => {
            send(true).catch(() => undefined);
          },
        },
      ],
    });

  const onSave = () => {
    if (looksLikePersonalData(note)) {
      warn();
      return;
    }
    send(false).catch(() => undefined);
  };

  const canSave = note.trim().length > 0 && !saving;

  // Not `autoFocus`: the notes sheet this page is opened from is still closing then, and Android shows no
  // keyboard for a box that took the focus meanwhile.
  const noteRef = useRef<TextInput>(null);
  useEffect(() => {
    if (showRules !== false) {
      return;
    }
    const timer = setTimeout(
      () => noteRef.current?.focus(),
      KEYBOARD_AFTER_SHEET_MS,
    );
    return () => clearTimeout(timer);
  }, [showRules]);

  const goBack = () => navigation.goBack();
  const rules = (
    <AddressNotesRules retentionDays={contact?.addressNoteRetentionDays} />
  );

  if (showRules) {
    return (
      <ScreenSafeArea style={pageStyles.screen}>
        <ScreenHeader
          title={t('translations:address_note_rules_title')}
          onBack={goBack}
        />
        <FormPage
          button={{
            title: t('translations:address_note_rules_ok'),
            onPress: onRulesRead,
          }}>
          {rules}
        </FormPage>
      </ScreenSafeArea>
    );
  }
  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t(
          noteToEdit
            ? 'translations:address_note_title_edit'
            : 'translations:address_note_title',
        )}
        onBack={goBack}
      />
      {/* null: the phone is still reading whether the rules were seen, for a moment. */}
      {showRules === false ? (
        <FormPage
          message={failure ? <FormFailure words={failure} /> : null}
          button={{
            title: t('translations:save'),
            onPress: onSave,
            disabled: !canSave,
            busy: saving,
          }}>
          {place ? <Text style={pageStyles.body}>{place}</Text> : null}
          <TextField
            ref={noteRef}
            label={t('translations:address_note_label')}
            hint={t('translations:address_note_hint')}
            value={note}
            onChangeText={text => {
              setNote(text);
              clearFailure();
            }}
            editable={!saving}
            multiline
            autoCapitalize="sentences"
            maxLength={ADDRESS_NOTE_MAX_LENGTH}
            testID="address-note-input"
          />
          {/* In place, so reading them never costs the rider what they typed. */}
          <View style={styles.rules}>
            <FoldedPart
              title={t('translations:address_note_rules_title')}
              testID="address-note-rules-part">
              {rules}
            </FoldedPart>
          </View>
        </FormPage>
      ) : null}
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  // A folded part has its own side room: it runs from edge to edge of the page.
  rules: {
    marginHorizontal: -space['4'],
  },
});
