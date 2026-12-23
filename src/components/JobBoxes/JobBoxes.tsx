import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { ArrowsSplitIcon } from 'phosphor-react-native/src/icons/ArrowsSplit';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { ClockIcon } from 'phosphor-react-native/src/icons/Clock';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { useReadyLine } from '@app/components/ReadyLine/ReadyLine';
import { useWaitClock } from '@app/hooks/useLeaveWait';
import { showDialog } from '@app/services/dialog';
import { Order } from '@app/types/types';
import { JobBox, jobBoxesOf } from '@app/utilities/jobBoxes';
import { isSplitOpen } from '@app/utilities/splitRequest';
import { isWaitingAtPickup } from '@app/utilities/waitClock';

const iconOf = (box: JobBox): PhosphorIcon => {
  if (box.key === 'split-waiting') {
    return ArrowsSplitIcon;
  }
  if (box.tone === 'red') {
    return WarningCircleIcon;
  }
  return box.tone === 'green' ? CheckCircleIcon : ClockIcon;
};

// Spec 0086 (AC-8, AC-9): the boxes on a job's panel. Its own component, so the clocks redraw only these.
export const JobBoxes = ({ order }: { order: Order }) => {
  const { t } = useTranslation();
  const clocks = {
    readyLine: useReadyLine(order),
    secondsWaiting: useWaitClock(
      order.arrivedAtOnPhone,
      isWaitingAtPickup(order),
    ),
    splitSeconds: useWaitClock(order.splitCreatedAtOnPhone, isSplitOpen(order)),
    now: Date.now(),
  };
  return (
    <>
      {jobBoxesOf(order, clocks, t).map(box => {
        const { opens } = box;
        return (
          <StatusBox
            key={box.key}
            tone={box.tone}
            icon={iconOf(box)}
            title={box.title}
            line={box.line}
            onPress={opens ? () => showDialog(opens) : undefined}
            testID={`job-box-${box.key}`}
          />
        );
      })}
    </>
  );
};
