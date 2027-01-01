// The courier app's Greek (spec 0054, AC-1): every key of ../en/translations.ts, in the same order.
// Drafted by Claude during the build; a Greek speaking co-op member checks it before go live
// (docs/translations/greek-review.md at the workspace root). Wording rules (AC-10): plain everyday
// Greek, always the polite plural, "διανομέας" for rider, "κατάστημα" for restaurant, "συνεταιρισμός"
// for the co-op, "συντονισμός" for dispatch; no Greeklish. Before a time, no "στις" (it is "στη" at one
// o'clock): a label with a colon, a dash between two times, or "έως".
import type en from '../en/translations';

// `typeof en` is the shape of the English file: TypeScript refuses this object if a key is missing or
// added only here.
const translations: typeof en = {
  // Spec 0014: the Home banner while dispatch is stopped, or about to be.
  dispatch_stopped_title: 'Παύση διανομών',
  dispatch_stops_soon_title: 'Παύση διανομών σε λίγο',
  // Row 207: the notice when a stop starts (its title above) or ends, and its Android channel.
  dispatch_stopped_notice_until: 'Έως {{until}} ({{reason}})',
  dispatch_stopped_notice_open: 'Έως την επανέναρξη ({{reason}})',
  dispatch_restarted_title: 'Επανέναρξη διανομών',
  dispatch_stop_channel: 'Παύσεις διανομών',
  // Spec 0013: the co-op issues and resets every rider's login.
  forgot_password: 'Ξεχάσατε τον κωδικό πρόσβασης;',
  emergency_contact: 'Επαφή έκτακτης ανάγκης',
  language: 'Γλώσσα',
  // Spec 0054 (AC-1): the language setting. Each language's own name, the same in both files (never
  // translated, so a rider who cannot read the other language still finds theirs).
  language_name_el: 'Ελληνικά',
  language_name_en: 'English',
  language_explained: 'Αλλάζουν και τα email που σας στέλνει ο συνεταιρισμός.',
  language_not_sent: 'Δεν στάλθηκε στον συνεταιρισμό',
  language_not_sent_line:
    'Θα σταλεί στην επόμενη σύνδεσή σας. Για να δοκιμάσετε τώρα, πατήστε ξανά τη γλώσσα.',
  log_in: 'Σύνδεση',
  continue: 'Συνέχεια',
  email: 'Email',
  password: 'Κωδικός πρόσβασης',
  show: 'Εμφάνιση κωδικού',
  hide: 'Απόκρυψη κωδικού',
  online: 'Σε σύνδεση',
  // What a screen reader says for the money and the time in Home's bar.
  shift_figures_a11y: 'Αυτή η βάρδια: {{money}}, {{time}}',
  // Spec 0085: the offer panel.
  offer_ends_in_seconds: 'Λήγει σε {{seconds}} δευτ.',
  offer_ends_in_minutes: 'Λήγει σε {{minutes}} λεπτά',
  accept_hold_word: 'Κρατήστε',
  offer_answer_not_sent: 'Η απάντηση δεν στάλθηκε',
  offer_answer_hold_again: 'Κρατήστε ξανά το κουμπί.',
  offer_answer_not_accepted: 'Η απάντηση δεν έγινε δεκτή',
  offer_auto_accept_failed: 'Η αυτόματη αποδοχή δεν έγινε',
  offer_auto_accept_by_hand: 'Κρατήστε την Αποδοχή για να την πάρετε.',
  offer_alert_new: 'Νέα πρόταση',
  // Spec 0084: Home's notices.
  connection_retrying: 'Γίνεται νέα προσπάθεια',
  connection_reopen: 'Ανοίξτε ξανά την εφαρμογή',
  connection_steps_waiting_one: '{{count}} βήμα θα σταλεί μόνο του',
  connection_steps_waiting_other: '{{count}} βήματα θα σταλούν μόνα τους',
  weak_signal_title: 'Αδύναμο σήμα GPS',
  weak_signal_line: 'Η θέση σας μπορεί να απέχει {{metres}} μ.',
  route_navigation_works: 'Η πλοήγηση δουλεύει κανονικά',
  notice_dismiss: 'Απόκρυψη: {{title}}',
  notices_more_one: '{{count}} ακόμη ειδοποίηση',
  notices_more_other: '{{count}} ακόμη ειδοποιήσεις',
  notices_less: 'Λιγότερα',
  step_refused_title: 'Το «{{step}}» δεν έγινε δεκτό',
  step_refused_line: '{{restaurant}}. Καλέστε τον συνεταιρισμό',
  connection_off: 'Χωρίς σύνδεση',
  offline: 'Εκτός σύνδεσης',
  last_call: 'Τελευταία παραγγελία',
  // The short word for Last call in Home's bar.
  last_call_tag: 'Τελευταία',
  // Spec 0027: shifts.
  shifts: 'Βάρδιες',
  shift_banner_on: 'Σε βάρδια έως {{time}}',
  shift_banner_free: 'Εκτός βάρδιας, ελεύθερη ώρα',
  shift_reminder_title: 'Η βάρδιά σας ξεκινά σε λίγο',
  shift_reminder_body: 'Έναρξη βάρδιας: {{time}}.',
  shift_mine: 'Οι βάρδιές σας',
  // Spec 0049 (row 79): the rider's own Offline records during booked shifts.
  shift_offline_records: 'Καταγραφές στις βάρδιές σας',
  shift_schedule: 'Επόμενες 14 ημέρες',
  shift_none_booked: 'Δεν έχετε κλείσει βάρδιες.',
  shift_none_scheduled: 'Δεν υπάρχουν βάρδιες στο πρόγραμμα.',
  shift_book: 'Κράτηση',
  shift_booked: 'Κρατημένη',
  shift_full: 'Πλήρης',
  shift_closed: 'Κλειστή',
  // i18next v4 plurals (spec 0054): the key with _one, then with _other (Greek has the same two forms).
  shift_places_left_one: 'Απομένει {{count}} θέση',
  shift_places_left_other: 'Απομένουν {{count}} θέσεις',
  shift_drop: 'Αποδέσμευση',
  shift_drop_until: 'Μπορείτε να αποδεσμευτείτε από αυτήν έως τις {{until}}.',
  shift_drop_confirm_title: 'Αποδέσμευση από αυτή τη βάρδια;',
  shift_drop_confirm_body: '{{shift}}. Η θέση της επιστρέφει στο πρόγραμμα.',
  shift_swap_offer: 'Διάθεση για ανταλλαγή',
  shift_swap_withdraw: 'Απόσυρση ανταλλαγής',
  shift_swap_offered:
    'Διαθέσιμη για ανταλλαγή. Μπορεί να την πάρει άλλος διανομέας.',
  shift_swap_take: 'Ανάληψη βάρδιας',
  shift_action_failed:
    'Δεν ήταν δυνατή η επικοινωνία με τον συνεταιρισμό. Δοκιμάστε ξανά όταν έχετε σήμα.',
  location_permission: 'Άδεια τοποθεσίας',
  location_permission_hint: 'Για προτάσεις, παράδοση και SOS',
  location_permission_off: 'Κλειστή. Δεν λαμβάνετε προτάσεις.',
  // The tabs' own words; the other two are `earnings` and `settings` (spec 0088).
  tab_map: 'Χάρτης',
  tab_more: 'Περισσότερα',
  auto_accept_orders: 'Αυτόματη αποδοχή παραγγελιών',
  earnings: 'Αποδοχές',
  settings: 'Ρυθμίσεις',
  // Row 84 (wishlist item 35): Settings holds six things; the account is in More.
  account: 'Λογαριασμός',
  privacy_notice: 'Απόρρητο',
  privacy_notice_draft: 'Προσχέδιο',
  privacy_notice_approved: 'Εγκρίθηκε {{date}}',
  privacy_notice_failed: 'Δεν φορτώθηκε',
  privacy_notice_once_title: 'Απόρρητο',
  privacy_notice_ok: 'Εντάξει',
  offer_sound: 'Ήχος προτάσεων',
  offer_sound_play: 'Ακούστε τον ήχο προτάσεων',
  offer_sound_silenced: 'Ο ήχος δεν ακούστηκε',
  offer_sound_silenced_line:
    'Το τηλέφωνό σας είναι σε σίγαση, δόνηση ή «Μην ενοχλείτε». Ούτε οι προτάσεις θα χτυπήσουν.',
  offer_sound_volume: 'Αλλαγή έντασης',
  offer_sound_change: 'Αλλαγή ήχου προτάσεων',
  offer_sound_change_explained:
    'Χτυπούν δύο ειδοποιήσεις: «{{offers}}» και «{{waiting}}». Αλλάξτε τον ήχο και στις δύο.',
  offer_sound_none: 'Οι προτάσεις δεν θα χτυπούν',
  offer_sound_none_line:
    'Η ειδοποίηση «{{offers}}» δεν έχει ήχο. Διαλέξτε έναν.',
  auto_accept_more: 'Αποδέχεται κάθε πρόταση μόλις φτάσει, με δικό της ήχο.',
  emergency_contact_more: 'Ο συνεταιρισμός τη βλέπει όταν στέλνετε SOS.',
  ring_check: 'Είναι έτοιμο το τηλέφωνό μου να χτυπήσει;',
  ring_check_checking: 'Έλεγχος…',
  ring_check_all_good: 'Ναι. Οι προτάσεις θα χτυπήσουν.',
  ring_check_all_we_can: 'Όσα ελέγχει η εφαρμογή είναι εντάξει.',
  ring_check_needs_fixing: 'Όχι ακόμη. Κάτι θέλει διόρθωση.',
  ring_check_intro: 'Τίποτα δεν αποθηκεύεται ούτε στέλνεται στον συνεταιρισμό.',
  ring_check_short: 'Είναι έτοιμο το τηλέφωνό μου;',
  ring_check_again: 'Νέος έλεγχος',
  ring_check_ok: 'Εντάξει',
  ring_check_label_notifications: 'Ειδοποιήσεις',
  ring_check_label_offer_alerts: 'Ειδοποιήσεις προτάσεων',
  ring_check_label_full_screen: 'Προτάσεις σε κλειδωμένο τηλέφωνο',
  ring_check_label_sound: 'Ήχος',
  ring_check_label_battery: 'Εξοικονόμηση μπαταρίας',
  ring_check_maker: 'Λειτουργία στο παρασκήνιο',
  ring_check_maker_line:
    'Δείτε αν επιτρέπεται. Η εφαρμογή δεν μπορεί να το ελέγξει.',
  ring_problem_notifications_off:
    'Οι ειδοποιήσεις είναι κλειστές για αυτή την εφαρμογή, οπότε οι προτάσεις δεν μπορούν να χτυπήσουν ούτε να φανούν.',
  ring_problem_offer_alerts_off:
    'Οι ειδοποιήσεις προτάσεων είναι κλειστές στις ρυθμίσεις του τηλεφώνου για αυτή την εφαρμογή.',
  ring_problem_full_screen_off:
    'Οι προτάσεις δεν μπορούν να γεμίσουν την οθόνη όταν το τηλέφωνο είναι κλειδωμένο. Έρχονται ως μικρή ειδοποίηση που μπορεί να σας ξεφύγει.',
  ring_problem_phone_silent:
    'Το τηλέφωνό σας είναι σε σίγαση. Οι προτάσεις δεν θα χτυπήσουν.',
  ring_problem_phone_vibrate:
    'Το τηλέφωνό σας είναι μόνο σε δόνηση. Οι προτάσεις δεν θα χτυπήσουν.',
  ring_problem_do_not_disturb:
    'Το «Μην ενοχλείτε» είναι ανοιχτό. Οι προτάσεις μπορεί να μη χτυπήσουν.',
  ring_problem_battery_optimised:
    'Η εξοικονόμηση μπαταρίας μπορεί να καθυστερεί τις προτάσεις όταν η οθόνη είναι σβηστή. Στις ρυθμίσεις της εφαρμογής, ανοίξτε τη μπαταρία και επιλέξτε «Χωρίς περιορισμούς» ή «Χωρίς βελτιστοποίηση».',
  log_out: 'Αποσύνδεση',
  leave_at_door: 'Αφήστε τη στην πόρτα',
  apple_maps: 'Apple Maps',
  google_maps: 'Google Maps',
  waze: 'Waze',
  today: 'Σήμερα',
  yesterday: 'Χθες',
  // Row 112: a day or week that paid for waits, removals or cancelled jobs but had no drop off.
  earnings_paid_without_deliveries: 'Αμοιβή για άλλη εργασία, χωρίς παραδόσεις',
  online_service_channel: 'Κατάσταση σύνδεσης',
  online_sign_hidden_title: 'Οι ειδοποιήσεις είναι απενεργοποιημένες',
  online_sign_hidden_body:
    'Το Android δεν θα δείχνει ότι είστε σε σύνδεση. Ο συντονισμός βλέπει πού βρίσκεστε όσο εργάζεστε, μόνο για να μοιράζει παραγγελίες. Δεν κρατιέται ιστορικό, εκτός από SOS.',
  online_sign_hidden_turn_on: 'Ενεργοποίηση ειδοποιήσεων',
  online_service_title_waiting: 'Το OpenCourier είναι σε σύνδεση',
  online_service_body_waiting:
    'Ο συντονισμός βλέπει πού βρίσκεστε όσο εργάζεστε, μόνο για να μοιράζει παραγγελίες. Δεν κρατιέται ιστορικό, εκτός από SOS. Περάστε εκτός σύνδεσης για να σταματήσει.',
  online_service_title_job: 'OpenCourier: διανομή σε εξέλιξη',
  online_service_body_job:
    'Η τοποθεσία σας κοινοποιείται μέχρι να τελειώσει αυτή η διανομή.',
  // SOS (spec 0022).
  online_service_title_sos: 'SOS ενεργό',
  online_service_body_sos: 'Η θέση σας κοινοποιείται στον συνεταιρισμό.',
  online_service_body_sos_no_location:
    'Η τοποθεσία είναι κλειστή. Ο συνεταιρισμός δεν βλέπει πού είστε.',
  sos_button: 'SOS',
  sos_button_hint:
    'Κρατήστε πατημένο 3 δευτερόλεπτα για να καλέσετε το 112 και να ειδοποιήσετε τον συνεταιρισμό',
  sos_active_banner: 'SOS ενεργό',
  location_off_banner: 'Η τοποθεσία είναι κλειστή',
  location_off_turn_on: 'Πατήστε για άνοιγμα',
  sos_title: 'SOS',
  sos_alerted: 'Ο συνεταιρισμός ειδοποιήθηκε',
  sos_alerting: 'Ειδοποίηση του συνεταιρισμού…',
  sos_sharing_note: 'Η θέση σας κοινοποιείται στον συνεταιρισμό.',
  sos_no_location:
    'Χωρίς ακριβή τοποθεσία ο συνεταιρισμός δεν βλέπει πού είστε.',
  sos_call_112: 'Κλήση 112',
  sos_call_112_hint:
    'Ανοίγει την οθόνη κλήσης με το 112 έτοιμο. Πατήστε κλήση.',
  sos_im_safe: 'Είμαι ασφαλής',
  sos_false_alarm: 'Ψευδής συναγερμός',
  sos_confirm_safe_title: 'Είστε ασφαλής;',
  sos_confirm_false_alarm_title: 'Ψευδής συναγερμός;',
  sos_confirm_yes: 'Ναι, τερματισμός SOS',
  sos_ended_by_coop: 'Ο συνεταιρισμός έκλεισε το SOS σας',
  ready_ready: 'Έτοιμο',
  ready_preparing: 'Σε προετοιμασία, ~{{minutes}} λ.',
  ready_due_now: 'Σε προετοιμασία, αναμένεται τώρα',
  ready_channel: 'Ώρες ετοιμότητας',
  ready_notice_title: 'Ώρα ετοιμότητας φαγητού',
  ready_notice_food_ready: '{{restaurant}}: το φαγητό είναι έτοιμο',
  ready_notice_delay:
    '{{restaurant}}: +{{delay}} λ., έτοιμο σε ~{{minutes}} λ.',
  ready_notice_changed: '{{restaurant}}: η ώρα ετοιμότητας άλλαξε',
  job_edited_title: 'Αλλαγή στην παραγγελία',
  // Spec 0055: ο συντονισμός σημείωσε μια παραγγελία ως παραδομένη για τον διανομέα.
  job_finished_by_dispatch:
    'Ο συντονισμός σημείωσε την #{{shortId}} ως παραδομένη.',
  job_finished_offline: 'Είσαι εκτός σύνδεσης.',
  job_finished_channel: 'Παραγγελίες που ολοκλήρωσε ο συντονισμός',
  // Row 368: dispatch accepted an offer for the rider. {{job}} is the restaurant and the order's code.
  job_accepted_by_dispatch: 'Ο συντονισμός αποδέχτηκε για εσάς: {{job}}',
  job_accepted_hand_back: 'Μπορείτε να την επιστρέψετε έως τις {{time}}.',
  job_accepted_channel: 'Παραγγελίες που αποδέχτηκε ο συντονισμός',
  // Spec 0081 (AC-13): dispatch recorded what happened to cancelled food for the rider.
  food_outcome_returned: 'Η διανομή κατέγραψε επιστροφή φαγητού, #{{code}}',
  food_outcome_not_returned:
    'Η διανομή κατέγραψε μη επιστροφή φαγητού, #{{code}}',
  job_edited_notice: '{{restaurant}}: {{what}}',
  job_edited_line: 'Αλλαγή από το κατάστημα: {{what}}',
  job_edited_notes: 'σημειώσεις',
  job_edited_times: 'ώρες',
  sos_no_accept:
    'Δεν μπορείτε να αναλάβετε παραγγελία κατά τη διάρκεια SOS. Πατήστε πρώτα «Είμαι ασφαλής».',
  sos_logout_title: 'Το SOS σας είναι ενεργό',
  sos_logout_body:
    'Αν αποσυνδεθείτε, η θέση σας παύει να κοινοποιείται. Ο συνεταιρισμός εξακολουθεί να βλέπει το SOS σας μέχρι να το κλείσει.',
  sos_logout_confirm: 'Αποσύνδεση παρ’ όλα αυτά',
  // Spec 0051 (row 108, AC-9): why a session ended, when the server said so.
  session_deactivated_title: 'Ο λογαριασμός σας απενεργοποιήθηκε',
  session_deactivated_body:
    'Ο λογαριασμός σας απενεργοποιήθηκε από τον συνεταιρισμό. Αν πιστεύετε ότι πρόκειται για λάθος, επικοινωνήστε με τον συνεταιρισμό.',
  session_credentials_title: 'Συνδεθείτε ξανά',
  session_credentials_body:
    'Ο κωδικός πρόσβασης ή το email σύνδεσης άλλαξε. Συνδεθείτε ξανά.',
  session_notice_ok: 'Εντάξει',
  // Spec 0050 (row 76, AC-8): monthly statements on Earnings.
  statements_title: 'Μηνιαίες εκκαθαρίσεις',
  statements_note: 'Αρχείο της εργασίας σας, όχι τιμολόγιο.',
  statements_none: 'Καμία εκκαθάριση ακόμη',
  statements_failed: 'Δεν ήταν δυνατό να ανοίξει η εκκαθάριση',
  statements_no_app:
    'Καμία εφαρμογή στο τηλέφωνο δεν ανοίγει αρχεία {{format}}',
  statements_load_failed: 'Οι εκκαθαρίσεις δεν φορτώθηκαν',
  statements_open: 'Εκκαθάριση, {{month}}, {{format}}',
  account_change_statement:
    'Ο συνεταιρισμός κατέβασε την εκκαθάρισή σας: {{month}}',
  // Spec 0051 (AC-7, AC-8, cross check 12): the account screens in Settings.
  change_password: 'Αλλαγή κωδικού πρόσβασης',
  account_changes: 'Αλλαγές από τον συνεταιρισμό',
  password_current: 'Τρέχων κωδικός πρόσβασης',
  password_new: 'Νέος κωδικός πρόσβασης',
  password_new_again: 'Επανάληψη νέου κωδικού πρόσβασης',
  password_rules: '{{min}} έως {{max}} χαρακτήρες',
  password_mismatch: 'Οι δύο νέοι κωδικοί δεν είναι ίδιοι.',
  password_changed: 'Ο κωδικός πρόσβασης άλλαξε',
  password_changed_line: 'Αποσυνδεθήκατε από τα άλλα τηλέφωνά σας.',
  password_change_failed: 'Δεν ήταν δυνατή η αλλαγή του κωδικού πρόσβασης',
  // Spec 0117: the phones signed in to the rider's account.
  session_signed_out_title: 'Αποσυνδεθήκατε',
  session_signed_out_body: 'Συνδεθείτε ξανά.',
  signed_in_phones: 'Συνδεδεμένα κινητά',
  signed_in_phones_this: 'Αυτό το κινητό',
  signed_in_phones_unknown: 'Κινητό',
  signed_in_phones_since: 'Σύνδεση {{when}}',
  signed_in_phones_sign_out: 'Αποσύνδεση των άλλων',
  signed_in_phones_question_one: 'Αποσύνδεση του άλλου κινητού;',
  signed_in_phones_question_other: 'Αποσύνδεση των {{count}} άλλων κινητών;',
  signed_in_phones_failed: 'Δεν φορτώθηκαν τα κινητά σας.',
  signed_in_phones_sign_out_failed:
    'Τα άλλα κινητά δεν αποσυνδέθηκαν. Δοκιμάστε ξανά.',
  account_changes_none: 'Δεν έχει αλλάξει τίποτα στον λογαριασμό σας ακόμα',
  account_changes_failed: 'Οι αλλαγές δεν φορτώθηκαν',
  account_change_deactivated: 'Ο λογαριασμός σας απενεργοποιήθηκε από {{by}}',
  account_change_reactivated:
    'Ο λογαριασμός σας ενεργοποιήθηκε ξανά από {{by}}',
  account_change_password: 'Ο κωδικός πρόσβασής σας άλλαξε από {{by}}',
  account_change_field: 'Αλλαγή «{{field}}» από {{by}}',
  account_change_field_erased: 'Αλλαγή «{{field}}» από {{by}} (διαγράφηκε)',
  account_change_reason: 'Αιτία: {{reason}}',
  account_change_by_coop: 'τον συνεταιρισμό',
  account_change_by_you: 'εσάς',
  account_change_empty: 'κενό',
  account_field_firstName: 'Όνομα',
  account_field_lastName: 'Επώνυμο',
  account_field_phoneNumber: 'Τηλέφωνο',
  account_field_email: 'Email σύνδεσης',
  account_field_emergencyContactName: 'Όνομα επαφής έκτακτης ανάγκης',
  account_field_emergencyContactPhone: 'Τηλέφωνο επαφής έκτακτης ανάγκης',
  account_field_deliverySetting: 'Προτάσεις',
  emergency_contact_name: 'Όνομα',
  emergency_contact_phone: 'Τηλέφωνο',
  emergency_contact_saved: 'Αποθηκεύτηκε',
  emergency_contact_saved_line: 'Ο συνεταιρισμός μπορεί να τη δει.',
  emergency_contact_load_failed: 'Η επαφή σας δεν φορτώθηκε',
  emergency_contact_failed: 'Δεν ήταν δυνατή η αποθήκευση',
  emergency_contact_who:
    'Ο συνεταιρισμός τη βλέπει στη σελίδα σας και όταν στέλνετε SOS.',
  emergency_contact_set: 'Έχει οριστεί',
  emergency_contact_not_set: 'Δεν έχει οριστεί',
  emergency_contact_remove: 'Αφαίρεση επαφής',
  emergency_contact_remove_title: 'Αφαίρεση επαφής;',
  emergency_contact_remove_body:
    'Σε SOS ο συνεταιρισμός δεν θα έχει κάποιον δικό σας να καλέσει.',
  try_again_line: 'Δοκιμάστε ξανά.',
  emergency_contact_removed: 'Αφαιρέθηκε',
  emergency_contact_removed_line: 'Ο συνεταιρισμός δεν έχει αριθμό για κλήση.',
  session_ended_title: 'Συνδεθείτε ξανά',
  session_ended_body:
    'Η σύνδεσή σας έληξε και η εφαρμογή σάς αποσύνδεσε. Συνδεθείτε ξανά για να λαμβάνετε παραγγελίες.',
  // Spec 0118 (AC-8): the phone can't unlock the saved login.
  session_unreadable_body: 'Συνδεθείτε ξανά για να λαμβάνετε παραγγελίες.',
  save: 'Αποθήκευση',
  // Spec 0054 (AC-8): four screen texts that were written straight into JSX.
  licenses: 'Άδειες χρήσης',
  tips: 'Φιλοδωρήματα',
  delivery_not_found: 'Η παραγγελία δεν βρέθηκε',
  going_online: 'Θέλετε να περάσετε σε σύνδεση;',
  going_offline: 'Θέλετε να περάσετε εκτός σύνδεσης;',
  going_last_call: 'Θέλετε να ορίσετε «Τελευταία παραγγελία»;',
  start_recieving_orders: 'Θα λαμβάνετε νέες προτάσεις.',
  // Row 224: says only what going Offline does, never asks the rider to stay (value 4).
  offline_no_new_offers: 'Δεν θα λαμβάνετε νέες προτάσεις.',
  // Row 237: says what Last call does.
  ending_soon:
    'Περνάτε εκτός σύνδεσης μόλις αποδεχτείτε την επόμενη παραγγελία.',
  go_online: 'Μετάβαση σε σύνδεση',
  go_offline: 'Μετάβαση εκτός σύνδεσης',
  confirm_last_call: 'Επιβεβαίωση τελευταίας παραγγελίας',
  stay_online: 'Παραμονή σε σύνδεση',
  decline: 'Απόρριψη',
  // Spec 0019: the offer card.
  offer_km_to_restaurant: '{{km}} km έως το κατάστημα',
  offer_km_to_customer: '{{km}} km έως τον πελάτη',
  offer_about_minutes: 'Περίπου {{minutes}} λεπτά',
  // Spec 0018: the map home.
  accept_hold_hint: 'Κρατήστε πατημένο για να την αναλάβετε',
  decline_hold_hint: 'Κρατήστε πατημένο 1 δευτερόλεπτο για απόρριψη',
  route_not_available: 'Η διαδρομή δεν είναι διαθέσιμη',
  navigate: 'Πλοήγηση',
  map_restaurant_layer: 'Εμφάνιση καταστημάτων στον χάρτη',
  map_recentre: 'Επιστροφή στη θέση μου',
  waiting_for_offers: 'Αναμονή για προτάσεις',
  last_call_button: 'Τελευταία παραγγελία',
  previous: 'Προηγούμενο',
  next: 'Επόμενο',
  card_position: '{{position}} από {{count}}',
  navigation_app_title: 'Εφαρμογή πλοήγησης',
  navigation_app_none: 'Δεν βρέθηκε εφαρμογή πλοήγησης',
  navigation_app_none_line: 'Εγκαταστήστε το Google Maps ή το Waze.',
  navigation_app_ask: 'Ερώτηση κάθε φορά',
  accept: 'Αποδοχή',
  arrived_at_pickup: 'Άφιξη στην παραλαβή',
  // Spec 0054: words that were written straight into code (the logout question, a failed change).
  // Row 237: says what logging out does.
  logout_confirm_title: 'Αποσύνδεση;',
  logout_confirm_body:
    'Περνάτε εκτός σύνδεσης και το κινητό δεν λαμβάνει προτάσεις μέχρι να συνδεθείτε ξανά.',
  logout_confirm_button: 'Αποσύνδεση',
  change_failed_title: 'Η αλλαγή δεν έγινε',
  cancel: 'Άκυρο',
  delete: 'Διαγραφή',
  other: 'Άλλο',
  include_code: 'Συμπεριλάβετε τον κωδικό χώρας',
  allow: 'Να επιτρέπεται',
  allowed: 'Επιτρέπεται',
  report_issue: 'Αναφορά προβλήματος',
  // Row 228: κάθε γραμμή της Αναφοράς προβλήματος λέει ένα πρόβλημα· το πάτημα το επιλέγει, η Αποστολή το στέλνει.
  wrong_address: 'Λάθος διεύθυνση',
  no_signal: 'Χωρίς σήμα ή GPS',
  // ORDER_HANDED: το φαγητό είναι στον πελάτη αλλά η παραγγελία είναι ακόμη ανοιχτή· ο συντονισμός
  // διαβάζει «Η παραγγελία δόθηκε στον πελάτη» για το ίδιο γεγονός.
  order_handed: 'Δόθηκε ήδη στον πελάτη',
  food_not_ready: 'Σημειώθηκε έτοιμη, αλλά δεν ήταν',
  // Row 228: μετά την αποστολή, ποιος τη βλέπει· η Κλήση στον συντονισμό φαίνεται από κάτω όταν
  // ο συνεταιρισμός έχει ορίσει αριθμό.
  report_issue_sent_title: 'Η αναφορά στάλθηκε',
  report_issue_sent_body: 'Τη βλέπει ο συντονισμός.',
  report_sent_back: 'Πίσω στην παράδοση',
  report_product: 'Αναφορά προϊόντος',
  report_product_wrong: 'Λάθος προϊόν',
  report_product_missing: 'Λείπει προϊόν',
  report_product_something_else: 'Κάτι άλλο',
  report_product_refused_body:
    'Αυτή η παραγγελία δεν δέχεται πια αναφορά προϊόντος. Ενημερώστε τον συντονισμό.',
  report_failed_title: 'Η αναφορά δεν στάλθηκε',
  report_failed_body:
    'Η αναφορά δεν έφτασε στον συντονισμό. Ελέγξτε το σήμα σας και δοκιμάστε ξανά.',
  report_refused_body:
    'Ο συντονισμός δεν μπόρεσε να δεχτεί αυτή την αναφορά (η παραγγελία μπορεί να μην είναι πια δική σας). Καλέστε τον συντονισμό.',
  report_send: 'Αποστολή αναφοράς',
  // Spec 0084: the home panel and the status sheet.
  slide_to_online: 'Σύρετε για σύνδεση',
  offline_panel_title: 'Εκτός σύνδεσης',
  status_change_hint: 'Ανοίγει τις επιλογές κατάστασης',
  status_sheet_title: 'Η κατάστασή σας',
  status_sheet_close: 'Κλείσιμο',
  // Offers with no deadline (spec 0002, AC-4) and offers that ended (AC-5).
  offer_waiting_minutes: 'Σε αναμονή {{minutes}} λ.',
  // Spec 0045 (row 14): why a job came to you, on its page in Earnings.
  why_title: 'Γιατί πήρατε αυτή την παραγγελία',
  why_none: 'Δεν καταγράφηκε λόγος για αυτή την παραγγελία.',
  why_road: '{{time}} μέχρι το κατάστημα',
  why_road_estimated:
    'Περίπου {{time}} μέχρι το κατάστημα (εκτίμηση, η διαδρομή δεν μπόρεσε να υπολογιστεί)',
  why_earnings: '{{money}} ανά ώρα σε σύνδεση σήμερα',
  why_earnings_assumed:
    'Είχατε λίγο χρόνο σε σύνδεση σήμερα, οπότε μετρήθηκε για εσάς ο μέσος όρος του συνεταιρισμού',
  why_earnings_equal: 'Αυτή τη φορά οι αποδοχές μετρήθηκαν το ίδιο για όλους',
  why_waiting:
    'Περιμένατε {{time}} από την τελευταία σας παραγγελία ή από τη σύνδεσή σας',
  why_weights: 'Βάρη που όρισε ο συνεταιρισμός: {{weights}}',
  why_weight_road_time: 'χρόνος διαδρομής {{weight}}',
  why_weight_earnings: 'αποδοχές {{weight}}',
  why_weight_waiting: 'αναμονή {{weight}}',
  why_weight_shift: 'η κλεισμένη βάρδιά σας {{weight}}',
  // Spec 0049 (AC-3).
  why_on_shift: 'Ήσασταν σε κλεισμένη βάρδια',
  why_nearest: 'Ήσασταν ο πιο κοντινός διανομέας ({{km}} km)',
  why_nearest_plain: 'Ήσασταν ο πιο κοντινός διανομέας',
  why_nearest_road:
    'Είχατε τον συντομότερο χρόνο διαδρομής μέχρι το κατάστημα ({{time}})',
  why_unknown:
    'Καταγράφηκε ένας λόγος που αυτή η έκδοση της εφαρμογής δεν μπορεί ακόμη να δείξει.',
  why_seniority:
    'Ο συνεταιρισμός δίνει τις προτάσεις πρώτα στα παλαιότερα μέλη του',
  why_dispatch: 'Ο συντονισμός σας έδωσε αυτή την παραγγελία',
  why_static: 'Είστε ο διανομέας δοκιμών. Μόνο για δοκιμές.',
  why_add_on:
    'Σας προτάθηκε ως μία ακόμη παραγγελία στον δρόμο σας: πρόσθεσε {{km}} km και {{minutes}} λ. στη διαδρομή σας, λιγότερα από όσα για κάθε άλλον διανομέα με παραγγελία σε εξέλιξη',
  why_add_on_plain:
    'Σας προτάθηκε ως μία ακόμη παραγγελία στον δρόμο σας, μαζί με αυτή που είχατε ήδη',
  why_how_link: 'Πώς λειτουργούν οι προτάσεις και η αμοιβή',
  why_minutes: '{{minutes}} λ.',
  why_hours: '{{hours}} ώρ. {{minutes}} λ.',
  why_under_a_minute: 'λιγότερο από ένα λεπτό',
  // Spec 0043 (AC-7): the order's box size, on the offer and the job card.
  box_size_order_SMALL: 'Μικρή παραγγελία',
  box_size_order_MEDIUM: 'Μεσαία παραγγελία',
  box_size_order_LARGE: 'Μεγάλη παραγγελία',
  // Row 137: one item's size on the items sheet.
  item_size_SMALL: 'Μικρό',
  item_size_MEDIUM: 'Μεσαίο',
  item_size_LARGE: 'Μεγάλο',
  // Spec 0046 (AC-7): one leg of an order sent as several deliveries.
  order_leg_of: 'Σκέλος {{legNumber}} από {{legCount}}',
  offer_waiting_just_now: 'Σε αναμονή λιγότερο από 1 λ.',
  offer_reminder_title: 'Μια πρόταση σας περιμένει',
  offer_has_ended: 'Αυτή η πρόταση έληξε',
  // Spec 0048 (row 80): two orders offered together, answered together.
  stack_offer_title: 'Δύο παραγγελίες μαζί',
  stack_still_loading:
    'Η άλλη παραγγελία του ζεύγους έρχεται ακόμη στο τηλέφωνό σας. Ελέγξτε ξανά τις προτάσεις σας σε λίγο.',
  stack_offer_each_paid:
    'Η καθεμία πληρώνεται ολόκληρη: {{first}} και {{second}}',
  stack_offer_ride: '{{km}} km συνολικά · Περίπου {{minutes}} λ.',
  stack_offer_accept: 'Αποδοχή και των δύο',
  stack_offer_hold_hint: 'Κρατήστε πατημένο για να πάρετε και τις δύο',
  stack_stop_pickup: 'Παραλαβή · {{place}}',
  stack_stop_dropoff: 'Παράδοση · {{place}}',
  stack_stop_dropoff_only: 'Παράδοση',
  stack_stop_a11y: 'Στάση {{number}}',
  stack_stop_done_a11y: 'Στάση {{number}}, ολοκληρώθηκε',
  stack_offer_alert_title: 'Δύο παραγγελίες μαζί',
  stack_offer_alert_body:
    'Ανοίξτε την εφαρμογή για να δείτε και τις δύο παραγγελίες και τις στάσεις τους',
  // Spec 0048 (row 81): one more order offered while on a job (an add on).
  add_on_offer_title: 'Μία ακόμη παραγγελία στον δρόμο σας',
  // Spec 0112 (AC-15): the part of an offer's pay that is harsh weather supplement.
  offer_harsh_weather: 'Περιλαμβάνει κακοκαιρία {{amount}}',
  add_on_offer_adds: '+{{km}} km, +{{minutes}} λ.',
  add_on_offer_with_job:
    '{{total}} μαζί με την τρέχουσα παραγγελία · η καθεμία πληρώνεται ολόκληρη',
  add_on_offer_when_stopped: 'Απαντήστε μόνο όταν έχετε σταματήσει',
  add_on_offer_accept: 'Αποδοχή',
  add_on_offer_hold_hint: 'Κρατήστε πατημένο για να την προσθέσετε',
  add_on_offer_alert_title: 'Μία ακόμη παραγγελία στον δρόμο σας: {{pay}}',
  add_on_offer_alert_body:
    'Ανοίξτε την εφαρμογή όταν σταματήσετε, για να δείτε τι προσθέτει',
  offer_alert_channel_calm: 'Προτάσεις ενώ μεταφέρετε φαγητό',
  // Offer alerts on the phone (row 58, spec 0003).
  offer_alert_title: 'Νέα πρόταση: {{pay}}',
  offer_alert_body_area: '{{restaurant}} προς {{area}}',
  offer_alert_channel: 'Νέες προτάσεις',
  offer_alert_channel_insistent: 'Προτάσεις που ακόμη περιμένουν',
  offer_alert_channel_notices: 'Ειδοποιήσεις για προτάσεις',
  offer_reminder_channel: 'Υπενθυμίσεις προτάσεων',
  shift_reminder_channel: 'Υπενθυμίσεις βαρδιών',
  offer_alert_open_app: 'Άνοιγμα εφαρμογής',
  offer_alert_close: 'Κλείσιμο',
  offer_alert_no_deadline: 'Περιμένει την απάντησή σας',
  offer_alert_answer_failed:
    'Η απάντησή σας δεν στάλθηκε. Ανοίξτε την εφαρμογή για να δοκιμάσετε ξανά.',
  phone_silent_message:
    'Το τηλέφωνό σας είναι στο αθόρυβο. Μπορεί να χάσετε προτάσεις.',
  phone_silent_turn_on: 'Ενεργοποίηση ήχου',
  phone_silent_go_anyway: 'Σύνδεση παρ’ όλα αυτά',
  full_screen_title: 'Προτάσεις σε κλειδωμένο τηλέφωνο',
  full_screen_message:
    'Για να εμφανίζεται μια νέα πρόταση πάνω από την οθόνη κλειδώματος, επιτρέψτε στην επόμενη οθόνη τις ειδοποιήσεις πλήρους οθόνης για αυτή την εφαρμογή. Χωρίς αυτό, οι προτάσεις έρχονται κανονικά ως απλή ειδοποίηση.',
  full_screen_open_settings: 'Άνοιγμα ρυθμίσεων',
  not_now: 'Όχι τώρα',
  // Job steps that wait for signal (spec 0009).
  waiting_to_send:
    'Σε αναμονή αποστολής. Θα σταλεί μόνο του μόλις υπάρξει σήμα.',
  delivered_waiting_to_send:
    'Παραδόθηκε, σε αναμονή αποστολής. Θα σταλεί μόνο του μόλις υπάρξει σήμα.',
  step_dispatched: 'Καθ’ οδόν για παραλαβή',
  step_arrived_at_dropoff: 'Άφιξη στον πελάτη',
  step_not_saved_title: 'Αυτό το βήμα δεν αποθηκεύτηκε στο τηλέφωνο',
  logout_waiting_title: 'Βήματα σε αναμονή αποστολής',
  logout_outbox_unreadable:
    'Το τηλέφωνο δεν μπόρεσε να ελέγξει αν υπάρχουν βήματα σε αναμονή αποστολής. Δοκιμάστε ξανά σε λίγο· αν συνεχίσει, καλέστε τον συνεταιρισμό πριν αποσυνδεθείτε.',
  logout_waiting_body:
    'Βήματα των παραγγελιών σας που περιμένουν ακόμη να σταλούν: {{count}}. Συνδεθείτε πρώτα στο ίντερνετ και μετά αποσυνδεθείτε.',
  // Row 72: contact from the job screen. The message texts themselves are in jobContact.ts.
  call_dispatch: 'Κλήση στον συντονισμό',
  call_restaurant: 'Κλήση στο κατάστημα',
  call_customer: 'Κλήση στον πελάτη',
  text_customer: 'Μήνυμα στον πελάτη',
  text_customer_title: 'Μήνυμα στον πελάτη',
  sms_outside: 'Είμαι απέξω',
  sms_arriving_5: 'Φτάνω σε 5 λεπτά',
  sms_cant_find_entrance: 'Δεν βρίσκω την είσοδο',
  // Spec 0015: a job cancelled after the rider accepted it.
  cancelled_channel: 'Ακυρωμένες παραγγελίες',
  cancelled_title: 'Η παραγγελία ακυρώθηκε',
  cancelled_body: '{{restaurant}}: ακυρώθηκε από {{by}}.',
  cancelled_body_unknown:
    'Μια παραγγελία που πήρατε ακυρώθηκε. Ανοίξτε την εφαρμογή για να δείτε τι να κάνετε.',
  cancelled_by_line: 'Ακυρώθηκε από {{by}}',
  cancelled_by_restaurant: 'το κατάστημα',
  cancelled_by_customer: 'τον πελάτη',
  cancelled_by_coop: 'τον συνεταιρισμό',
  cancelled_pay: 'Πληρώνεστε {{amount}} για αυτή την παραγγελία.',
  cancelled_pay_recording: 'Η αμοιβή σας για αυτή την παραγγελία καταγράφεται.',
  // Row 419.
  cancelled_pay_without_weather: '{{pay}} Χωρίς προσαύξηση κακοκαιρίας.',
  cancelled_food_title: 'Το φαγητό',
  cancelled_food_return: 'Επιστρέψτε το στο κατάστημα {{restaurant}}.',
  cancelled_food_none: 'Μην πάτε να πάρετε το φαγητό.',
  cancelled_food_returned: 'Το φαγητό επιστράφηκε',
  cancelled_food_not_returned: 'Δεν μπόρεσα να το επιστρέψω',
  cancelled_note_placeholder: 'Τι έγινε με το φαγητό;',
  // Home's notices once an answer or a drop off is taken (spec 0087).
  food_note_sent: 'Η σημείωσή σας στάλθηκε',
  delivered_notice: 'Παραδόθηκε',
  cancelled_note_send: 'Αποστολή',
  cancelled_back: 'Πίσω',
  cancelled_ok: 'Εντάξει',
  cancelled_later: 'Αργότερα',
  cancelled_reminder_food: 'Επιστρέψτε το φαγητό. Πατήστε εδώ.',
  cancelled_reminder: 'Πατήστε εδώ για να το δείτε.',
  cancelled_send_failed:
    'Η αποστολή απέτυχε. Ελέγξτε το σήμα σας και δοκιμάστε ξανά.',
  earnings_cancelled_job: 'Ακυρωμένη παραγγελία',
  // Row 112 review: paid when an admin moved the job to another rider.
  earnings_reassigned_job: 'Δόθηκε σε άλλον διανομέα',
  // Spec 0070: μια διανομή που σας αφαιρέθηκε (σύντομα, όπως ζήτησε ο χειριστής στις 23/11).
  taken_away_reassigned: 'Δόθηκε σε άλλον διανομέα',
  taken_away_stop: 'Παύση διανομών',
  taken_away_pay: 'Αμοιβή: {{amount}}',
  taken_away_pay_ask: 'Αμοιβή: ρωτήστε τον συντονισμό',
  taken_away_keep_food: 'Κρατήστε το φαγητό. Καλέστε τον συντονισμό.',
  earnings_dispatch_stop: 'Παύση διανομών',
  earnings_settled: '{{what}} · μετρήθηκε στη διανομή',
  // Spec 0016: floor and doorbell on the job screen, and moving a wrong pin.
  dropoff_floor: 'Όροφος {{floor}}',
  dropoff_doorbell: 'Κουδούνι {{doorbell}}',
  pin_wrong_button: 'Λάθος σημείο στον χάρτη; Ορίστε το εκεί που βρίσκεστε',
  pin_move_title: 'Μετακίνηση σημείου',
  pin_move_body:
    'Να μετακινηθεί το σημείο του πελάτη εκεί που βρίσκεστε τώρα; Ο αποθηκευμένος πελάτης του καταστήματος θα ενημερωθεί για την επόμενη φορά.',
  pin_move_confirm: 'Μετακίνηση σημείου',
  pin_move_cancel: 'Άκυρο',
  pin_not_precise:
    'Η τοποθεσία σας εδώ δεν είναι αρκετά ακριβής. Βγείτε σε ανοιχτό χώρο και δοκιμάστε ξανά.',
  pin_no_fix: 'Δεν βρέθηκε η τοποθεσία σας. Δοκιμάστε ξανά.',
  pin_moved: 'Το σημείο μετακινήθηκε ({{distance}}). Ευχαριστούμε.',
  metres_short: '{{metres}} μ.',
  pin_no_connection: 'Δεν υπάρχει σύνδεση. Δοκιμάστε ξανά όταν έχετε σήμα.',
  pin_move_failed: 'Η μετακίνηση του σημείου απέτυχε. Δοκιμάστε ξανά.',
  // Spec 0020: the free hand back on the job card, and the auto accept notice.
  waiting_clock: 'Αναμονή {{time}}',
  waiting_clock_paid: 'Αναμονή {{time}} · με αμοιβή από {{from}}',
  leave_wait_button: 'Αποχώρηση',
  leave_wait_confirm_title: 'Να αφήσετε αυτή την παραγγελία;',
  leave_wait_confirm_body:
    'Επιστρέφει σε αναμονή και θα προταθεί ξανά όταν το φαγητό είναι έτοιμο.',
  leave_wait_confirm: 'Αποχώρηση',
  leave_wait_cancel: 'Συνέχεια αναμονής',
  leave_wait_failed:
    'Δεν ήταν δυνατό να αφήσετε την παραγγελία. Δοκιμάστε ξανά.',
  earnings_waiting: 'Αναμονή',
  hand_back_button: 'Επιστροφή · {{seconds}} δευτ.',
  // Row 362: two orders carried together. {{name}} is the street the order goes to, or its code.
  hand_back_button_named: 'Επιστροφή · {{name}} · {{seconds}} δευτ.',
  hand_back_confirm_title: 'Να επιστρέψετε αυτή την παραγγελία;',
  hand_back_confirm_body: 'Θα πάει σε άλλον διανομέα. Χωρίς κόστος για εσάς.',
  hand_back_confirm: 'Επιστροφή',
  hand_back_cancel: 'Την κρατάω',
  hand_back_no_connection:
    'Δεν υπάρχει σύνδεση. Δοκιμάστε ξανά όταν έχετε σήμα.',
  hand_back_failed: 'Η επιστροφή της παραγγελίας απέτυχε. Δοκιμάστε ξανά.',
  auto_accepted_channel: 'Παραγγελίες με αυτόματη αποδοχή',
  auto_accepted_title: 'Αυτόματη αποδοχή: {{restaurant}}',
  auto_accepted_pair_title: 'Αυτόματη αποδοχή δύο παραγγελιών: {{restaurant}}',
  auto_accepted_pair_no_name: 'Αυτόματη αποδοχή δύο παραγγελιών',
  auto_accepted_no_name: 'νέα παραγγελία',
  hand_back_not_yours:
    'Αυτή η παραγγελία δεν είναι πια δική σας. Ελέγξτε τις παραγγελίες σας.',
  // Row 208: no answer, and the check after it got none either.
  no_answer_unknown:
    'Δεν υπάρχει σύνδεση. Ελέγξτε τις παραγγελίες σας όταν έχετε σήμα.',
  // Spec 0021: the one stop job card, its footer and its sheets.
  close: 'Κλείσιμο',
  order_for: 'για {{name}}',
  // The job's panel (spec 0086).
  to_restaurant: 'Προς το κατάστημα',
  job_call: 'Κλήση',
  job_message: 'Μήνυμα',
  im_here_hint: 'Αν δεν καταγράφηκε μόνο του',
  waiting_paid_from: 'Με αμοιβή από {{from}}',
  split_box_title: 'Αναμονή για διαχωρισμό',
  split_leave_from: 'Αποχώρηση από {{at}}',
  pin_reading: 'Εύρεση της θέσης σας…',
  distance_and_time_one: '{{km}} km · {{minutes}} λεπτό',
  distance_and_time_other: '{{km}} km · {{minutes}} λεπτά',
  // Spec 0083: where the order goes, while it can still be handed back for free.
  job_dropoff_place: 'Παράδοση: {{place}}',
  picked_up_at: '{{restaurant}} · παραλαβή {{time}}',
  items_count_one: '{{count}} είδος',
  items_count_other: '{{count}} είδη',
  // Spec 0028: drinks and sides on the pickup checklist.
  items_drinks_one: '{{count}} ποτό',
  items_drinks_other: '{{count}} ποτά',
  items_sides_one: '{{count}} συνοδευτικό',
  items_sides_other: '{{count}} συνοδευτικά',
  item_kind_drink: 'Ποτό',
  item_kind_side: 'Συνοδευτικό',
  items_title: 'Είδη της παραγγελίας',
  notes_title: 'Σημειώσεις',
  notes_open_one: 'Δείτε {{count}} σημείωση',
  notes_open_other: 'Δείτε {{count}} σημειώσεις',
  notes_from_customer: 'Πελάτης',
  notes_from_restaurant: 'Κατάστημα',
  notes_from_riders: 'Διανομείς του συνεταιρισμού',
  // Spec 0053: courier notes about a place (AC-2, AC-4, AC-5, AC-7, AC-8).
  address_note_add: 'Προσθήκη σημείωσης',
  address_note_how: 'Πώς λειτουργούν οι σημειώσεις',
  address_note_upvote: 'Θετική ψήφος σε αυτή τη σημείωση ({{count}})',
  address_note_upvoted:
    'Ψηφίσατε θετικά ({{count}}). Πατήστε για να το αναιρέσετε',
  address_note_flag: 'Αναφορά αυτής της σημείωσης',
  address_note_flagged_mark: 'Αναφέρθηκε',
  address_note_edit: 'Επεξεργασία της σημείωσής σας',
  address_note_delete: 'Διαγραφή της σημείωσής σας',
  address_note_flag_title: 'Να αναφερθεί αυτή η σημείωση;',
  address_note_flag_body:
    'Ένας διαχειριστής θα την εξετάσει και μπορεί να τη διαγράψει. Αναφέρετε μια σημείωση που περιγράφει ένα πρόσωπο ή που είναι λάθος ή αγενής.',
  address_note_flag_confirm: 'Αναφορά',
  address_note_flagged_title: 'Η σημείωση αναφέρθηκε',
  address_note_flagged: 'Ευχαριστούμε. Ένας διαχειριστής θα την εξετάσει.',
  address_note_failed_title: 'Κάτι πήγε στραβά',
  address_note_failed: 'Ελέγξτε τη σύνδεσή σας και δοκιμάστε ξανά.',
  address_note_failed_server:
    'Ο διακομιστής δεν μπόρεσε να το κάνει. Δοκιμάστε ξανά σε λίγο.',
  address_note_gone: 'Αυτή η σημείωση δεν υπάρχει πια.',
  address_note_job_gone:
    'Αυτή η παραγγελία δεν είναι πια δική σας, οπότε η σημείωση δεν αποθηκεύτηκε.',
  address_note_title: 'Σημείωση για αυτό το μέρος',
  address_note_title_edit: 'Επεξεργασία της σημείωσής σας',
  address_note_hint:
    'Για παράδειγμα, η είσοδος είναι από πίσω. Για το μέρος, ποτέ για το πρόσωπο. Τη βλέπει κάθε διανομέας που παραδίδει εδώ, χωρίς το όνομά σας.',
  address_note_warning_title: 'Για το μέρος, όχι για το πρόσωπο',
  address_note_warning:
    'Οι σημειώσεις περιγράφουν το μέρος, ποτέ το πρόσωπο. Αυτή μοιάζει να περιέχει όνομα, τηλέφωνο ή email.',
  address_note_warning_edit: 'Επεξεργασία',
  address_note_warning_save: 'Αποθήκευση παρ’ όλα αυτά',
  address_note_save_failed:
    'Η σημείωση δεν αποθηκεύτηκε. Ελέγξτε τη σύνδεσή σας και δοκιμάστε ξανά.',
  address_note_rules_title: 'Πώς λειτουργούν οι σημειώσεις',
  address_note_rules_for:
    'Οι σημειώσεις αφορούν ένα μέρος: πού είναι η είσοδος, ένα χαλασμένο κουδούνι, ένας σκύλος στην αυλή. Τις βλέπει στην κάρτα της παραγγελίας κάθε διανομέας που παραδίδει σε απόσταση περίπου 30 μέτρων, ποτέ ως λίστα ή χάρτη και ποτέ με το όνομα αυτού που τις έγραψε.',
  address_note_rules_person:
    'Μη γράφετε ποτέ για το πρόσωπο: όχι ονόματα, τηλέφωνα ή email. Η εφαρμογή σας προειδοποιεί όταν μια σημείωση μοιάζει να περιέχει κάτι τέτοιο.',
  address_note_rules_retention:
    'Μια σημείωση που δεν παίρνει θετική ψήφο από κανέναν διανομέα για {{days}} ημέρες ({{months}}) διαγράφεται αυτόματα. Κάθε θετική ψήφος από άλλον διανομέα την κρατά για άλλες {{days}} ημέρες.',
  address_note_rules_retention_unknown:
    'Μια σημείωση που δεν παίρνει θετική ψήφο από κανέναν διανομέα για το διάστημα που ορίζει ο συνεταιρισμός διαγράφεται αυτόματα. Κάθε θετική ψήφος από άλλον διανομέα την κρατά περισσότερο.',
  address_note_rules_flag:
    'Κάθε διανομέας μπορεί να αναφέρει μια σημείωση. Ένας διαχειριστής εξετάζει τις σημειώσεις που αναφέρθηκαν και μπορεί να διαγράψει όποια παραβιάζει αυτούς τους κανόνες.',
  address_note_rules_votes:
    'Η θετική ψήφος μετράει για τη σημείωση, ποτέ για αυτόν που την έγραψε: κανείς δεν παίρνει βαθμούς από τις σημειώσεις.',
  address_note_rules_ok: 'Κατάλαβα',
  address_note_about_months_one: 'περίπου {{count}} μήνας',
  address_note_about_months_other: 'περίπου {{count}} μήνες',
  im_here: 'Έφτασα',
  swipe_picked_up: 'Παραλήφθηκε',
  swipe_delivered: 'Παραδόθηκε',
  // Spec 0035: asking dispatch to take the rider off an order.
  request_removal: 'Αίτημα αποδέσμευσης',
  removal_title: 'Αίτημα αποδέσμευσης',
  removal_intro: 'Γιατί χρειάζεται να αποδεσμευτείτε από αυτή την παραγγελία;',
  removal_paid: 'Με αμοιβή',
  removal_not_paid: 'Χωρίς αμοιβή',
  removal_send: 'Αποστολή',
  removal_reasons_failed: 'Δεν φορτώθηκαν οι λόγοι',
  removal_try_again: 'Δοκιμάστε ξανά',
  removal_send_failed_title: 'Το αίτημα δεν στάλθηκε',
  removal_send_no_connection:
    'Δεν υπάρχει σύνδεση. Δοκιμάστε ξανά όταν έχετε σήμα ή καλέστε τον συντονισμό.',
  removal_send_failed:
    'Ο συντονισμός δεν έλαβε το αίτημά σας. Δοκιμάστε ξανά ή καλέστε τον συντονισμό.',
  removal_send_refused: '{{reason}} Μπορείτε να καλέσετε τον συντονισμό.',
  removal_withdraw: 'Ανάκληση αιτήματος',
  // Spec 0047: an order that does not fit one box.
  split_doesnt_fit: 'Δεν χωράει σε ένα κουτί',
  split_title: 'Δεν χωράει σε ένα κουτί',
  split_box_yours: 'Κουτί 1 (δικό σας)',
  split_box_n: 'Κουτί {{n}}',
  split_size_SMALL: 'Μικρό',
  split_size_MEDIUM: 'Μεσαίο',
  split_size_LARGE: 'Μεγάλο',
  split_send: 'Αποστολή στον συντονισμό',
  split_send_failed_title: 'Δεν στάλθηκε',
  split_send_failed:
    'Ο συντονισμός δεν το έλαβε. Δοκιμάστε ξανά ή καλέστε τον συντονισμό.',
  split_send_no_connection:
    'Δεν υπάρχει σύνδεση. Δοκιμάστε ξανά όταν έχετε σήμα.',
  split_leave_button: 'Αποχώρηση',
  split_left_title: 'Αφήσατε την παραγγελία',
  split_left_line: 'Ο συντονισμός δεν απάντησε εγκαίρως.',
  split_left_food: 'Αφήστε το φαγητό στο κατάστημα.',
  split_left_pay: 'Πληρώνεστε {{amount}} για τη διαδρομή.',
  split_left_pay_wait_only: 'Πληρώνεστε {{amount}} για την αναμονή.',
  split_left_pay_with_wait:
    'Πληρώνεστε {{amount}} για τη διαδρομή και την αναμονή.',
  split_left_body_unknown: 'Ανοίξτε την εφαρμογή για να δείτε την αμοιβή σας.',
  split_leave_title: 'Να αφήσετε αυτή την παραγγελία;',
  split_leave_body:
    'Ο συντονισμός δεν απάντησε εγκαίρως. Η παραγγελία επιστρέφει στο κατάστημα για να σταλεί ξανά με τα σωστά κουτιά. Πληρώνεστε για τη διαδρομή και την αναμονή.',
  // Row 363: the same, unless the wait is known to be paid.
  split_leave_body_trip_only:
    'Ο συντονισμός δεν απάντησε εγκαίρως. Η παραγγελία επιστρέφει στο κατάστημα για να σταλεί ξανά με τα σωστά κουτιά. Πληρώνεστε για τη διαδρομή.',
  split_leave_confirm: 'Αποχώρηση',
  split_leave_keep: 'Συνέχεια αναμονής',
  split_leave_failed_title: 'Δεν έγινε αποχώρηση',
  split_leave_failed:
    'Η αποχώρηση από την παραγγελία δεν ήταν δυνατή. Δοκιμάστε ξανά ή καλέστε τον συντονισμό.',
  split_refused: 'Συντονισμός: χωράει σε ένα κουτί',
  split_refused_with_note: 'Συντονισμός: {{note}}',
  split_refused_title: 'Ο συντονισμός λέει ότι χωράει',
  split_confirmed: 'Διαχωρισμός από τον συντονισμό: παίρνετε το κουτί σας',
  split_confirmed_size:
    'Διαχωρισμός από τον συντονισμό: παίρνετε το κουτί ({{size}})',
  split_notice_title_confirmed: 'Ο συντονισμός διαχώρισε την παραγγελία',
  split_channel: 'Απαντήσεις διαχωρισμού',
  removal_withdraw_confirm_title: 'Ανάκληση του αιτήματός σας;',
  removal_withdraw_confirm_body:
    'Ο συντονισμός σταματά να το εξετάζει και παραμένετε σε αυτή την παραγγελία. Μπορείτε να το ζητήσετε ξανά.',
  removal_withdraw_confirm: 'Ανάκληση',
  removal_withdraw_keep: 'Διατήρηση',
  removal_withdraw_failed_title: 'Δεν ανακλήθηκε',
  removal_withdraw_failed:
    'Η ανάκληση του αιτήματός σας δεν ήταν δυνατή. Δοκιμάστε ξανά ή καλέστε τον συντονισμό.',
  removal_waiting:
    'Αναμονή για τον συντονισμό. Συνεχίστε με αυτή την παραγγελία.',
  removal_declined: 'Ο συντονισμός απέρριψε το αίτημα αποδέσμευσης.',
  removal_declined_full_title: 'Ο συντονισμός είπε όχι',
  removal_channel: 'Αιτήματα αποδέσμευσης',
  // Chat with dispatch (spec 0034).
  chat: 'Συνομιλία',
  chat_dispatch: 'Συντονισμός',
  chat_channel: 'Μηνύματα από τον συντονισμό',
  chat_notice_title: 'Νέο μήνυμα από τον συντονισμό',
  chat_placeholder: 'Γράψτε στον συντονισμό',
  chat_send: 'Αποστολή',
  chat_sending: 'Αποστολή…',
  chat_not_sent: 'Δεν στάλθηκε, πατήστε για νέα προσπάθεια',
  chat_retry_untagged:
    'Δεν στάλθηκε, πατήστε για αποστολή χωρίς την παραγγελία',
  chat_read: 'διαβάστηκε',
  chat_about_order: 'Για την παραγγελία {{order}}',
  chat_empty: 'Πατήστε μια έτοιμη απάντηση παρακάτω ή γράψτε στον συντονισμό.',
  chat_load_failed: 'Τα μηνύματα δεν μπορούν να φορτωθούν αυτή τη στιγμή.',
  chat_unread: 'Νέο μήνυμα',
  removal_notice_title_approved:
    'Ο συντονισμός σας αποδέσμευσε από μια παραγγελία',
  removal_notice_title_declined: 'Ο συντονισμός απέρριψε το αίτημά σας',
  removal_notice_approved: 'Αποδεσμευτήκατε από αυτή την παραγγελία.',
  removal_notice_approved_paid: 'Πληρώνεστε {{amount}}.',
  removal_notice_approved_not_paid: 'Αυτός ο λόγος δεν αμείβεται.',
  removal_notice_declined: 'Συνεχίστε με αυτή την παραγγελία ή ζητήστε ξανά.',
  removal_notice_declined_with_note: '{{note}}',
  // Spec 0035, AC-17: the two new lines in the rider's earnings.
  earnings_removal: 'Αποδέσμευση από παραγγελία',
  earnings_return_trip: 'Διαδρομή επιστροφής',
  // Spec 0038: review requests, the "How offers and pay work" page and what changed.
  earnings_review_correction: 'Διόρθωση από επανεξέταση',
  how_title: 'Πώς λειτουργούν οι προτάσεις και η αμοιβή',
  how_offers: 'Πώς φτάνει σε εσάς μια πρόταση',
  how_pay: 'Πώς υπολογίζεται η αμοιβή σας',
  how_person_decides: 'Τι αποφασίζει ένας άνθρωπος, ποτέ η εφαρμογή',
  how_app_records: 'Τι καταγράφει η εφαρμογή για εσάς',
  how_ask_review_body:
    'Αν πιστεύετε ότι μια απόφαση για τη δουλειά σας ήταν λάθος, ζητήστε από έναν άνθρωπο να την ξανακοιτάξει. Ένας εκπρόσωπος απαντά γραπτώς μέσα σε {{days}} ημέρες.',
  how_ask_review_body_plain:
    'Αν πιστεύετε ότι μια απόφαση για τη δουλειά σας ήταν λάθος, ζητήστε από έναν άνθρωπο να την ξανακοιτάξει. Ένας εκπρόσωπος απαντά γραπτώς.',
  how_failed: 'Δεν ήταν δυνατή η φόρτωση',
  how_maybe_stale: 'Μπορεί να μην είναι ενημερωμένα',
  how_maybe_stale_line: 'Σύρετε προς τα κάτω για νέα προσπάθεια.',
  how_your_reviews: 'Τα αιτήματά σας για επανεξέταση',
  how_what_changed: 'Τι άλλαξε',
  how_no_changes:
    'Κανένας κανόνας δεν έχει αλλάξει από τότε που ξεκίνησε αυτή η λίστα.',
  how_changes_failed:
    'Οι αλλαγές δεν ήταν δυνατό να φορτωθούν. Σύρετε προς τα κάτω για νέα προσπάθεια.',
  how_change_line: 'Πριν: {{from}} · Τώρα: {{to}}',
  how_change_by: 'Άλλαξε από εκπρόσωπο, {{when}}',
  show_older: 'Εμφάνιση παλαιότερων',
  review_ask: 'Αίτημα επανεξέτασης',
  review_title: 'Αίτημα επανεξέτασης',
  review_topic_offer: 'Μια πρόταση',
  review_topic_pay: 'Αμοιβή',
  review_topic_other: 'Κάτι άλλο',
  review_send: 'Αποστολή',
  review_send_failed_title: 'Δεν στάλθηκε',
  review_send_no_connection:
    'Δεν υπάρχει σύνδεση. Δοκιμάστε ξανά όταν έχετε σήμα.',
  review_send_failed: 'Δεν ήταν δυνατή η αποστολή. Δοκιμάστε ξανά σε λίγο.',
  review_send_already_open:
    'Έχετε ήδη ανοιχτό αίτημα για αυτή την παραγγελία. Μπορείτε να το παρακολουθείτε στη σελίδα «Πώς λειτουργούν οι προτάσεις και η αμοιβή».',
  review_sent_title: 'Στάλθηκε',
  review_from_delivery_hint: 'Λάθος στην πρόταση ή στην αμοιβή;',
  review_list_failed:
    'Τα αιτήματά σας δεν ήταν δυνατό να φορτωθούν. Σύρετε προς τα κάτω για νέα προσπάθεια.',
  review_general: 'γενικό',
  review_new_answer: 'Νέα απάντηση',
  review_sent_on: 'Στάλθηκε {{when}}',
  review_due: 'Ένας εκπρόσωπος απαντά έως {{when}}',
  review_overdue: 'Εκπρόθεσμο. Ένας εκπρόσωπος δεν έχει απαντήσει ακόμη.',
  review_outcome_stands: 'Η απόφαση ισχύει',
  review_outcome_changed: 'Άλλαξε και διορθώθηκε',
  review_correction: 'Ποσό {{amount}} προστέθηκε στην αμοιβή σας',
  review_answered_on: 'Απαντήθηκε {{when}}',
  review_withdrawn: 'Ανακαλέσατε αυτό το αίτημα.',
  // Row 229: the job page's heading for an open review request about this job.
  review_open_title: 'Ανοιχτό αίτημα επανεξέτασης',
  // Row 229: what a screen reader says while the job page checks for an open request.
  review_open_loading: 'Έλεγχος για αίτημα επανεξέτασης',
  review_withdraw: 'Ανάκληση',
  review_withdraw_title: 'Ανάκληση αυτού του αιτήματος;',
  review_withdraw_body:
    'Δεν θα το εξετάσει κανείς. Μπορείτε πάντα να στείλετε νέο.',
  review_withdraw_keep: 'Διατήρηση',
  review_withdraw_confirm: 'Ανάκληση',
  review_withdraw_failed_title: 'Δεν ανακλήθηκε',
  review_notice_title: 'Το αίτημα επανεξέτασής σας απαντήθηκε',
  // Spec 0052 (row 83): complaints both ways, with no ratings. Never a count of a rider's complaints.
  complaints: 'Παράπονα',
  complaint_from_delivery_hint: 'Για το κατάστημα ή τον πελάτη',
  complaint_file: 'Υποβολή παραπόνου',
  complaint_title: 'Υποβολή παραπόνου',
  complaint_about_restaurant: 'Το κατάστημα',
  complaint_about_customer: 'Τον πελάτη',
  complaint_what_happened: 'Τι συνέβη;',
  complaint_add_photo: 'Προσθήκη φωτογραφίας (προαιρετικό)',
  complaint_remove_photo: 'Αφαίρεση φωτογραφίας',
  complaint_photo_hint:
    'Από τη συλλογή σας. Τη βλέπει μόνο ο συνεταιρισμός, και το σημείο όπου τραβήχτηκε αφαιρείται.',
  complaint_photo_failed: 'Η φωτογραφία δεν άνοιξε. Δοκιμάστε μια άλλη.',
  complaint_photo_too_big:
    'Η φωτογραφία είναι πολύ μεγάλη. Επιλέξτε μια μικρότερη.',
  complaint_photo_attached: 'Η φωτογραφία επισυνάφθηκε',
  complaint_only_coop_restaurant:
    'Αυτό το διαβάζει μόνο ο συνεταιρισμός. Το κατάστημα δεν ενημερώνεται.',
  complaint_only_coop_customer:
    'Αυτό το διαβάζει μόνο ο συνεταιρισμός. Η εφαρμογή δεν επικοινωνεί ποτέ με τον πελάτη.',
  complaint_send: 'Αποστολή',
  complaint_sent_title: 'Στάλθηκε',
  complaint_sent_body:
    'Θα το διαβάσει ένας άνθρωπος του συνεταιρισμού. Το αποτέλεσμα εμφανίζεται στα Παράπονα.',
  complaint_send_failed_title: 'Δεν στάλθηκε',
  complaint_send_failed: 'Δεν ήταν δυνατή η αποστολή. Δοκιμάστε ξανά σε λίγο.',
  complaint_no_connection:
    'Δεν υπάρχει σύνδεση. Δοκιμάστε ξανά όταν έχετε σήμα.',
  complaint_not_found: 'Αυτό το παράπονο ή η παραγγελία δεν υπάρχει πια.',
  complaint_already_open:
    'Έχετε ήδη ανοιχτό παράπονο για τον ίδιο σε αυτή την παραγγελία. Ο συνεταιρισμός το εξετάζει.',
  complaint_reply_sent_title: 'Η απάντηση στάλθηκε',
  complaint_reply_sent_body:
    'Ο συνεταιρισμός έλαβε την απάντησή σας. Ένας άνθρωπος τη διαβάζει πριν αποφασίσει.',
  complaint_reply_conflict:
    'Αυτό το παράπονο έχει ήδη απάντηση ή ο συνεταιρισμός το έκλεισε.',
  complaint_category_LONG_WAIT: 'Μεγάλη αναμονή',
  complaint_category_FOOD_NOT_READY: 'Το φαγητό δεν ήταν έτοιμο',
  complaint_category_UNSAFE_PACKAGING: 'Μη ασφαλής συσκευασία',
  complaint_category_RUDE_STAFF: 'Αγενές προσωπικό',
  complaint_category_ABUSE_OR_THREAT: 'Προσβολή ή απειλή',
  complaint_category_UNSAFE_ADDRESS: 'Μη ασφαλής διεύθυνση',
  complaint_category_NOT_ANSWERING: 'Δεν απαντούσε',
  complaint_category_LATE: 'Καθυστέρηση',
  complaint_category_RUDE: 'Αγένεια',
  complaint_category_FOOD_DAMAGED: 'Χαλασμένο φαγητό',
  complaint_category_OTHER: 'Κάτι άλλο',
  complaint_about_you_restaurant: 'Για εσάς, από το κατάστημα',
  complaint_about_you_coop: 'Για εσάς, από τον συνεταιρισμό',
  complaint_yours_restaurant: 'Το παράπονό σας για το κατάστημα',
  complaint_yours_customer: 'Το παράπονό σας για τον πελάτη',
  complaint_job_line: '{{restaurant}}, {{day}}',
  complaint_filed_on: 'Υποβλήθηκε {{when}}',
  complaint_needs_reply:
    'Τίποτα δεν αποφασίζεται πριν απαντήσετε, και δεν υπάρχει προθεσμία.',
  complaint_reply_send: 'Αποστολή απάντησης',
  complaint_reply_confirm_title: 'Αποστολή της απάντησής σας;',
  complaint_reply_confirm_body:
    'Μπορείτε να απαντήσετε μία φορά, και η απάντηση δεν αλλάζει αφού σταλεί.',
  complaint_your_reply: 'Η απάντησή σας',
  complaint_reply_entered_for_you:
    'Ο συνεταιρισμός την κατέγραψε για εσάς από τηλεφωνική κλήση.',
  complaint_open_about_you:
    'Η απάντησή σας είναι στον συνεταιρισμό. Αποφασίζει ένας άνθρωπος.',
  complaint_open_yours: 'Στον συνεταιρισμό. Αποφασίζει ένας άνθρωπος.',
  complaint_outcome: 'Αποτέλεσμα',
  complaint_finding_NO_FAULT: 'Χωρίς υπαιτιότητα',
  complaint_finding_UPHELD: 'Βάσιμη',
  complaint_finding_UNCLEAR: 'Αδιευκρίνιστη',
  complaint_decided_on: 'Ημερομηνία: {{when}}',
  complaint_withdrawn: 'Από τον συνεταιρισμό.',
  complaint_withdrawn_about_you: 'Κανένα εύρημα εις βάρος σας.',
  complaint_list_failed: 'Τα παράπονα δεν ήταν δυνατό να φορτωθούν',
  complaint_none: 'Κανένα παράπονο',
  complaint_none_body:
    'Για να κάνετε παράπονο για ένα κατάστημα ή έναν πελάτη, ανοίξτε την παραγγελία στις Αποδοχές. Εδώ εμφανίζεται και κάθε παράπονο για εσάς.',
  complaint_notice_title:
    'Ένα παράπονο για μια παραγγελία χρειάζεται την απάντησή σας',
  // Row 17 (spec 0039): the co-op login and the password reset by email.
  // coop_name is a placeholder until the co-op names itself.
  coop_name: 'Συνεταιρισμός Διανομέων Βόλου',
  login_title: 'Συνδεθείτε για να ξεκινήσετε',
  build_without_address:
    'Η εφαρμογή φτιάχτηκε χωρίς τη διεύθυνση του συνεταιρισμού. Ενημερώστε τον συνεταιρισμό.',
  auth_error_other: 'Κάτι πήγε στραβά. Δοκιμάστε ξανά σε ένα λεπτό.',
  forgot_title: 'Επαναφορά κωδικού πρόσβασης',
  forgot_body:
    'Γράψτε το email σύνδεσής σας. Θα σας στείλουμε έναν 6ψήφιο κωδικό.',
  send_code: 'Αποστολή κωδικού',
  enter_code_title: 'Εισαγωγή κωδικού',
  enter_code_body:
    'Αν το {{email}} είναι email σύνδεσης διανομέα, ένας κωδικός είναι καθ’ οδόν. Ισχύει για 15 λεπτά.',
  code_label: '6ψήφιος κωδικός',
  new_password: 'Νέος κωδικός πρόσβασης',
  new_password_hint: '8 έως 72 χαρακτήρες',
  set_password_and_log_in: 'Ορισμός κωδικού και σύνδεση',
  send_new_code: 'Αποστολή νέου κωδικού',
  send_new_code_in: 'Νέος κωδικός σε {{seconds}} δευτ.',
  code_sent_again: 'Ένας νέος κωδικός είναι καθ’ οδόν.',
  back: 'Πίσω',
  // Row 17 (spec 0039, AC-15, AC-16): permissions after login, and no Online
  // without location.
  permissions_title: 'Πριν ξεκινήσετε',
  permissions_body: 'Δύο πράγματα που χρειάζεται η εφαρμογή.',
  permission_location_title: 'Τοποθεσία',
  permission_location_why:
    'Για προτάσεις κοντά σας. Μόνο σε σύνδεση, σε παραγγελία ή σε SOS, ποτέ για να σας παρακολουθεί.',
  permission_notifications_title: 'Ειδοποιήσεις',
  permission_location_blocked:
    'Επιτρέψτε την τοποθεσία στις ρυθμίσεις του τηλεφώνου.',
  permission_notifications_blocked:
    'Επιτρέψτε τις ειδοποιήσεις στις ρυθμίσεις του τηλεφώνου.',
  permission_notifications_why:
    'Οι νέες προτάσεις χτυπούν ακόμη και με κλειστή εφαρμογή.',
  location_off_title: 'Δεν μπορείτε να μπείτε σε σύνδεση',
  location_off_online:
    'Η τοποθεσία είναι απενεργοποιημένη. Ο συντονισμός χρειάζεται τη θέση σας για να σας προτείνει παραγγελίες, οπότε δεν μπορείτε να μπείτε σε σύνδεση χωρίς αυτήν.',
  open_settings: 'Άνοιγμα ρυθμίσεων',
  // Decision 17.22: "Approximate" alone is not enough to work.
  location_precise_needed:
    'Επιλέξτε «Ακριβής» τοποθεσία: τη χρειάζονται ο συντονισμός και η καταγραφή της άφιξης.',
  // Spec 0040: time worked, the home counter, the Earnings section and the co-op card.
  time_worked_per_hour: '{{amount}}/ώρα',
  time_worked_on_break: 'Διάλειμμα {{minutes}} λ.',
  time_worked_recorded_from: 'Ο χρόνος εργασίας καταγράφεται από {{date}}.',
  // Row 138: the job's actions behind one button beside the address.
  job_actions_button: 'Ενέργειες παραγγελίας',
  job_actions_button_unread:
    'Ενέργειες παραγγελίας, υπάρχει μήνυμα που δεν διαβάσατε',
  job_actions_title: 'Ενέργειες',
  // Row 137: a time under an hour, as the counter and the Earnings figures show it.
  work_duration_minutes: '{{minutes}} λ.',
  work_duration_hours: '{{hours}} ώρ. {{minutes}} λ.',
  time_worked_split:
    'Παραγγελίες {{job}} · Αμειβόμενη αναμονή {{wait}} · Χωρίς αμοιβή {{unpaid}}',
  time_worked_shift: '{{start}} – {{end}}',
  time_worked_started_before: 'Ξεκίνησε πριν από αυτές τις ημέρες',
  time_worked_break: 'Διάλειμμα {{start}} – {{end}}',
  time_worked_break_under_a_minute: 'Διάλειμμα {{start}}, κάτω από ένα λεπτό',
  time_worked_added_later: 'Από αυτά, ποσό {{amount}} προστέθηκε αργότερα',
  time_worked_details_status: 'Αλλαγές κατάστασης',
  time_worked_status_line: '{{time}} {{from}} → {{to}}, {{cause}}',
  time_worked_cause_RIDER: 'από εσάς',
  time_worked_cause_ADMIN: 'από διαχειριστή',
  time_worked_cause_CUT_OFF: 'όταν άλλαξε ο κωδικός πρόσβασής σας',
  time_worked_cause_CUT_OFF_ADMIN:
    'όταν διαχειριστής άλλαξε τον κωδικό πρόσβασής σας',
  time_worked_cause_LAST_CALL_ACCEPTED:
    'όταν αποδεχτήκατε την τελευταία σας παραγγελία',
  time_worked_cause_SYSTEM_START: 'όταν ξεκίνησε η καταγραφή',
  time_worked_status_ONLINE: 'Σε σύνδεση',
  time_worked_status_OFFLINE: 'Εκτός σύνδεσης',
  time_worked_status_LAST_CALL: 'Τελευταία παραγγελία',
  time_worked_coop_title: 'Ο συνεταιρισμός αυτή την εβδομάδα',
  time_worked_this_week: 'Αυτή η εβδομάδα',
  time_worked_last_week: 'Προηγούμενη εβδομάδα',
  time_worked_too_few:
    'Πολύ λίγοι διανομείς αυτή την εβδομάδα για να εμφανιστούν στοιχεία',
  time_worked_coop_line:
    '{{hours}} εργασίας · {{share}} χωρίς αμοιβή · {{rate}}',
  how_time_worked: 'Πώς μετράται ο χρόνος εργασίας σας',
  // Spec 0042: the Earnings screen, the job detail and its timeline. English only until row 47.
  // Spec 0112 (AC-18): when the harsh weather supplement was on.
  how_weather_periods: 'Περίοδοι κακοκαιρίας',
  how_weather_reach: 'Τελευταίοι 2 μήνες',
  how_weather_on_now: '{{start}}, ισχύει τώρα',
  how_earnings_figures: 'Πώς υπολογίζονται τα στοιχεία των αποδοχών σας',
  loading: 'Φόρτωση',
  statements_none_line: 'Η πρώτη θα έρθει μετά τον πρώτο ολόκληρο μήνα σας.',
  earnings_refresh_failed: 'Η ανανέωση απέτυχε',
  earnings_some_days_missing: 'Κάποιες ημέρες της εβδομάδας δεν φορτώθηκαν',
  earnings_some_days_missing_line: 'Το σύνολο τις περιλαμβάνει.',
  earnings_days: 'Ημέρες',
  // A screen reader's word for the dot on a calendar day.
  earnings_day_worked: 'εργασία',
  earnings_shift: 'Βάρδια {{start}} – {{end}}',
  earnings_shift_open: 'Βάρδια από {{start}}, μέχρι στιγμής',
  earnings_order: 'Παραγγελία {{code}}',
  earnings_pay_title: 'Αμοιβή',
  earnings_fee_km: '{{what}}, {{km}}',
  earnings_mode_day: 'Ημέρα',
  earnings_mode_week: 'Εβδομάδα',
  earnings_today: 'Σήμερα, {{day}}',
  earnings_week_label: '{{from}} – {{to}}',
  earnings_previous_period: 'Νωρίτερα',
  earnings_next_period: 'Αργότερα',
  earnings_open_calendar: 'Ανοίγει ημερολόγιο για να επιλέξετε ημέρα',
  earnings_previous_month: 'Προηγούμενος μήνας',
  earnings_next_month: 'Επόμενος μήνας',
  earnings_so_far: 'μέχρι στιγμής',
  earnings_counted_from: 'μέτρηση από {{day}}',
  earnings_period_note_one: '{{count}} παράδοση · {{time}} εργασίας',
  earnings_period_note_other: '{{count}} παραδόσεις · {{time}} εργασίας',
  earnings_per_hour_worked: 'ανά ώρα εργασίας',
  earnings_per_hour_on_job: 'ανά ώρα σε παραγγελία',
  earnings_per_km: '{{amount}}/km',
  earnings_per_paid_km: 'ανά αμειβόμενο km',
  earnings_minutes: '{{minutes}} λ.',
  earnings_pickup_wait_one:
    'συνήθης αναμονή στην παραλαβή, από {{count}} αναμονή',
  earnings_pickup_wait_other:
    'συνήθης αναμονή στην παραλαβή, από {{count}} αναμονές',
  earnings_money_no_job: '{{amount}} αμοιβή που δεν συνδέεται με παραγγελία',
  earnings_job_places: '{{from}} → {{to}}',
  earnings_not_in_shift: 'Εκτός καταγεγραμμένης βάρδιας',
  earnings_no_work_day: 'Καμία εργασία αυτή την ημέρα',
  earnings_no_work_week: 'Καμία εργασία αυτή την εβδομάδα',
  earnings_older_ask_coop: 'Για παλαιότερη εργασία, ρωτήστε τον συνεταιρισμό.',
  earnings_needs_connection:
    'Αυτές οι ημέρες δεν έχουν ανοιχτεί ακόμη σε αυτό το τηλέφωνο.',
  earnings_as_of: 'Τελευταία ενημέρωση: {{time}}',
  earnings_could_not_load_days: 'Αυτές οι ημέρες δεν ήταν δυνατό να φορτωθούν',
  earnings_end_cancelled_after_pickup: 'Ακυρώθηκε μετά την παραλαβή',
  earnings_end_cancelled: 'Ακυρώθηκε',
  earnings_end_removed: 'Αποδεσμευτήκατε',
  earnings_end_handed_back: 'Επιστράφηκε',
  earnings_end_reassigned: 'Ανατέθηκε αλλού',
  earnings_end_back_to_waiting: 'Ξανά σε αναμονή',
  earnings_end_failed: 'Απέτυχε',
  earnings_end_ended: 'Τελείωσε',
  earnings_end_in_progress: 'Σε εξέλιξη',
  earnings_end_delivered: 'Παραδόθηκε',
  earnings_detail_not_found:
    'Δεν είναι μία από τις παραγγελίες σας των τελευταίων 2 μηνών.',
  earnings_no_connection: 'Δεν υπάρχει σύνδεση',
  earnings_detail_needs_connection:
    'Αυτή η παραγγελία δεν έχει ανοιχτεί ακόμη σε αυτό το τηλέφωνο.',
  earnings_detail_could_not_load: 'Η παραγγελία δεν ήταν δυνατό να φορτωθεί',
  earnings_base_fee: 'Βασική αμοιβή',
  earnings_distance_fee: 'Αμοιβή απόστασης',
  earnings_delivery_pay: 'Αμοιβή διανομής',
  // Spec 0112 (AC-16).
  earnings_harsh_weather: 'Κακοκαιρία',
  earnings_includes_weather: '{{what}} · περιλαμβάνει κακοκαιρία',
  // Row 419.
  earnings_without_weather: '{{what}} · χωρίς κακοκαιρία',
  earnings_reason_minutes: '{{reason}} ({{minutes}} λ.)',
  earnings_added_later: '{{what}}, προστέθηκε αργότερα ({{day}})',
  earnings_total: 'Σύνολο',
  // Spec 0078 (AC-5): the same words as in the portal and admin.
  earnings_customer_erased: 'Τα στοιχεία του πελάτη διαγράφηκαν',
  // Spec 0078 (AC-7): where someone's words were in an old complaint or request.
  text_erased: '(το κείμενο διαγράφηκε)',
  // Row 230: the day a job's pay counts on in Earnings, and why. The date follows a colon, so no
  // preposition is needed ("στις 1 Δεκ" was wrong on the 1st of a month).
  earnings_pay_day: 'Η αμοιβή μετρά στη μέρα που αποδεχτήκατε: {{day}}',
  earnings_job_wait: 'αναμονή παραλαβής {{minutes}} λ.',
  earnings_timeline: 'Τι έγινε',
  earnings_who_YOU: 'Εσείς',
  earnings_who_RESTAURANT: 'Κατάστημα',
  earnings_who_DISPATCH: 'Συντονισμός',
  earnings_who_SYSTEM: 'Σύστημα',
  earnings_event_another_rider: 'Την πήρε άλλος διανομέας',
  earnings_event_update: 'Ενημέρωση',
  earnings_event_CREATED: 'Δημιουργία παραγγελίας',
  earnings_event_CONFIRMED: 'Επιβεβαίωση παραγγελίας',
  earnings_event_ACCEPTED: 'Αποδοχή',
  earnings_event_REJECTED: 'Απόρριψη',
  earnings_event_DISPATCHED: 'Καθ’ οδόν προς το κατάστημα',
  earnings_event_CANCELED: 'Ακύρωση',
  earnings_event_FULFILLED: 'Ολοκλήρωση',
  earnings_event_ARRIVED_AT_DROPOFF_LOCATION: 'Άφιξη στον πελάτη',
  earnings_event_DROPPED_OFF: 'Παράδοση',
  earnings_event_ARRIVED_AT_PICKUP_LOCATION: 'Άφιξη στο κατάστημα',
  earnings_event_PICKED_UP: 'Παραλαβή',
  earnings_event_ON_THE_WAY: 'Καθ’ οδόν προς τον πελάτη',
  earnings_event_FAILED: 'Αποτυχία',
  earnings_event_REASSIGNED: 'Αφαίρεση από την παραγγελία',
  earnings_event_OFFERED: 'Πρόταση',
  earnings_event_OFFER_EXPIRED: 'Λήξη πρότασης',
  // Spec 0058: dispatch withdrew the offer.
  earnings_event_OFFER_WITHDRAWN: 'Απόσυρση πρότασης',
  earnings_event_NO_COURIER_AVAILABLE: 'Κανένας διαθέσιμος διανομέας',
  earnings_event_RETURNED_TO_WAITING: 'Ξανά σε αναμονή διανομέα',
  earnings_event_COURIER_PAID_FOR_CANCELLATION:
    'Αμοιβή για την ακυρωμένη παραγγελία',
  earnings_event_FOOD_RETURNED: 'Επιστροφή φαγητού στο κατάστημα',
  earnings_event_FOOD_NOT_RETURNED: 'Το φαγητό δεν επιστράφηκε',
  earnings_event_DROPOFF_POINT_CORRECTED: 'Διόρθωση σημείου παράδοσης',
  earnings_event_HANDED_BACK: 'Επιστροφή παραγγελίας',
  earnings_event_READY_DELAYED: 'Το κατάστημα μετέθεσε την ώρα ετοιμότητας',
  earnings_event_FOOD_READY: 'Το κατάστημα δήλωσε το φαγητό έτοιμο',
  earnings_event_PRODUCT_REPORTED: 'Αναφορά προϊόντος',
  earnings_event_PRODUCT_REPORT_RESOLVED: 'Απάντηση σε αναφορά προϊόντος',
  earnings_event_ADD_ON_JOINED: 'Προστέθηκε παραγγελία',
  earnings_event_ADD_ON_LEFT: 'Αφαιρέθηκε παραγγελία',
  earnings_event_TIP_CHANGED: 'Άλλαξε το φιλοδώρημα',
  earnings_event_WAIT_UNDISPATCHED: 'Αποχώρηση μετά από πολλή αναμονή',
  earnings_event_COURIER_PAID_FOR_WAIT: 'Αμοιβή αναμονής',
  earnings_event_REMOVAL_REQUESTED: 'Αίτημα αποδέσμευσης',
  earnings_event_REMOVAL_WITHDRAWN: 'Ανάκληση αιτήματος αποδέσμευσης',
  earnings_event_REMOVAL_DECLINED: 'Απόρριψη αιτήματος αποδέσμευσης',
  earnings_event_REMOVAL_APPROVED: 'Αποδέσμευση, όπως ζητήσατε',
  earnings_event_COURIER_PAID_FOR_REMOVAL: 'Αμοιβή για την αποδέσμευση',
  earnings_event_PARTNER_CHARGED_FOR_REMOVAL: 'Χρέωση καταστήματος',
  earnings_event_COURIER_PAID_FOR_RETURN_TRIP:
    'Αμοιβή για τη διαδρομή επιστροφής',
  earnings_event_COURIER_PAID_FOR_DISPATCH_STOP: 'Αμοιβή για παύση διανομών',
  earnings_event_COURIER_PAID_FOR_REASSIGNMENT: 'Αμοιβή για αλλαγή διανομέα',
  earnings_event_COURIER_PAY_SETTLED: 'Μετρήθηκε στη διανομή',
  earnings_event_REVIEW_REQUESTED: 'Αίτημα επανεξέτασης',
  earnings_event_REVIEW_ANSWERED: 'Απάντηση σε επανεξέταση',
  earnings_event_COURIER_PAID_FOR_REVIEW:
    'Διόρθωση αμοιβής μετά από επανεξέταση',
  // Spec 0043: an admin gave you this order although it filled your box past 100 units.
  earnings_event_BOX_OVER_CAPACITY_CONFIRMED: 'Ανάθεση με ήδη γεμάτο κουτί',
  // Spec 0057: the restaurant confirmed an assumed size while the rider held the job.
  earnings_event_BOX_SIZE_CONFIRMED: 'Επιβεβαίωση μεγέθους',
  // Row 194 (spec 0047): a split, so the job record never shows these as «Ενημέρωση». Short on purpose.
  earnings_event_SPLIT_REQUESTED: 'Αίτημα διαχωρισμού',
  earnings_event_SPLIT_CONFIRMED: 'Διαχωρισμός',
  earnings_event_SPLIT_REFUSED: 'Απόρριψη διαχωρισμού',
  earnings_event_SPLIT_CLOSED: 'Κλείσιμο αιτήματος διαχωρισμού',
  earnings_event_PARTNER_CHARGED_FOR_SPLIT: 'Χρέωση καταστήματος',
  earnings_event_PARTNER_SPLIT_CHARGE_VOIDED: 'Ακύρωση χρέωσης',
  // Το μέγεθος που όρισε ο συντονισμός στον διαχωρισμό.
  earnings_event_BOX_SIZE_CHANGED: 'Αλλαγή μεγέθους',
  // Spec 0091: the forms and the address notes.
  report_what_wrong: 'Τι πήγε στραβά;',
  report_what_happened: 'Τι έγινε;',
  report_note_hint: 'Το διαβάζει ο συντονισμός.',
  note_optional: 'Σημείωση (προαιρετικό)',
  report_product_which: 'Ποιο προϊόν;',
  removal_note_needed: 'Ο συντονισμός χρειάζεται σημείωση για αυτόν τον λόγο.',
  removal_reasons_failed_line: 'Δοκιμάστε ξανά ή καλέστε τον συντονισμό.',
  split_question: 'Πόσα κουτιά χρειάζεται;',
  // Row 363: while waiting is not paid, and when the phone does not know.
  split_unpaid_wait:
    'Κάθε άλλο κουτί πηγαίνει σε άλλον διανομέα. Η αναμονή δεν πληρώνεται τώρα.',
  split_other_riders: 'Κάθε άλλο κουτί πηγαίνει σε άλλον διανομέα.',
  split_paid_wait:
    'Κάθε άλλο κουτί πηγαίνει σε άλλον διανομέα. Πληρώνεστε όσο περιμένετε την απάντηση.',
  review_question: 'Τι θέλετε να εξεταστεί ξανά;',
  review_note_label: 'Τι συνέβη και τι είναι λάθος;',
  review_note_hint: 'Ένας άνθρωπος απαντά γραπτώς.',
  review_already_open: 'Έχετε ήδη ζητήσει επανεξέταση για αυτή την παραγγελία',
  complaint_who: 'Ποιον αφορά;',
  complaint_text_label: 'Με δικά σας λόγια',
  address_note_label: 'Σημείωση',
  address_note_delete_title: 'Διαγραφή της σημείωσής σας;',
  address_note_delete_body: 'Κανένας διανομέας δεν θα τη βλέπει πια.',
  characters_left_one: 'Απομένει {{count}} χαρακτήρας',
  characters_left_other: 'Απομένουν {{count}} χαρακτήρες',
  // Spec 0092: shifts, chat and complaints.
  shift_none_that_day: 'Καμία βάρδια αυτή την ημέρα.',
  shift_count_one: '{{count}} βάρδια',
  shift_count_other: '{{count}} βάρδιες',
  shift_swap_open: 'Διαθέσιμη για ανταλλαγή',
  shift_switched_off: 'Ο συνεταιρισμός έχει απενεργοποιήσει τις βάρδιες',
  shift_read_failed: 'Δεν υπάρχει επικοινωνία με τον συνεταιρισμό',
  shift_read_failed_line: 'Δοκιμάστε ξανά όταν έχετε σήμα.',
  chat_empty_title: 'Δεν υπάρχουν μηνύματα ακόμη',
  chat_not_about_order: 'Όχι για αυτή την παραγγελία',
  complaint_page_title: 'Παράπονο',
  complaint_state_reply: 'Χρειάζεται την απάντησή σας',
  complaint_state_open: 'Στον συνεταιρισμό',
  complaint_state_withdrawn: 'Αποσύρθηκε',
  complaint_gone: 'Αυτό το παράπονο δεν υπάρχει πια',
  complaint_all: 'Όλα τα παράπονα',
  // Spec 0093: SOS and sign in.
  sos_active_open: 'Πατήστε για άνοιγμα',
  sos_alerting_line: 'Μην κλείσετε την εφαρμογή.',
  sos_no_signal_title: 'Χωρίς σήμα',
  sos_no_signal_line: 'Η θέση σας αποθηκεύτηκε και θα σταλεί.',
  sos_no_signal_no_position: 'Η ειδοποίηση θα σταλεί μόλις επανέλθει το σήμα.',
  sos_112_no_internet: 'Το 112 δουλεύει και χωρίς ίντερνετ',
  sos_finding_line: 'Εντοπισμός της θέσης σας…',
  sos_turn_on_location: 'Άνοιγμα τοποθεσίας',
  sos_confirm_body: 'Σταματά να κοινοποιείται η θέση σας.',
  sos_ended_line: 'Η θέση σας δεν κοινοποιείται πια.',
  page_failed_title: 'Η σελίδα δεν άνοιξε',
  sos_dialer_failed_title: 'Η οθόνη κλήσης δεν άνοιξε',
  sos_dialer_failed_line: 'Καλέστε το 112 από το τηλέφωνό σας.',
  sos_start_failed_title: 'Ο συνεταιρισμός δεν ειδοποιήθηκε',
  sos_start_failed_line: 'Καλέστε το 112 και μετά τον συνεταιρισμό.',
  auth_no_connection: 'Δεν υπάρχει σύνδεση',
  auth_no_connection_line: 'Ελέγξτε το σήμα σας και δοκιμάστε ξανά.',
  auth_too_many: 'Πάρα πολλές προσπάθειες',
  auth_too_many_line: 'Περιμένετε ένα λεπτό και δοκιμάστε ξανά.',
  auth_wrong_login: 'Το email και ο κωδικός πρόσβασης δεν ταιριάζουν',
  auth_wrong_login_line: 'Δοκιμάστε ξανά ή επαναφέρετε τον κωδικό πρόσβασης.',
  auth_reset_off: 'Η επαναφορά μέσω email δεν έχει ρυθμιστεί ακόμη',
  auth_reset_off_line:
    'Ζητήστε από τον συνεταιρισμό να ορίσει νέο κωδικό πρόσβασης.',
  auth_wrong_code: 'Ο κωδικός είναι λάθος ή έχει λήξει',
  auth_wrong_code_line: 'Ζητήστε νέο.',
  auth_other: 'Κάτι πήγε στραβά',
  auth_other_line: 'Δοκιμάστε ξανά σε ένα λεπτό.',
  code_no_mail: 'Δεν ήρθε μήνυμα; Ρωτήστε τον συνεταιρισμό.',
  reset_maybe_title: 'Ο νέος κωδικός πρόσβασης ίσως έχει ήδη οριστεί',
  reset_maybe_line:
    'Δοκιμάστε να συνδεθείτε με αυτόν ή ζητήστε νέο 6ψήφιο κωδικό.',
  reset_done_title: 'Ο νέος κωδικός πρόσβασης ορίστηκε',
  reset_done_line: 'Η σύνδεση δεν ολοκληρώθηκε. Δοκιμάστε ξανά.',
};

export default translations;
