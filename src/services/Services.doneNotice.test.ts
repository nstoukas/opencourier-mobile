import { act, cleanup, renderHook } from '@testing-library/react-native';
import { services } from './service';
import { setDoneNotice, useDoneNotice } from './doneNotice';

// Spec 0087 (AC-13): logout forgets what the last rider finished.
describe('Services logout and the done notice', () => {
  afterEach(() => {
    cleanup();
  });

  it('services.logout() clears it', () => {
    const done = renderHook(() => useDoneNotice()).result;
    act(() => setDoneNotice({ kind: 'delivered', deliveryId: 'del-1' }));
    expect(done.current).not.toBeNull();

    act(() => {
      services.logout();
    });

    expect(done.current).toBeNull();
  });
});
