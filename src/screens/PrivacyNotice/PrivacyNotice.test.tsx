import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import * as notices from '@app/services/privacyNotice';
import { PrivacyNoticeScreen } from './PrivacyNotice';

describe('Privacy notice screen (spec 0078, AC-22, AC-25)', () => {
  const navigation = { goBack: jest.fn() };
  let fetchSpy: jest.SpyInstance;

  const renderScreen = () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <PrivacyNoticeScreen navigation={navigation} />
      </QueryClientProvider>,
    );
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('el');
    fetchSpy = jest.spyOn(notices, 'fetchPublicRiderNotice');
  });

  afterEach(() => fetchSpy.mockRestore());

  it('shows the notice text and asks for it in the rider language (Greek)', async () => {
    fetchSpy.mockResolvedValue({
      content: '# Τίτλος\n\nΤο κείμενο.',
      isDraft: false,
      approvedAt: '2026-12-17T10:00:00.000Z',
    });
    renderScreen();
    expect(await screen.findByText('Το κείμενο.')).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledWith('el');
  });

  it('asks for English when the app speaks English', async () => {
    await i18n.changeLanguage('en');
    fetchSpy.mockResolvedValue({
      content: 'Hello',
      isDraft: false,
      approvedAt: '2026-12-17T10:00:00.000Z',
    });
    renderScreen();
    expect(await screen.findByText('Hello')).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledWith('en');
  });

  it('says a never approved notice is a draft (AC-22)', async () => {
    fetchSpy.mockResolvedValue({
      content: 'Body',
      isDraft: true,
      approvedAt: null,
    });
    renderScreen();
    expect(
      await screen.findByText(i18n.t('translations:privacy_notice_draft')),
    ).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
  });

  it('shows the approval day for an approved notice and no draft label (AC-22)', async () => {
    fetchSpy.mockResolvedValue({
      content: 'Body',
      isDraft: false,
      approvedAt: '2026-12-17T10:00:00.000Z',
    });
    renderScreen();
    expect(
      await screen.findByText(
        i18n.t('translations:privacy_notice_approved', {
          date: '17/12/2026',
        }),
      ),
    ).toBeTruthy();
    expect(
      screen.queryByText(i18n.t('translations:privacy_notice_draft')),
    ).toBeNull();
  });

  it('says so when it could not load, and a pull down retries it', async () => {
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    renderScreen();
    expect(
      await screen.findByText(i18n.t('translations:privacy_notice_failed')),
    ).toBeTruthy();

    fetchSpy.mockResolvedValue({
      content: 'Back again',
      isDraft: false,
      approvedAt: null,
    });
    // The pull down is the ScrollView's refreshControl; call its onRefresh.
    const scroll = screen.UNSAFE_getByType(require('react-native').ScrollView);
    scroll.props.refreshControl.props.onRefresh();
    await waitFor(() => expect(screen.getByText('Back again')).toBeTruthy());
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('goes back from the back button', async () => {
    fetchSpy.mockResolvedValue({
      content: 'x',
      isDraft: false,
      approvedAt: null,
    });
    renderScreen();
    await screen.findByText('x');
    fireEvent.press(screen.getByTestId('screen-back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('offers Try again when it could not load, and that reads it again (spec 0089, AC-20)', async () => {
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    renderScreen();
    await screen.findByText(i18n.t('translations:privacy_notice_failed'));

    fetchSpy.mockResolvedValue({
      content: 'Back again',
      isDraft: false,
      approvedAt: null,
    });
    fireEvent.press(screen.getByText(i18n.t('translations:removal_try_again')));

    expect(await screen.findByText('Back again')).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
