import i18n from '@app/localization/i18n';

// Row 403: the rider app's small fixes. The exact words of every changed or new text, in both languages.
describe('the words of row 403', () => {
  const values = {
    amount: '€3.50',
    minutes: 12,
    delay: 5,
    restaurant: 'Alkyoni',
    metres: 30,
    distance: '30 μ.',
    from: 'σε καμία',
    to: 'έως 1',
  };

  it.each([
    ['address_note_add', 'el', 'Προσθήκη σημείωσης'],
    ['start_recieving_orders', 'en', "You'll get new offers."],
    ['start_recieving_orders', 'el', 'Θα λαμβάνετε νέες προτάσεις.'],
    [
      'online_sign_hidden_body',
      'en',
      'Android will not show that you are online. Dispatch can see where you are while you work, only to give out jobs. No history is kept, except for an SOS.',
    ],
    [
      'online_sign_hidden_body',
      'el',
      'Το Android δεν θα δείχνει ότι είστε σε σύνδεση. Ο συντονισμός βλέπει πού βρίσκεστε όσο εργάζεστε, μόνο για να μοιράζει παραγγελίες. Δεν κρατιέται ιστορικό, εκτός από SOS.',
    ],
    ['removal_notice_approved_paid', 'en', '€3.50 goes to your earnings.'],
    ['removal_notice_approved_paid', 'el', 'Πληρώνεστε €3.50.'],
    ['removal_notice_approved_not_paid', 'en', 'This reason is not paid.'],
    ['removal_notice_approved_not_paid', 'el', 'Αυτός ο λόγος δεν αμείβεται.'],
    ['cancelled_reminder_food', 'en', 'Return the food, then tap here.'],
    ['cancelled_reminder_food', 'el', 'Επιστρέψτε το φαγητό. Πατήστε εδώ.'],
    ['ready_preparing', 'el', 'Σε προετοιμασία, ~12 λ.'],
    ['ready_notice_delay', 'el', 'Alkyoni: +5 λ., έτοιμο σε ~12 λ.'],
    ['metres_short', 'en', '30 m'],
    ['metres_short', 'el', '30 μ.'],
    ['pin_moved', 'el', 'Το σημείο μετακινήθηκε (30 μ.). Ευχαριστούμε.'],
    ['how_change_line', 'el', 'Πριν: σε καμία · Τώρα: έως 1'],
  ])('%s (%s)', (key, language, words) => {
    expect(i18n.getFixedT(language)(`translations:${key}`, values)).toBe(words);
  });

  // Binding value 5: the question before going Online never urges a rider to earn.
  it.each(['en', 'el'])(
    'the go Online question has no word about earning or money (%s)',
    language => {
      const t = i18n.getFixedT(language);
      expect(t('translations:start_recieving_orders')).not.toMatch(
        /earn|money|pay|κερδ|χρήμ|λεφτ|αμοιβ|πληρ/i,
      );
    },
  );
});
