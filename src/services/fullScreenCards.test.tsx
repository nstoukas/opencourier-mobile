import { act, renderHook } from '@testing-library/react-native';
import {
  useFullScreenCardShowing,
  useReportFullScreenCard,
} from './fullScreenCards';

// Review of spec 0078 slice 4: Home's full screen job cards tell the router's privacy notice they cover the screen.
describe('fullScreenCards store (spec 0078 review)', () => {
  // A card that reports through the hook, and a reader like the privacy notice's.
  const mountCard = (name: string, initial: boolean) =>
    renderHook(
      ({ showing }: { showing: boolean }) =>
        useReportFullScreenCard(name, showing),
      { initialProps: { showing: initial } },
    );

  it('is false when no card is showing', () => {
    const reader = renderHook(() => useFullScreenCardShowing());
    expect(reader.result.current).toBe(false);
  });

  it('turns true while a card shows and false when it stops showing', () => {
    const reader = renderHook(() => useFullScreenCardShowing());
    const card = mountCard('cancelled', false);
    expect(reader.result.current).toBe(false);

    act(() => card.rerender({ showing: true }));
    expect(reader.result.current).toBe(true);

    act(() => card.rerender({ showing: false }));
    expect(reader.result.current).toBe(false);
    card.unmount();
  });

  it('a card that unmounts while showing stops counting', () => {
    const reader = renderHook(() => useFullScreenCardShowing());
    const card = mountCard('cancelled', true);
    expect(reader.result.current).toBe(true);

    act(() => card.unmount());
    expect(reader.result.current).toBe(false);
  });

  it('stays true while either of two cards shows, and false only when both are gone', () => {
    const reader = renderHook(() => useFullScreenCardShowing());
    const cancelled = mountCard('cancelled', true);
    const takenAway = mountCard('takenAway', true);
    expect(reader.result.current).toBe(true);

    act(() => cancelled.rerender({ showing: false }));
    expect(reader.result.current).toBe(true);

    act(() => takenAway.rerender({ showing: false }));
    expect(reader.result.current).toBe(false);
    cancelled.unmount();
    takenAway.unmount();
  });

  it('a reader that mounts later sees a card already showing', () => {
    const card = mountCard('takenAway', true);
    const reader = renderHook(() => useFullScreenCardShowing());
    expect(reader.result.current).toBe(true);
    act(() => card.unmount());
    expect(reader.result.current).toBe(false);
  });
});
