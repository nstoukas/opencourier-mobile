import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { useCurrentTimeWorked } from '@app/hooks/useTimeWorked';
import { CounterView } from '@app/utilities/timeWorked';
import { UserStatus } from '@app/types/types';
import { color, space } from '@app/styles/theme';
import { HomeBar } from './HomeBar';
import { ShiftFigures } from './ShiftFigures';

jest.mock('@app/hooks/useTimeWorked', () => ({
  useCurrentTimeWorked: jest.fn(),
}));

const mockView = (view: CounterView) => {
  (useCurrentTimeWorked as jest.Mock).mockReturnValue({
    view,
    query: { isSuccess: true, data: {} },
  });
};

// Spec 0084 (AC-2, AC-3, AC-4, AC-5, AC-10) + rules preserved from deleted HomeTopSlot and
// TimeWorkedCounter tests.
describe('HomeBar and ShiftFigures (spec 0084 AC-2 to AC-5, AC-10)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');
    mockView({ kind: 'none' });
  });

  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('en');
  });

  it('renders a white bar 8 px from edges, >= 56 tall, no menu button, >= 48 status button, SOS outside 8 px to the right, and no avatar or connection dot (AC-2, AC-5)', () => {
    const onStatus = jest.fn();

    const { getByTestId, queryByTestId } = render(
      <HomeBar
        userStatus={UserStatus.Online}
        onStatus={onStatus}
        inFront={true}
        sosAction={<View testID="test-sos-slot" />}>
        <View testID="child-notice" />
      </HomeBar>,
    );

    const container = getByTestId('home-bar');
    const containerStyle = StyleSheet.flatten(container.props.style);
    expect(containerStyle.paddingHorizontal).toBe(space['2']); // 8 px

    // Spec 0088 (AC-13): the menu button and its place on the bar are gone.
    expect(queryByTestId('home-menu-button')).toBeNull();

    // Walk up from the status button to find the white bar container (styles.bar) and its outer row.
    const findAncestor = (
      node: any,
      predicate: (style: Record<string, any>) => boolean,
    ) => {
      let current = node.parent;
      while (current) {
        const flat = StyleSheet.flatten(current.props?.style) ?? {};
        if (predicate(flat)) {
          return { node: current, style: flat };
        }
        current = current.parent;
      }
      return null;
    };

    const bar = findAncestor(
      getByTestId('home-status-button'),
      s => s.backgroundColor === color.popover,
    );
    expect(bar).not.toBeNull();
    expect(bar!.style.minHeight).toBeGreaterThanOrEqual(56);

    // Row holding bar + SOS has 8 px gap, and SOS sits outside the white bar.
    const sosSlot = getByTestId('test-sos-slot');
    const row = findAncestor(sosSlot, s => s.flexDirection === 'row');
    expect(row).not.toBeNull();
    expect(row!.style.gap).toBe(space['2']);
    expect(
      findAncestor(sosSlot, s => s.backgroundColor === color.popover),
    ).toBeNull();

    // Status button is >= 48 high and shows the coloured dot.
    const statusBtn = getByTestId('home-status-button');
    const statusStyle = StyleSheet.flatten(statusBtn.props.style);
    expect(statusStyle.minHeight).toBeGreaterThanOrEqual(48);
    expect(getByTestId('status-dot-ONLINE')).toBeTruthy();

    // Words container wraps figures under status when they do not fit side by side (AC-10).
    const words = findAncestor(statusBtn, s => s.flexWrap === 'wrap');
    expect(words).not.toBeNull();

    // Avatar and connection dot left Home (AC-2).
    expect(queryByTestId('profile-badge')).toBeNull();
    expect(queryByTestId('connection-dot')).toBeNull();

    // Child notices render below.
    expect(getByTestId('child-notice')).toBeTruthy();

    fireEvent.press(statusBtn);
    expect(onStatus).toHaveBeenCalledTimes(1);
  });

  it('shows short last_call_tag visually in Greek ("Τελευταία") while screen reader label keeps full status phrase (AC-5)', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });

    const { getByTestId, getByText, queryByTestId, queryByText } = render(
      <HomeBar
        userStatus={UserStatus.LastCall}
        onStatus={jest.fn()}
        inFront={true}
      />,
    );

    expect(getByText('Τελευταία')).toBeTruthy();
    expect(queryByText('Τελευταία παραγγελία')).toBeNull();
    expect(getByTestId('home-status-button').props.accessibilityLabel).toBe(
      'Τελευταία παραγγελία',
    );
    expect(queryByTestId('home-menu-button')).toBeNull();
  });

  it('reports height via onHeight on layout and does not throw when onHeight is omitted (row 215)', () => {
    const onHeight = jest.fn();
    const { getByTestId, rerender } = render(
      <HomeBar
        userStatus={UserStatus.Online}
        onStatus={jest.fn()}
        inFront={true}
        onHeight={onHeight}
      />,
    );

    fireEvent(getByTestId('home-bar'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 96 } },
    });
    expect(onHeight).toHaveBeenCalledWith(96);

    rerender(
      <HomeBar
        userStatus={UserStatus.Online}
        onStatus={jest.fn()}
        inFront={true}
      />,
    );
    expect(() => {
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 120 } },
      });
    }).not.toThrow();
  });

  describe('ShiftFigures (AC-3, AC-4)', () => {
    it('renders nothing with no open shift (kind: "none"), never zeros', () => {
      mockView({ kind: 'none' });
      const { toJSON } = render(<ShiftFigures inFront={true} />);
      expect(toJSON()).toBeNull();
      expect(screen.queryByTestId('shift-figures')).toBeNull();
      expect(screen.queryByText(/0/)).toBeNull();
    });

    it('shows the open shift money and duration without €/h and without saying "online"', () => {
      mockView({
        kind: 'working',
        workSeconds: 11520, // 3 h 12 min
        moneyCents: 3850, // €38.50
        centsPerHour: 1203,
        currencyCode: 'EUR',
      });

      render(<ShiftFigures inFront={true} />);

      expect(screen.getByTestId('shift-figures')).toBeTruthy();
      expect(screen.getByText('€38.50')).toBeTruthy();
      expect(screen.getByText('3 h 12 min')).toBeTruthy();
      // Euros per hour left the bar and stayed in Earnings (AC-3).
      expect(screen.queryByText(/\/h/)).toBeNull();
      expect(screen.queryByText(/online/i)).toBeNull();
    });

    it('shows minutes without leading zero ("3 h 5 min") and Greek format ("3 ώρ. 12 λ." / "48 λ.") (AC-4)', async () => {
      mockView({
        kind: 'working',
        workSeconds: 3 * 3600 + 5 * 60,
        moneyCents: 2000,
        centsPerHour: 650,
        currencyCode: 'EUR',
      });

      const { rerender } = render(<ShiftFigures inFront={true} />);
      expect(screen.getByText('3 h 5 min')).toBeTruthy();

      await act(async () => {
        await i18n.changeLanguage('el');
      });
      mockView({
        kind: 'working',
        workSeconds: 11520,
        moneyCents: 3850,
        centsPerHour: 1203,
        currencyCode: 'EUR',
      });
      rerender(<ShiftFigures inFront={true} />);
      expect(screen.getByText('3 ώρ. 12 λ.')).toBeTruthy();

      mockView({
        kind: 'working',
        workSeconds: 48 * 60,
        moneyCents: 1500,
        centsPerHour: null,
        currencyCode: 'EUR',
      });
      rerender(<ShiftFigures inFront={true} />);
      expect(screen.getByText('48 λ.')).toBeTruthy();
      expect(screen.queryByText(/min/)).toBeNull();
    });

    it('shows only the break text on a break, in English and Greek (AC-3)', async () => {
      mockView({ kind: 'break', breakMinutes: 12 });
      const { rerender } = render(<ShiftFigures inFront={true} />);

      expect(screen.getByText('On break 12 min')).toBeTruthy();
      expect(screen.queryByText(/€/)).toBeNull();

      await act(async () => {
        await i18n.changeLanguage('el');
      });
      rerender(<ShiftFigures inFront={true} />);
      expect(screen.getByText('Διάλειμμα 12 λ.')).toBeTruthy();
    });

    it('has an accessibilityLabel naming this shift with money and time in English and Greek', async () => {
      mockView({
        kind: 'working',
        workSeconds: 11520, // 3 h 12 min / 3 ώρ. 12 λ.
        moneyCents: 3850, // €38.50
        centsPerHour: 1203,
        currencyCode: 'EUR',
      });

      const { rerender } = render(<ShiftFigures inFront={true} />);
      const enBox = screen.getByTestId('shift-figures');
      expect(enBox.props.accessible).toBe(true);
      expect(enBox.props.accessibilityLabel).toBe(
        'This shift: €38.50, 3 h 12 min',
      );

      await act(async () => {
        await i18n.changeLanguage('el');
      });
      rerender(<ShiftFigures inFront={true} />);
      const elBox = screen.getByTestId('shift-figures');
      expect(elBox.props.accessible).toBe(true);
      expect(elBox.props.accessibilityLabel).toBe(
        'Αυτή η βάρδια: €38.50, 3 ώρ. 12 λ.',
      );
    });

    it('passes inFront to useCurrentTimeWorked', () => {
      mockView({ kind: 'none' });
      render(<ShiftFigures inFront={false} />);
      expect(useCurrentTimeWorked).toHaveBeenCalledWith(false);
    });
  });

  it('reports where the bar itself ends, without the notices (spec 0088, AC-14)', () => {
    const onBarBottom = jest.fn();
    const { getByTestId } = render(
      <HomeBar
        userStatus={UserStatus.Online}
        onStatus={jest.fn()}
        inFront={true}
        onBarBottom={onBarBottom}
      />,
    );

    fireEvent(getByTestId('home-bar-row'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 44, width: 374, height: 64 } },
    });
    expect(onBarBottom).toHaveBeenCalledWith(108);
  });
});
