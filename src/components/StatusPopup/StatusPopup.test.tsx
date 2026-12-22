import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { UserStatus } from '@app/types/types';
import { StatusPopup } from './StatusPopup';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import { MopedIcon } from 'phosphor-react-native/src/icons/Moped';
import { FlagCheckeredIcon } from 'phosphor-react-native/src/icons/FlagCheckered';
import { PowerIcon } from 'phosphor-react-native/src/icons/Power';

// Helper: reads the text of every rendered <Text> node inside the popup so tests can
// check the complete copy shown to the rider, not just one matching line.
const allVisibleTexts = (
  nodes: Array<{ props: { children?: unknown } }>,
): string[] =>
  nodes.map(node =>
    Array.isArray(node.props.children)
      ? node.props.children.join('')
      : String(node.props.children ?? ''),
  );

// Scope row 224 (binding value 4): Going Offline asks nothing of the rider.
// The Offline confirmation dialog must state only what going Offline does, in both
// Greek and English, with no wording that nudges or asks the rider to stay online.
describe('StatusPopup (row 224: Going Offline asks nothing of the rider)', () => {
  beforeEach(async () => {
    // jest.setup.js starts tests in English; reset before each test so language never leaks.
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  afterEach(async () => {
    // Unmount mounted components before resetting language.
    cleanup();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  describe('UserStatus.Offline in English (en)', () => {
    it('shows only the neutral offline sentence and no line asking the rider to stay online', () => {
      const { getByText, queryByText, UNSAFE_getAllByType } = render(
        <StatusPopup
          type={UserStatus.Offline}
          onAccept={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      // The exact new subtitle must be rendered.
      expect(getByText("You won't get new offers.")).toBeTruthy();

      // Check every visible text line in the popup so no hidden or extra nudge can slip in.
      const texts = allVisibleTexts(UNSAFE_getAllByType(Text));
      expect(texts).toEqual([
        'Going Offline?',
        "You won't get new offers.",
        'Go offline',
        'Cancel',
      ]);

      // Neither the old wording nor a raw translation key fallback may appear.
      const joined = texts.join(' ');
      expect(joined).not.toMatch(/stay\s+online/i);
      expect(joined).not.toMatch(/switching\s+often/i);
      expect(joined).not.toMatch(/disrupts?\s+orders?/i);
      expect(joined).not.toMatch(/smooth\s+operations?/i);
      expect(queryByText(/switching_disrupts_orders/i)).toBeNull();
      expect(queryByText(/offline_no_new_offers/i)).toBeNull();
    });
  });

  describe('UserStatus.Offline in Greek (el)', () => {
    it('shows only the neutral Greek offline sentence and no line asking the rider to stay online', async () => {
      // Switch language before mounting because StatusPopup memoizes its translated strings on type.
      await act(async () => {
        await i18n.changeLanguage('el');
      });

      const { getByText, queryByText, UNSAFE_getAllByType } = render(
        <StatusPopup
          type={UserStatus.Offline}
          onAccept={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      // The exact new Greek subtitle must be rendered.
      expect(getByText('Δεν θα λαμβάνετε νέες προτάσεις.')).toBeTruthy();

      // Check every visible text line in the popup in Greek.
      const texts = allVisibleTexts(UNSAFE_getAllByType(Text));
      expect(texts).toEqual([
        'Θέλετε να περάσετε εκτός σύνδεσης;',
        'Δεν θα λαμβάνετε νέες προτάσεις.',
        'Μετάβαση εκτός σύνδεσης',
        'Άκυρο',
      ]);

      // Neither the old Greek wording, English fallback, nor a raw key may appear.
      const joined = texts.join(' ');
      expect(joined).not.toMatch(/μείνε(?:τε)?\s+σε\s+σύνδεση/iu);
      expect(joined).not.toMatch(/παραμείνε(?:τε)?\s+σε\s+σύνδεση/iu);
      expect(joined).not.toMatch(/διαταράσσ/iu);
      expect(joined).not.toMatch(/συχνές\s+αλλαγές/iu);
      expect(joined).not.toMatch(/ομαλή\s+λειτουργία/iu);
      expect(joined).not.toMatch(/stay\s+online/i);
      expect(queryByText("You won't get new offers.")).toBeNull();
      expect(queryByText(/switching_disrupts_orders/i)).toBeNull();
      expect(queryByText(/offline_no_new_offers/i)).toBeNull();
    });
  });

  describe('Offline confirm actions', () => {
    it('calls onAccept with UserStatus.Offline when the confirm button is pressed', () => {
      const onAccept = jest.fn();
      const onCancel = jest.fn();
      const { getByText } = render(
        <StatusPopup
          type={UserStatus.Offline}
          onAccept={onAccept}
          onCancel={onCancel}
        />,
      );

      fireEvent.press(getByText('Go offline'));

      expect(onAccept).toHaveBeenCalledTimes(1);
      expect(onAccept).toHaveBeenCalledWith(UserStatus.Offline);
      expect(onCancel).not.toHaveBeenCalled();
    });

    it('calls onCancel and does not accept when Cancel is pressed', () => {
      const onAccept = jest.fn();
      const onCancel = jest.fn();
      const { getByText } = render(
        <StatusPopup
          type={UserStatus.Offline}
          onAccept={onAccept}
          onCancel={onCancel}
        />,
      );

      fireEvent.press(getByText('Cancel'));

      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onAccept).not.toHaveBeenCalled();
    });
  });

  describe('other status popups remain unaffected', () => {
    it('shows the Online copy for UserStatus.Online and not the Offline sentence', () => {
      const { getByText, queryByText } = render(
        <StatusPopup
          type={UserStatus.Online}
          onAccept={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      expect(getByText('Going Online?')).toBeTruthy();
      expect(
        getByText('Start receiving new orders and earning money.'),
      ).toBeTruthy();
      expect(queryByText("You won't get new offers.")).toBeNull();
    });

    it('shows the Last Call copy for UserStatus.LastCall in English and not the old or Offline sentence (row 237)', () => {
      const { getByText, queryByText } = render(
        <StatusPopup
          type={UserStatus.LastCall}
          onAccept={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      expect(getByText('Setting to Last Call?')).toBeTruthy();
      expect(
        getByText('You go Offline once you accept your next order.'),
      ).toBeTruthy();
      expect(queryByText('Ensure you complete pending orders.')).toBeNull();
      expect(queryByText("You won't get new offers.")).toBeNull();
    });

    it('shows the Last Call copy in Greek (row 237)', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });

      const { getByText, queryByText } = render(
        <StatusPopup
          type={UserStatus.LastCall}
          onAccept={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      expect(
        getByText(
          'Περνάτε εκτός σύνδεσης μόλις αποδεχτείτε την επόμενη παραγγελία.',
        ),
      ).toBeTruthy();
      expect(
        queryByText('Βεβαιωθείτε ότι ολοκληρώνετε τις εκκρεμείς παραγγελίες.'),
      ).toBeNull();
    });
  });

  // Row 287 (clause b): at large font in Greek, every status popup scrolls so its confirm and
  // Cancel buttons can always be reached.
  describe('Scrolling at large font (row 287)', () => {
    it.each([
      [UserStatus.Offline, 'Μετάβαση εκτός σύνδεσης'],
      [UserStatus.LastCall, 'Επιβεβαίωση τελευταίας παραγγελίας'],
      [UserStatus.Online, 'Μετάβαση σε σύνδεση'],
    ])(
      'renders %s popup copy and buttons inside a ScrollView that can grow past the screen in Greek',
      async (status, confirmLabel) => {
        await act(async () => {
          await i18n.changeLanguage('el');
        });
        const onAccept = jest.fn();
        const onCancel = jest.fn();

        const { UNSAFE_getByType } = render(
          <StatusPopup type={status} onAccept={onAccept} onCancel={onCancel} />,
        );

        const scroll = UNSAFE_getByType(ScrollView);
        const contentStyle = StyleSheet.flatten(
          scroll.props.contentContainerStyle,
        );
        // flexGrow centres the popup when short and lets it scroll when tall; flex: 1 would stop scrolling.
        expect(contentStyle.flexGrow).toBe(1);
        expect(contentStyle.flex).toBeUndefined();

        const insideScroll = within(scroll);
        const confirmBtn = insideScroll.getByText(confirmLabel);
        const cancelBtn = insideScroll.getByText('Άκυρο');
        expect(confirmBtn).toBeTruthy();
        expect(cancelBtn).toBeTruthy();

        fireEvent.press(confirmBtn);
        expect(onAccept).toHaveBeenCalledWith(status);
        fireEvent.press(cancelBtn);
        expect(onCancel).toHaveBeenCalledTimes(1);
      },
    );
  });

  // Spec 0084 (AC-9): icon (moped, flag, power), action button colour (green Online, yellow Last call,
  // black Offline), then Cancel (white).
  describe('Dialog icons and button colours (spec 0084, AC-9)', () => {
    it.each([
      [UserStatus.Online, MopedIcon, ButtonType.green],
      [UserStatus.LastCall, FlagCheckeredIcon, ButtonType.yellow],
      [UserStatus.Offline, PowerIcon, ButtonType.black],
    ])(
      'shows the right icon and action button colour for %s, followed by Cancel',
      (status, expectedIcon, expectedButtonType) => {
        const { UNSAFE_getAllByType } = render(
          <StatusPopup
            type={status}
            onAccept={jest.fn()}
            onCancel={jest.fn()}
          />,
        );

        const icons = UNSAFE_getAllByType(Icon);
        expect(icons[0].props.icon).toBe(expectedIcon);

        const buttons = UNSAFE_getAllByType(Button);
        expect(buttons).toHaveLength(2);
        expect(buttons[0].props.type).toBe(expectedButtonType);
        expect(buttons[1].props.type).toBe(ButtonType.white);
      },
    );
  });
});
