import React from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import {
  AccountChange,
  fetchAccountChanges,
} from '@app/services/account/accountApi';
import { coopDayAndClock, withMonthLabel } from '@app/utilities/dateLabels';
import { styles } from '../EmergencyContact/EmergencyContact.styles';

type Props = MainScreenProp<MainScreens.AccountChanges>;
type Translate = (key: string, options?: Record<string, unknown>) => string;

// One change in words (AC-7): what changed and by whom, as "the co-op" or "you", never an admin's name.
export const accountChangeLine = (
  change: AccountChange,
  t: Translate,
): string => {
  const by = t(
    change.by === 'you'
      ? 'translations:account_change_by_you'
      : 'translations:account_change_by_coop',
  );
  switch (change.kind) {
    case 'DEACTIVATED':
      return t('translations:account_change_deactivated', { by });
    case 'REACTIVATED':
      return t('translations:account_change_reactivated', { by });
    case 'PASSWORD_CHANGED':
      return t('translations:account_change_password', { by });
    // Spec 0050 (cross check 14): an admin downloaded this rider's statement ("2026-10 PDF").
    case 'STATEMENT_DOWNLOADED':
      return t('translations:account_change_statement', {
        // Row 237: "Οκτώβριος 2026 PDF", not the raw "2026-10 PDF".
        month: withMonthLabel(change.newValue ?? ''),
      });
    default: {
      const empty = t('translations:account_change_empty');
      const field = change.field
        ? t(`translations:account_field_${change.field}`, {
            defaultValue: change.field,
          })
        : '';
      // Spec 0078 (AC-11): the emergency contacts in here are erased when a rider leaves, and a rider who comes back
      // still has the list. A real change always has a value on one side. Only a change of a named field can have
      // been erased, so a kind this app does not know, with no field, never claims it.
      if (
        change.field &&
        change.oldValue === null &&
        change.newValue === null
      ) {
        return t('translations:account_change_field_erased', { field, by });
      }
      return t('translations:account_change_field', {
        field,
        by,
        from: change.oldValue ?? empty,
        to: change.newValue ?? empty,
      });
    }
  }
};

// Spec 0051 (AC-7): "Changes by the co-op", the rider's own account record, newest first. Read on each
// visit, never saved on the phone (it is not in the persisted queries).
export const AccountChanges = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['accountChanges'],
    queryFn: fetchAccountChanges,
    gcTime: 0,
  });
  const changes = query.data ?? [];
  return (
    <View style={styles.container}>
      <ScreenSafeArea style={styles.safe}>
        <View style={styles.navHeader}>
          <BackNavButton onPress={() => navigation.goBack()} />
          <Text style={styles.title}>{t('translations:account_changes')}</Text>
        </View>
        <FlatList
          data={changes}
          keyExtractor={change => change.id}
          refreshControl={
            <RefreshControl
              refreshing={query.isFetching && !query.isLoading}
              onRefresh={() => query.refetch()}
            />
          }
          ListEmptyComponent={
            query.isLoading ? null : (
              <Text style={styles.textInfo}>
                {query.isError
                  ? t('translations:account_changes_failed')
                  : t('translations:account_changes_none')}
              </Text>
            )
          }
          renderItem={({ item }) => (
            <View style={styles.textField} testID={`account-change-${item.id}`}>
              <Text style={styles.textInfo}>
                {/* Row 237: the day in words, not the ISO date. */}
                {coopDayAndClock(Date.parse(item.createdAt))}
              </Text>
              <Text style={styles.line}>{accountChangeLine(item, t)}</Text>
              {item.reason ? (
                <Text style={styles.textInfo}>
                  {t('translations:account_change_reason', {
                    reason: item.reason,
                  })}
                </Text>
              ) : null}
            </View>
          )}
        />
      </ScreenSafeArea>
    </View>
  );
};
