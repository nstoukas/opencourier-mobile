import React from 'react';
import { Modal, ScrollView, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { MopedIcon } from 'phosphor-react-native/src/icons/Moped';
import { Icon } from '@app/components/Icon/Icon';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { Button, ButtonType } from '@app/components/Button/Button';
import {
  DIALOG_GUARD_MS,
  DialogHost,
} from '@app/components/DialogHost/DialogHost';
import { clearDialogs, Dialog, showDialog } from './dialog';

// Spec 0086 (AC-17 to AC-19): the app's one dialog.
const show = (dialog: Dialog) => act(() => showDialog(dialog));
const wait = (ms = DIALOG_GUARD_MS) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

const draw = () => render(<DialogHost />);
type View = ReturnType<typeof draw>;
const press = (view: View, name: string) =>
  fireEvent.press(view.getByRole('button', { name }));
// Android's back button reaches a Modal as onRequestClose.
const back = (view: View) =>
  act(() => {
    view.UNSAFE_getByType(Modal).props.onRequestClose();
  });
const outside = (view: View) =>
  fireEvent.press(
    // Hidden from a screen reader, which has the way out button.
    view.getByTestId('dialog-outside', { includeHiddenElements: true }),
  );

const question = (extra: Partial<Dialog> = {}) => {
  const yes = jest.fn();
  const no = jest.fn();
  const onDismiss = jest.fn();
  return {
    yes,
    no,
    onDismiss,
    dialog: {
      title: 'Give this order back?',
      body: 'It goes to another rider.',
      buttons: [
        { text: 'Give it back', tone: 'destructive' as const, onPress: yes },
        { text: 'Keep it', tone: 'cancel' as const, onPress: no },
      ],
      onDismiss,
      ...extra,
    },
  };
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(1_800_000_000_000);
  clearDialogs();
  await i18n.changeLanguage('en');
});

afterEach(async () => {
  cleanup();
  clearDialogs();
  jest.useRealTimers();
  await i18n.changeLanguage('en');
});

it('draws nothing while nothing is asked', () => {
  expect(draw().toJSON()).toBeNull();
});

it('says the title and the line, and draws the buttons in the order given: action first, way out last', () => {
  const view = draw();
  show(question().dialog);
  expect(view.getByText('Give this order back?')).toBeTruthy();
  expect(view.getByText('It goes to another rider.')).toBeTruthy();
  expect(
    view.UNSAFE_getAllByType(Button).map(b => [b.props.title, b.props.type]),
  ).toEqual([
    ['Give it back', ButtonType.red],
    ['Keep it', ButtonType.white],
  ]);
  for (const button of view.getAllByRole('button')) {
    const style = StyleSheet.flatten(button.props.style);
    expect(style.minHeight ?? style.height).toBeGreaterThanOrEqual(48);
  }
});

it('an ordinary action is black', () => {
  const view = draw();
  show({ body: 'Move the pin?', buttons: [{ text: 'Move pin' }] });
  expect(view.UNSAFE_getByType(Button).props.type).toBe(ButtonType.black);
});

it('the words scroll and give way, and the buttons stay outside what scrolls (large letters)', () => {
  const view = draw();
  show(question().dialog);
  const scroll = view.UNSAFE_getByType(ScrollView);
  expect(StyleSheet.flatten(scroll.props.style).flexShrink).toBe(1);
  expect(scroll.findAllByType(Button)).toHaveLength(0);
  expect(view.UNSAFE_getAllByType(Button)).toHaveLength(2);
});

it('a press runs that button once and closes; nothing else runs', () => {
  const view = draw();
  const q = question();
  show(q.dialog);
  wait();
  press(view, 'Give it back');
  expect(q.yes).toHaveBeenCalledTimes(1);
  expect(q.no).not.toHaveBeenCalled();
  expect(q.onDismiss).not.toHaveBeenCalled();
  expect(view.toJSON()).toBeNull();
});

it.each([
  ['Android’s back button', back],
  ['a tap outside', outside],
])('%s does what the way out does: the action never runs', (_name, leave) => {
  const view = draw();
  const q = question();
  show(q.dialog);
  wait();
  leave(view);
  expect(q.yes).not.toHaveBeenCalled();
  expect(q.no).toHaveBeenCalledTimes(1);
  expect(q.onDismiss).not.toHaveBeenCalled();
  expect(view.toJSON()).toBeNull();
});

it.each([
  ['Android’s back button', back],
  ['a tap outside', outside],
])(
  'with no way out among the buttons, %s runs onDismiss and no button',
  (_name, leave) => {
    const view = draw();
    const action = jest.fn();
    const onDismiss = jest.fn();
    show({ buttons: [{ text: 'Go', onPress: action }], onDismiss });
    wait();
    leave(view);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(action).not.toHaveBeenCalled();
    expect(view.toJSON()).toBeNull();
  },
);

it.each(['press', 'back', 'outside'])(
  'a dialog with no buttons has one "OK" and closes by %s the same way',
  how => {
    const view = draw();
    show({ title: 'No navigation app found' });
    expect(view.UNSAFE_getAllByType(Button).map(b => b.props.title)).toEqual([
      'OK',
    ]);
    wait();
    if (how === 'press') {
      press(view, 'OK');
    } else if (how === 'back') {
      back(view);
    } else {
      outside(view);
    }
    expect(view.toJSON()).toBeNull();
  },
);

