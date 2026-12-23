import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import '@app/localization/i18n';
import { useJobContact } from '@app/hooks/useJobContact';
import { CallDispatch, CallDispatchIcon } from './CallDispatch';

jest.mock('@app/hooks/useJobContact', () => ({ useJobContact: jest.fn() }));

// Row 72, spec 0091 (AC-7, AC-9).
describe('CallDispatch', () => {
  const contact = (data: object | undefined) =>
    (useJobContact as jest.Mock).mockReturnValue({ data });

  it('opens the dialer with the co-op number, without a polling timer', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    contact({ dispatchPhoneNumber: '+30 24210 11111' });
    render(<CallDispatch />);

    fireEvent.press(screen.getByText('Call dispatch'));
    expect(openURL).toHaveBeenCalledWith(expect.stringMatching(/^tel:\+30/));
    expect(useJobContact).toHaveBeenCalledWith(false);
    openURL.mockRestore();
  });

  it.each([undefined, {}, { dispatchPhoneNumber: null }])(
    'draws nothing with the contact %j',
    data => {
      contact(data);
      render(<CallDispatch />);

      expect(screen.toJSON()).toBeNull();
    },
  );
});

// Spec 0092 (AC-7): the same call as an icon, for the top of Chat.
describe('CallDispatchIcon', () => {
  const contact = (data: object | undefined) =>
    (useJobContact as jest.Mock).mockReturnValue({ data });

  it('is a button named "Call dispatch" that opens the dialer', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    contact({ dispatchPhoneNumber: '+30 24210 11111' });
    render(<CallDispatchIcon />);

    const button = screen.getByLabelText('Call dispatch');
    expect(button.props.accessibilityRole).toBe('button');
    fireEvent.press(button);
    expect(openURL).toHaveBeenCalledWith(expect.stringMatching(/^tel:\+30/));
    openURL.mockRestore();
  });

  it.each([undefined, {}, { dispatchPhoneNumber: null }])(
    'draws nothing with the contact %j',
    data => {
      contact(data);
      render(<CallDispatchIcon />);

      expect(screen.toJSON()).toBeNull();
    },
  );
});
