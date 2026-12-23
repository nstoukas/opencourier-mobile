import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChoiceButtons } from '@app/components/ChoiceButtons/ChoiceButtons';
import { FormFailure } from '@app/components/FormFailure/FormFailure';
import { FormPage } from '@app/components/FormPage/FormPage';
import { OrderLine, orderLineOf } from '@app/components/OrderLine/OrderLine';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { useFormOutcome } from '@app/hooks/useFormOutcome';
import { useSendSplitRequest, useSplitBusy } from '@app/hooks/useSplitRequest';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { pageStyles } from '@app/styles/page';
import { SplitBoxSize } from '@app/types/types';
import {
  SPLIT_MAX_BOXES,
  SPLIT_MIN_BOXES,
  SPLIT_SIZES,
  allBoxesSized,
  resizeBoxes,
} from '@app/utilities/splitRequest';

type Props = MainScreenProp<MainScreens.RequestSplit>;

const COUNTS = Array.from(
  { length: SPLIT_MAX_BOXES - SPLIT_MIN_BOXES + 1 },
  (_, index) => String(SPLIT_MIN_BOXES + index),
);

// Spec 0047 (AC-1): the order does not fit one box. The rider says how many boxes it needs and a size for
// each, and sends it to dispatch. Box 1 is the one the rider keeps; the rest go to other riders, each paid
// in full.
export const RequestSplit = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const { order } = route.params;
  const { failure, tellFailure, clearFailure } = useFormOutcome();
  const { send } = useSendSplitRequest(tellFailure);
  const sending = useSplitBusy(order.id);
  const [sizes, setSizes] = useState<(SplitBoxSize | null)[]>([null, null]);

  const change = (next: (SplitBoxSize | null)[]) => {
    setSizes(next);
    clearFailure();
  };

  const onSend = () => {
    if (!allBoxesSized(sizes)) {
      return;
    }
    clearFailure();
    send({ orderId: order.id, legs: sizes.map(boxSize => ({ boxSize })) }, () =>
      navigation.goBack(),
    );
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:split_title')}
        onBack={() => navigation.goBack()}
      />
      <FormPage
        message={failure ? <FormFailure words={failure} /> : null}
        button={{
          title: t('translations:split_send'),
          onPress: onSend,
          disabled: !allBoxesSized(sizes) || sending,
          busy: sending,
        }}>
        <OrderLine text={orderLineOf(order)} />
        <ChoiceButtons
          question={t('translations:split_question')}
          choices={COUNTS.map(count => ({
            value: count,
            title: count,
            testID: `split-count-${count}`,
          }))}
          chosen={String(sizes.length)}
          onChoose={count => change(resizeBoxes(sizes, Number(count)))}
          disabled={sending}
        />
        {sizes.map((size, index) => (
          <ChoiceButtons
            key={index}
            question={
              index === 0
                ? t('translations:split_box_yours')
                : t('translations:split_box_n', { n: index + 1 })
            }
            choices={SPLIT_SIZES.map(option => ({
              value: option,
              title: t(`translations:split_size_${option}`),
              testID: `split-box-${index + 1}-${option}`,
            }))}
            chosen={size}
            onChoose={option =>
              change(sizes.map((item, i) => (i === index ? option : item)))
            }
            disabled={sending}
          />
        ))}
        <Text style={pageStyles.note}>{t('translations:split_paid_wait')}</Text>
      </FormPage>
    </ScreenSafeArea>
  );
};
