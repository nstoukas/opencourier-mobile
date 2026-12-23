import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ClockCounterClockwiseIcon } from 'phosphor-react-native/src/icons/ClockCounterClockwise';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { coopClock, coopDate } from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, ColorName, radius, space, typeScale } from '@app/styles/theme';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import {
  AccountChange,
  fetchAccountChanges,
} from '@app/services/account/accountApi';
import { withMonthLabel } from '@app/utilities/dateLabels';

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
      return t('translations:account_change_field', { field, by });
    }
  }
};

// What stands in the grey box under the sentence: the old and the new value, and the reason. Nothing for a
// statement, whose value is already in the sentence, or for an erased or unknown change.
const accountChangeDetail = (
  change: AccountChange,
  t: Translate,
): string | undefined => {
  const empty = t('translations:account_change_empty');
  const hasValues =
    !!change.field &&
    change.kind !== 'STATEMENT_DOWNLOADED' &&
    (change.oldValue !== null || change.newValue !== null);
  const lines = [
    hasValues && `${change.oldValue ?? empty} → ${change.newValue ?? empty}`,
    change.reason &&
      t('translations:account_change_reason', { reason: change.reason }),
  ].filter(Boolean);
  return lines.length > 0 ? lines.join('\n') : undefined;
};

const DOT: Record<string, ColorName> = {
  REACTIVATED: 'success',
  DEACTIVATED: 'destructive',
};

// "20/12", and "20/12/2025" for another year, on the co-op's clock.
const dayOf = (ms: number): string => {
  const [year, month, day] = coopDate(ms).split('-');
  const thisYear = coopDate(Date.now()).startsWith(`${year}-`);
  return thisYear ? `${day}/${month}` : `${day}/${month}/${year}`;
};

const ChangeLine = ({ change }: { change: AccountChange }) => {
  const { t } = useTranslation();
  const at = Date.parse(change.createdAt);
  const detail = accountChangeDetail(change, t);
  return (
    <View style={styles.line} testID={`account-change-${change.id}`}>
      <View style={styles.when}>
        <Text style={pageStyles.small}>{dayOf(at)}</Text>
        <Text style={pageStyles.small}>{coopClock(at)}</Text>
      </View>
      <View
        style={[
          styles.dot,
          { backgroundColor: color[DOT[change.kind] ?? 'muted-foreground'] },
        ]}
      />
      <View style={styles.words}>
        <Text style={styles.what}>
          {withRoomForAccent(accountChangeLine(change, t))}
        </Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
    </View>
  );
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
  const bottom = usePageBottom();
  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:account_changes')}
        onBack={() => navigation.goBack()}
      />
      <FlatList
        contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
        data={changes}
        keyExtractor={change => change.id}
        refreshControl={
          <RefreshControl
            refreshing={query.isFetching && !query.isLoading}
            onRefresh={() => query.refetch()}
          />
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator style={pageStyles.content} />
          ) : query.isError ? (
            <EmptyPage
              icon={CloudSlashIcon}
              title={t('translations:account_changes_failed')}
              button={{
                title: t('translations:removal_try_again'),
                onPress: () => query.refetch(),
              }}
            />
          ) : (
            <EmptyPage
              icon={ClockCounterClockwiseIcon}
              title={t('translations:account_changes_none')}
            />
          )
        }
        renderItem={({ item }) => <ChangeLine change={item} />}
      />
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
  },
  line: {
    flexDirection: 'row',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  when: {
    minWidth: 44,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
    // Level with the middle of the first line of words.
    marginTop: space['2'],
  },
  words: {
    flex: 1,
    gap: space['2'],
  },
  what: {
    ...typeScale.h4,
    color: color.foreground,
  },
  detail: {
    ...typeScale['body-sm'],
    color: color.foreground,
    backgroundColor: color.muted,
    borderRadius: radius.md,
    overflow: 'hidden',
    paddingHorizontal: space['3'],
    paddingVertical: space['2'],
  },
});
