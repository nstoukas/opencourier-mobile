import React from 'react';
import { NativeModules, Text } from 'react-native';
import { cleanup, render } from '@testing-library/react-native';
import { useReportReady } from './useReportReady';

// Small harness component so we can mount and re-render the real hook.
const Harness = ({ label }: { label: string }) => {
  useReportReady();
  return <Text>{label}</Text>;
};

describe('useReportReady (scope row 433)', () => {
  let originalMeasure: unknown;

  beforeEach(() => {
    originalMeasure = NativeModules.Measure;
  });

  afterEach(() => {
    cleanup();
    NativeModules.Measure = originalMeasure;
  });

  it('calls NativeModules.Measure.reportReady() once on mount', () => {
    const reportReady = jest.fn();
    NativeModules.Measure = { reportReady };

    render(<Harness label="first" />);

    expect(reportReady).toHaveBeenCalledTimes(1);
  });

  it('does not call reportReady() again when the component redraws', () => {
    const reportReady = jest.fn();
    NativeModules.Measure = { reportReady };

    const { rerender } = render(<Harness label="first" />);
    expect(reportReady).toHaveBeenCalledTimes(1);

    rerender(<Harness label="second" />);
    rerender(<Harness label="third" />);

    expect(reportReady).toHaveBeenCalledTimes(1);
  });

  it('does not throw when NativeModules.Measure is missing (iPhone)', () => {
    NativeModules.Measure = undefined;

    expect(() => {
      const { rerender } = render(<Harness label="first" />);
      rerender(<Harness label="second" />);
    }).not.toThrow();
  });
});