it('nothing counts in the first 300 ms: not a button, not back, not a tap outside', () => {
  const view = draw();
  const q = question();
  show(q.dialog);
  wait(DIALOG_GUARD_MS - 1);
  press(view, 'Give it back');
  back(view);
  outside(view);
  expect(q.yes).not.toHaveBeenCalled();
  expect(q.no).not.toHaveBeenCalled();
  expect(view.getByText('Give this order back?')).toBeTruthy();
  wait(1);
  press(view, 'Give it back');
  expect(q.yes).toHaveBeenCalledTimes(1);
  expect(DIALOG_GUARD_MS).toBe(300);
});

it('a second tap on the same button runs nothing more', () => {
  const view = draw();
  const q = question();
  show(q.dialog);
  wait();
  const { onPress } = view.UNSAFE_getAllByType(Button)[0].props;
  act(() => {
    onPress();
    onPress();
  });
  expect(q.yes).toHaveBeenCalledTimes(1);
});

it('two at once wait their turn, the older first, and the newer has its own 300 ms', () => {
  const view = draw();
  const first = question({ title: 'First' });
  const second = question({ title: 'Second' });
  show(first.dialog);
  show(second.dialog);
  expect(view.getByText('First')).toBeTruthy();
  expect(view.queryByText('Second')).toBeNull();
  wait();
  press(view, 'Give it back');
  expect(first.yes).toHaveBeenCalledTimes(1);
  expect(view.getByText('Second')).toBeTruthy();
  // A second tap meant for the first one does nothing to the second.
  press(view, 'Give it back');
  expect(second.yes).not.toHaveBeenCalled();
  wait();
  press(view, 'Give it back');
  expect(second.yes).toHaveBeenCalledTimes(1);
  expect(view.toJSON()).toBeNull();
});

// Row 333: a double tap on what opened a dialog must not ask the same thing twice.
describe('the same question asked again (same title and body)', () => {
  const texts = (view: View) =>
    view.UNSAFE_queryAllByType(Button).map(b => b.props.title);

  it('is ignored while it is open: one answer closes it and nothing is left', () => {
    const view = draw();
    const first = question();
    const again = question();
    show(first.dialog);
    show(again.dialog);
    wait();
    press(view, 'Give it back');
    expect(view.toJSON()).toBeNull();
    expect(first.yes).toHaveBeenCalledTimes(1);
    expect(again.yes).not.toHaveBeenCalled();
    expect(again.onDismiss).not.toHaveBeenCalled();
  });

  it('is ignored while it still waits its turn behind another', () => {
    const view = draw();
    show({ title: 'First' });
    show(question().dialog);
    show(question().dialog);
    wait();
    press(view, 'OK');
    wait();
    expect(view.getByText('Give this order back?')).toBeTruthy();
    press(view, 'Keep it');
    expect(view.toJSON()).toBeNull();
  });

  it('can be asked again once it is closed', () => {
    const view = draw();
    const q = question();
    show(q.dialog);
    wait();
    press(view, 'Keep it');
    show(q.dialog);
    expect(texts(view)).toEqual(['Give it back', 'Keep it']);
  });

  it.each([
    ['title', { title: 'Another', body: 'same' }],
    ['body', { title: 'same', body: 'Another' }],
  ])('a different %s is another question', (_part, other) => {
    const view = draw();
    show({ title: 'same', body: 'same' });
    show(other);
    wait();
    press(view, 'OK');
    expect(view.getByText('Another')).toBeTruthy();
  });
});

it('a button can open the next dialog', () => {
  const view = draw();
  show({
    body: 'one',
    buttons: [{ text: 'Next', onPress: () => showDialog({ body: 'two' }) }],
  });
  wait();
  press(view, 'Next');
  expect(view.getByText('two')).toBeTruthy();
});

it('clearDialogs drops them all and runs none of their buttons nor onDismiss', () => {
  const view = draw();
  const first = question();
  const second = question({ title: 'Second' });
  show(first.dialog);
  show(second.dialog);
  wait();
  act(() => clearDialogs());
  expect(view.toJSON()).toBeNull();
  for (const q of [first, second]) {
    expect(q.yes).not.toHaveBeenCalled();
    expect(q.no).not.toHaveBeenCalled();
    expect(q.onDismiss).not.toHaveBeenCalled();
  }
  // The next one still works.
  show({ body: 'after' });
  expect(view.getByText('after')).toBeTruthy();
});

it('a dialog asked before the host is drawn is drawn by it', () => {
  showDialog({ body: 'early' });
  expect(draw().getByText('early')).toBeTruthy();
});

it('the app mounts one host', () => {
  const source = require('fs').readFileSync(
    require('path').join(__dirname, '..', '..', 'App.tsx'),
    'utf8',
  );
  expect(source.match(/<DialogHost \/>/g)).toHaveLength(1);
});

// Spec 0093 (AC-15): a dialog can take a sign and the two status colours.
describe('a dialog with a sign and the status colours', () => {
  const buttonsOf = (view: View) =>
    view.UNSAFE_getAllByType(Button).map(b => b.props.type);

  it('draws the sign given, and none without one', () => {
    const view = draw();
    show({ title: 'Plain' });
    expect(view.UNSAFE_queryByType(Icon)).toBeNull();

    act(() => clearDialogs());
    show({ title: 'With a sign', icon: MopedIcon });
    expect(view.UNSAFE_getByType(Icon).props.icon).toBe(MopedIcon);
  });

  it.each([
    ['online' as const, ButtonType.green],
    ['lastCall' as const, ButtonType.yellow],
  ])('the tone %s colours its button', (tone, type) => {
    const view = draw();
    show({
      title: 'Going?',
      buttons: [
        { text: 'Yes', tone },
        { text: 'No', tone: 'cancel' },
      ],
    });

    expect(buttonsOf(view)).toEqual([type, ButtonType.white]);
  });
});
