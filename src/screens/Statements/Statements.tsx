import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FilePdfIcon } from 'phosphor-react-native/src/icons/FilePdf';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { Button, ButtonType } from '@app/components/Button/Button';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { useStillOpen } from '@app/hooks/useStillOpen';
import { renderServerText } from '@app/localization/serverText';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import {
  fetchStatementAmounts,
  fetchStatementMonths,
  isNoAppForFile,
  openStatement,
  StatementFormat,
} from '@app/services/statements/statementsApi';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { monthLabel } from '@app/utilities/dateLabels';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';

type Props = MainScreenProp<MainScreens.Statements>;

// Why the last tap opened nothing, and for which kind of file.
type Failure = {
  why: 'failed' | 'notKept' | 'noApp';
  format: StatementFormat;
};

const FORMATS: StatementFormat[] = ['pdf', 'csv'];

// Specs 0050 and 0090 (AC-11, AC-12): every complete month since the rider joined, each as PDF and CSV. Read on
// each visit, never saved on the phone (not in the persisted queries).
export const Statements = ({ navigation }: Props) => {
  const { t, i18n } = useTranslation();
  const bottom = usePageBottom();
  const stillOpen = useStillOpen();
  const query = useQuery({
    queryKey: ['statementMonths'],
    queryFn: fetchStatementMonths,
    gcTime: 0,
  });
  // Row 352. While they load, or when they can't be read, the months stand without an amount: never a 0.
  const amounts = useQuery({
    queryKey: ['statementAmounts'],
    queryFn: fetchStatementAmounts,
    gcTime: 0,
  });
  const amountOf = (month: string) => {
    const amount = amounts.data?.[month];
    return amount
      ? formatCurrencyFromCents(amount.amountCents, amount.currencyCode)
      : null;
  };
  // The file on its way, as "2026-11:pdf".
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [pulling, setPulling] = useState(false);
  const months = query.data ?? [];

  const refresh = () => {
    setPulling(true);
    // Not waited for: the list is there first.
    amounts.refetch();
    query.refetch().finally(() => setPulling(false));
  };

  const open = async (month: string, format: StatementFormat) => {
    setBusy(`${month}:${format}`);
    setFailed(null);
    try {
      const language = i18n.language?.startsWith('el') ? 'el' : 'en';
      const result = await openStatement(month, format, language, stillOpen);
      if (result === 'notKept') {
        setFailed({ why: 'notKept', format });
        // The list without that month.
        query.refetch();
      }
    } catch (error) {
      setFailed({ why: isNoAppForFile(error) ? 'noApp' : 'failed', format });
    } finally {
      setBusy(null);
    }
  };

  const list = () => {
    if (query.isLoading) {
      return <LoadingBlocks />;
    }
    if (months.length === 0) {
      return query.isError ? (
        <EmptyPage
          icon={WarningCircleIcon}
          title={t('translations:statements_load_failed')}
          button={{
            title: t('translations:removal_try_again'),
            onPress: refresh,
          }}
          testID="statements-load-failed"
        />
      ) : (
        <EmptyPage
          icon={FilePdfIcon}
          title={t('translations:statements_none')}
          line={t('translations:statements_none_line')}
          testID="statements-none"
        />
      );
    }
    return (
      <>
        <Text style={[pageStyles.body, styles.block]}>
          {t('translations:statements_note')}
        </Text>
        {months.map(month => (
          <View key={month} style={styles.row} testID={`statement-${month}`}>
            <View style={styles.monthBox}>
              {/* Row 237: "Νοέμβριος 2026", not the raw "2026-11". */}
              <Text style={styles.month}>{monthLabel(month)}</Text>
              {amountOf(month) ? (
                <Text style={styles.amount}>{amountOf(month)}</Text>
              ) : null}
            </View>
            {FORMATS.map(format => (
              <Button
                key={format}
                type={ButtonType.white}
                title={format.toUpperCase()}
                isLoading={busy === `${month}:${format}`}
                disabled={busy !== null}
                onPress={() => open(month, format)}
                accessibilityLabel={t('translations:statements_open', {
                  month: monthLabel(month),
                  format: format.toUpperCase(),
                })}
              />
            ))}
          </View>
        ))}
      </>
    );
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:statements_title')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={refresh} />
        }>
        {failed ? (
          <View style={styles.block}>
            <StatusBox
              tone="red"
              redWords
              icon={XCircleIcon}
              title={
                failed.why === 'notKept'
                  ? renderServerText('server.error.TIME_WORKED_NOT_KEPT')
                  : failed.why === 'noApp'
                  ? t('translations:statements_no_app', {
                      format: failed.format.toUpperCase(),
                    })
                  : t('translations:statements_failed')
              }
              line={
                failed.why === 'failed'
                  ? t('translations:try_again_line')
                  : undefined
              }
              announce
              testID="statement-failed"
            />
          </View>
        ) : null}
        {list()}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  block: {
    padding: space['4'],
  },
  row: {
    flexDirection: 'row',
    // The buttons go under the month when the letters are large.
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  monthBox: {
    flexGrow: 1,
  },
  month: {
    ...typeScale.h4,
    color: color.foreground,
  },
  amount: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
});
