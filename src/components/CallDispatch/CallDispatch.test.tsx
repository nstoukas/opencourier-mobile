import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import '@app/localization/i18n';
import { useJobContact } from '@app/hooks/useJobContact';
import { CallDispatch } from './CallDispatch';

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
