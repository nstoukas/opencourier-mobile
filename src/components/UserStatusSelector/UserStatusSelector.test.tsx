import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import {
  UserStatusSelector,
  statusButtonStyle,
  statusButtonColor,
  statusTextColor,
} from './UserStatusSelector';
import { styles } from './UserStatusSelector.styles';
import { UserStatus } from '@app/types/types';
import { Colors } from '@app/styles/colors';
import '@app/localization/i18n';

describe('UserStatusSelector', () => {
  it('does not log a unique key warning during rendering', () => {
    // Spy on console.error to detect React missing key warnings
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    renderer.create(
      <UserStatusSelector selected={UserStatus.Online} onPress={jest.fn()} />,
    );

    // Assert that no key warning was logged during rendering
    const keyWarningCall = consoleErrorSpy.mock.calls.find(
      call =>
        typeof call[0] === 'string' && call[0].includes('unique "key" prop'),
    );
    expect(keyWarningCall).toBeUndefined();

    consoleErrorSpy.mockRestore();
  });

  it('renders three status options with correct localized text', () => {
    const component = renderer.create(
      <UserStatusSelector selected={UserStatus.Online} onPress={jest.fn()} />,
    );

    // Extract text content from all rendered Text components
    const textNodes = component.root.findAllByType(Text);
    const renderedTexts = textNodes.map(node => node.props.children);

    expect(renderedTexts).toContain('Online');
    expect(renderedTexts).toContain('Last Call');
    expect(renderedTexts).toContain('Offline');
  });

  it('calls onPress with the corresponding UserStatus when an option is pressed', () => {
    const onPressMock = jest.fn();
    const component = renderer.create(
      <UserStatusSelector selected={UserStatus.Online} onPress={onPressMock} />,
    );

    // Locate TouchableOpacity for each status option (0: Online, 1: Last Call, 2: Offline)
    const touchables = component.root.findAllByType(TouchableOpacity);
    expect(touchables.length).toBe(3);

    // Invoke onPress for the third option (Offline)
    touchables[2].props.onPress();

    expect(onPressMock).toHaveBeenCalledTimes(1);
    expect(onPressMock).toHaveBeenCalledWith(UserStatus.Offline);
  });

  it('drives option background highlight based on selected status prop', () => {
    // Helper function to extract background color of the middle option (LastCall)
    const getMiddleOptionBackgroundColor = (selectedStatus: UserStatus) => {
      const component = renderer.create(
        <UserStatusSelector selected={selectedStatus} onPress={jest.fn()} />,
      );
      const tree = component.toJSON() as any;
      // tree.children[1] is the 2nd status item touchable (Last Call)
      // tree.children[1].children[0] is the inner View inside the touchable
      const innerView = tree.children[1].children[0];
      const flatStyle = StyleSheet.flatten(innerView.props.style);
      return flatStyle ? flatStyle.backgroundColor : undefined;
    };

    const bgWhenSelected = getMiddleOptionBackgroundColor(UserStatus.LastCall);
    const bgWhenNotSelected = getMiddleOptionBackgroundColor(
      UserStatus.Offline,
    );

    // Background color when selected ('#FAE48E') should differ from when not selected ('transparent')
    expect(bgWhenSelected).toBeDefined();
    expect(bgWhenNotSelected).toBeDefined();
    expect(bgWhenSelected).not.toEqual(bgWhenNotSelected);
  });

  it('re-colours option background in place when selected prop updates', () => {
    // Mount UserStatusSelector with selected set to Online
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <UserStatusSelector selected={UserStatus.Online} onPress={jest.fn()} />,
      );
    });

    // Helper to read middle option (Last Call) background color
    const getMiddleOptionBgColor = () => {
      const tree = component.toJSON() as any;
      const innerView = tree.children[1].children[0];
      return StyleSheet.flatten(innerView.props.style)?.backgroundColor;
    };

    expect(getMiddleOptionBgColor()).toEqual(Colors.transparent);

    // Update selected prop to LastCall on the same mounted instance
    act(() => {
      component.update(
        <UserStatusSelector
          selected={UserStatus.LastCall}
          onPress={jest.fn()}
        />,
      );
    });

    // Color must update in place to yellow1
    expect(getMiddleOptionBgColor()).toEqual(Colors.yellow1);
  });

  it('re-colours text color in place when selected prop updates', () => {
    // Mount UserStatusSelector with selected set to Online
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <UserStatusSelector selected={UserStatus.Online} onPress={jest.fn()} />,
      );
    });

    // Helper to read middle option (Last Call) text color
    const getMiddleOptionTextColor = () => {
      const tree = component.toJSON() as any;
      const textNode = tree.children[1].children[0].children[0];
      return StyleSheet.flatten(textNode.props.style)?.color;
    };

    expect(getMiddleOptionTextColor()).toEqual(Colors.gray3);

    // Update selected prop to LastCall on the same mounted instance
    act(() => {
      component.update(
        <UserStatusSelector
          selected={UserStatus.LastCall}
          onPress={jest.fn()}
        />,
      );
    });

    // Last Call text color when selected must update in place to black1
    expect(getMiddleOptionTextColor()).toEqual(Colors.black1);
  });

  describe('pure helper functions', () => {
    describe('statusButtonStyle', () => {
      it('returns correct container style for each status', () => {
        expect(statusButtonStyle(UserStatus.Online)).toEqual(
          styles.containerLeft,
        );
        expect(statusButtonStyle(UserStatus.LastCall)).toEqual(
          styles.containerMiddle,
        );
        expect(statusButtonStyle(UserStatus.Offline)).toEqual(
          styles.containerRight,
        );
      });
    });

    describe('statusButtonColor', () => {
      it('returns brand colors (green1, yellow1, red1) when option is selected', () => {
        expect(statusButtonColor(UserStatus.Online, UserStatus.Online)).toEqual(
          Colors.green1,
        );
        expect(
          statusButtonColor(UserStatus.LastCall, UserStatus.LastCall),
        ).toEqual(Colors.yellow1);
        expect(
          statusButtonColor(UserStatus.Offline, UserStatus.Offline),
        ).toEqual(Colors.red1);
      });

      it('returns transparent when option is not selected', () => {
        expect(
          statusButtonColor(UserStatus.Online, UserStatus.Offline),
        ).toEqual(Colors.transparent);
        expect(
          statusButtonColor(UserStatus.LastCall, UserStatus.Online),
        ).toEqual(Colors.transparent);
        expect(
          statusButtonColor(UserStatus.Offline, UserStatus.Online),
        ).toEqual(Colors.transparent);
      });
    });

    describe('statusTextColor', () => {
      it('returns specific text color for each status when selected (white for Online/Offline, black1 for LastCall)', () => {
        // Assert all three selected branches explicitly
        expect(statusTextColor(UserStatus.Online, UserStatus.Online)).toEqual(
          Colors.white,
        );
        expect(
          statusTextColor(UserStatus.LastCall, UserStatus.LastCall),
        ).toEqual(Colors.black1);
        expect(statusTextColor(UserStatus.Offline, UserStatus.Offline)).toEqual(
          Colors.white,
        );
      });

      it('returns gray3 when option is not selected', () => {
        expect(statusTextColor(UserStatus.Online, UserStatus.Offline)).toEqual(
          Colors.gray3,
        );
        expect(statusTextColor(UserStatus.LastCall, UserStatus.Online)).toEqual(
          Colors.gray3,
        );
        expect(statusTextColor(UserStatus.Offline, UserStatus.Online)).toEqual(
          Colors.gray3,
        );
      });
    });
  });

  // Spec 0082 (AC-7, row 306): 2 px input-coloured edge on unselected parts, chosen part's edge
  // matches its fill colour, and touching parts never draw a 4 px seam.
  describe('outline edges and seams (spec 0082, AC-7)', () => {
    // Expected token values from design-system-new/opencourier/tokens.json.
    const INPUT_COLOR = '#8f8d88';
    const EXPECTED_FILL: Record<UserStatus, string> = {
      [UserStatus.Online]: '#458155', // success
      [UserStatus.LastCall]: '#fae48e', // warning
      [UserStatus.Offline]: '#c8453e', // destructive
    };
    const STATUS_ORDER = [
      UserStatus.Online,
      UserStatus.LastCall,
      UserStatus.Offline,
    ] as const;

    // Reads the flattened style of each of the three rendered segment boxes (left, middle, right).
    const readPartStyles = (selected: UserStatus) => {
      const component = renderer.create(
        <UserStatusSelector selected={selected} onPress={jest.fn()} />,
      );
      const tree = component.toJSON() as any;
      return STATUS_ORDER.map((status, index) => ({
        status,
        style: StyleSheet.flatten(tree.children[index].children[0].props.style),
      }));
    };

    // Effective edge width on one side: side-specific override if set, otherwise borderWidth.
    const sideWidth = (
      style: Record<string, any>,
      side: 'Left' | 'Right' | 'Top' | 'Bottom',
    ): number => {
      const specific = style[`border${side}Width`];
      return specific !== undefined ? specific : style.borderWidth ?? 0;
    };

    it.each(STATUS_ORDER)(
      'when %s is chosen, its edge matches its fill colour and the other two parts have a 2 px input (#8f8d88) edge',
      selected => {
        const parts = readPartStyles(selected);

        for (const { status, style } of parts) {
          expect(style.borderWidth).toBe(2);
          if (status === selected) {
            expect(style.backgroundColor).toBe(EXPECTED_FILL[selected]);
            expect(style.borderColor).toBe(EXPECTED_FILL[selected]);
            expect(style.borderColor).toBe(style.backgroundColor);
          } else {
            expect(style.backgroundColor).toBe('transparent');
            expect(style.borderColor).toBe(INPUT_COLOR);
          }
        }
      },
    );

    it('updates the chosen edge colour in place when selected changes', () => {
      let component: renderer.ReactTestRenderer;
      act(() => {
        component = renderer.create(
          <UserStatusSelector
            selected={UserStatus.Online}
            onPress={jest.fn()}
          />,
        );
      });

      const borderColors = () => {
        const tree = component.toJSON() as any;
        return [0, 1, 2].map(
          i =>
            StyleSheet.flatten(tree.children[i].children[0].props.style)
              .borderColor,
        );
      };

      expect(borderColors()).toEqual([
        EXPECTED_FILL[UserStatus.Online],
        INPUT_COLOR,
        INPUT_COLOR,
      ]);

      act(() => {
        component.update(
          <UserStatusSelector
            selected={UserStatus.Offline}
            onPress={jest.fn()}
          />,
        );
      });

      expect(borderColors()).toEqual([
        INPUT_COLOR,
        INPUT_COLOR,
        EXPECTED_FILL[UserStatus.Offline],
      ]);
    });

    it('draws a 2 px seam (never 4 px) where touching parts meet, while keeping a 2 px outer frame', () => {
      const [left, middle, right] = readPartStyles(UserStatus.Online).map(
        part => part.style,
      );

      // Outer frame: 2 px all around.
      expect(sideWidth(left, 'Left')).toBe(2);
      expect(sideWidth(right, 'Right')).toBe(2);
      for (const part of [left, middle, right]) {
        expect(sideWidth(part, 'Top')).toBe(2);
        expect(sideWidth(part, 'Bottom')).toBe(2);
      }

      // Touching seams: left's right edge + middle's left edge, and middle's right + right's left.
      expect(sideWidth(left, 'Right') + sideWidth(middle, 'Left')).toBe(2);
      expect(sideWidth(middle, 'Right') + sideWidth(right, 'Left')).toBe(2);
      expect(sideWidth(middle, 'Left')).toBe(0);
      expect(sideWidth(right, 'Left')).toBe(0);
    });
  });
});
