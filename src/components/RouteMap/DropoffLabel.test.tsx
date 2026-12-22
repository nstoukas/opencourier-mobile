import React from 'react';
import { StyleSheet, View } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { Marker } from 'react-native-maps';
import { control } from '@app/styles/theme';
import { DropoffLabel } from './DropoffLabel';

describe('DropoffLabel (spec 0083, AC-6)', () => {
  const coordinate = { latitude: 39.37, longitude: 22.95 };

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('draws the street in a StillMarker hanging below the pin coordinate, behind pins, with no line limit', () => {
    const { getByTestId, getByText, UNSAFE_getByType } = render(
      <DropoffLabel coordinate={coordinate} text="Κωνσταντά 112" />,
    );

    const marker = UNSAFE_getByType(Marker);
    expect(marker.props.testID).toBe('dropoff-label');
    expect(marker.props.coordinate).toEqual(coordinate);
    // Hangs from the pin's point so the pin itself never moves off the door.
    expect(marker.props.anchor).toEqual({ x: 0.5, y: 0 });
    // Drawn below pins (zIndex 0) so the street label never covers a pin.
    expect(marker.props.zIndex).toBe(-1);

    const labelText = getByText('Κωνσταντά 112');
    expect(labelText.type).toBe('Text');
    // No line limit: a long street wraps and is never cut.
    expect(labelText.props.numberOfLines).toBeUndefined();
    expect(labelText.props.maxFontSizeMultiplier).toBe(1.3);

    // Container caps width at 160 so long streets wrap cleanly.
    const wrapper = getByTestId('dropoff-label').findByType(View);
    const flatStyle = StyleSheet.flatten(wrapper.props.style);
    expect(flatStyle.maxWidth).toBe(160);
  });

  it('adjusts Apple Maps centerOffset from measured height so the label hangs below the pin', () => {
    const { getByTestId, UNSAFE_getByType } = render(
      <DropoffLabel coordinate={coordinate} text="Πολύ μεγάλος δρόμος 112" />,
    );

    // Before layout is measured, offset is half the pin's height.
    expect(UNSAFE_getByType(Marker).props.centerOffset).toEqual({
      x: 0,
      y: control.lg / 2,
    });

    const wrapper = getByTestId('dropoff-label').findByType(View);
    fireEvent(wrapper, 'layout', {
      nativeEvent: { layout: { width: 160, height: 40 } },
    });

    expect(UNSAFE_getByType(Marker).props.centerOffset).toEqual({
      x: 0,
      y: 40 / 2 + control.lg / 2,
    });
  });
});
