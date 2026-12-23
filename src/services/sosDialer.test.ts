import { Linking } from 'react-native';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import {
  EMERGENCY_DIAL_URL,
  dialEmergency,
  useDialerFailed,
} from './sosDialer';

// Spec 0093 (AC-5): whether the last try to open the dialer failed, kept outside the SOS screen.
describe('sosDialer (spec 0093, AC-5)', () => {
  let openURL: jest.SpyInstance;
  const settle = () => act(async () => {});

  beforeEach(async () => {
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
    // A good try forgets an earlier failure.
    dialEmergency();
    await settle();
    openURL.mockClear();
  });

  afterEach(() => {
    cleanup();
    openURL.mockRestore();
  });

  it('opens the dialer with 112 typed', () => {
    expect(EMERGENCY_DIAL_URL).toBe('tel:112');
    dialEmergency();
    expect(openURL).toHaveBeenCalledWith('tel:112');
  });

  it('remembers a failure that happened before anything was drawn, and forgets it at the next try', async () => {
    openURL.mockRejectedValueOnce(new Error('no dialer'));
    dialEmergency();
    await settle();

    // Drawn only now, after the first try failed.
    const { result } = renderHook(() => useDialerFailed());
    expect(result.current).toBe(true);

    // It goes at the next try.
    act(() => dialEmergency());
    expect(result.current).toBe(false);
    await settle();
    expect(result.current).toBe(false);
  });

  it('tells a drawn screen when a try fails', async () => {
    const { result } = renderHook(() => useDialerFailed());
    expect(result.current).toBe(false);

    openURL.mockRejectedValueOnce(new Error('no dialer'));
    await act(async () => {
      dialEmergency();
    });

    expect(result.current).toBe(true);
  });
});
