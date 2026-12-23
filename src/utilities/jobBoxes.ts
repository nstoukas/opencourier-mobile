import { Order } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import { noteOnJob } from '@app/utilities/caseWords';
import { isSplitOpen } from '@app/utilities/splitRequest';
import { waitClockText } from '@app/utilities/waitClock';
import { coopClock } from '@app/utilities/timeWorked';

type Translate = (key: string, options?: Record<string, unknown>) => string;

export type JobBox = {
  key:
    | 'food'
    | 'split-waiting'
    | 'split-refused'
    | 'split-confirmed'
    | 'removal-waiting'
    | 'removal-declined';
  tone: 'green' | 'blue' | 'red';
  title: string;
  line?: string;
  // The whole note a tap opens.
  opens?: { title: string; body: string };
};

// The figures that move with the clock, read by the component that ticks.
type Clocks = {
  readyLine: string;
  secondsWaiting: number | null;
  splitSeconds: number | null;
  now: number;
};

// Spec 0086 (AC-8): how the food is doing and how long the rider waits, in one box. While dispatch splits
// the order its own box is the only clock, as those minutes are paid only as the split wait.
const foodBox = (order: Order, clocks: Clocks, t: Translate): JobBox | null => {
  const wait = isSplitOpen(order) ? null : clocks.secondsWaiting;
  if (!clocks.readyLine && wait === null) {
    return null;
  }
  const time = wait === null ? '' : waitClockText(wait);
  const paidFrom = order.paidFromOnPhone && coopClock(order.paidFromOnPhone);
  const base = {
    key: 'food' as const,
    tone: order.foodReadyAt ? ('green' as const) : ('blue' as const),
  };
  if (!clocks.readyLine) {
    return {
      ...base,
      title: t('translations:waiting_clock', { time }),
      line: paidFrom
        ? t('translations:waiting_paid_from', { from: paidFrom })
        : undefined,
    };
  }
  if (wait === null) {
    return { ...base, title: clocks.readyLine };
  }
  return {
    ...base,
    title: clocks.readyLine,
    line: paidFrom
      ? t('translations:waiting_clock_paid', { time, from: paidFrom })
      : t('translations:waiting_clock', { time }),
  };
};

const splitBox = (order: Order, clocks: Clocks, t: Translate) => {
  if (clocks.splitSeconds === null) {
    return { title: t('translations:split_box_title') };
  }
  const leaveFrom = order.splitLeaveFromOnPhone;
  return {
    title: `${t('translations:split_box_title')} · ${waitClockText(
      clocks.splitSeconds,
    )}`,
    // From then on the Leave button itself is there.
    line:
      leaveFrom && clocks.now < leaveFrom
        ? t('translations:split_leave_from', { at: coopClock(leaveFrom) })
        : undefined,
  };
};

// Dispatch's no: its note on one line, which a tap opens. Erased words say so and open nothing (spec 0078).
const refusal = (
  title: string,
  // Said when dispatch wrote no note.
  alone: string,
  words: { note: string | undefined; opens: boolean },
) =>
  words.note
    ? {
        title,
        line: words.note,
        opens: words.opens ? { title, body: words.note } : undefined,
      }
    : { title: alone };

// Every box on a job's panel, in the order they stand (spec 0086, AC-8 and AC-9).
export const jobBoxesOf = (
  order: Order,
  clocks: Clocks,
  t: Translate,
): JobBox[] => {
  const boxes: JobBox[] = [];
  const atPickup =
    order.status === OrderStatus.courier_arrived_at_pickup_location;
  const { splitRequest, removalRequest } = order;

  const food = atPickup ? foodBox(order, clocks, t) : null;
  if (food) {
    boxes.push(food);
  }
  if (isSplitOpen(order)) {
    boxes.push({
      key: 'split-waiting',
      tone: 'blue',
      ...splitBox(order, clocks, t),
    });
  }
  // Dispatch's answer to a split stays only while the rider is still at the restaurant (spec 0047).
  if (atPickup && splitRequest?.status === 'REFUSED') {
    boxes.push({
      key: 'split-refused',
      tone: 'red',
      ...refusal(
        t('translations:split_refused_title'),
        t('translations:split_refused_title'),
        noteOnJob(splitRequest.adminNote, splitRequest.textErasedAt, t),
      ),
    });
  }
  if (atPickup && splitRequest?.status === 'CONFIRMED') {
    const kept = splitRequest.finalLegs?.[0]?.boxSize;
    boxes.push({
      key: 'split-confirmed',
      tone: 'green',
      title: kept
        ? t('translations:split_confirmed_size', {
            size: t(`translations:split_size_${kept}`),
          })
        : t('translations:split_confirmed'),
    });
  }
  if (removalRequest?.status === 'OPEN') {
    boxes.push({
      key: 'removal-waiting',
      tone: 'blue',
      title: t('translations:removal_waiting'),
    });
  }
  if (removalRequest?.status === 'DECLINED') {
    boxes.push({
      key: 'removal-declined',
      tone: 'red',
      ...refusal(
        t('translations:removal_declined_full_title'),
        t('translations:removal_declined'),
        noteOnJob(removalRequest.decisionNote, removalRequest.textErasedAt, t),
      ),
    });
  }
  return boxes;
};
