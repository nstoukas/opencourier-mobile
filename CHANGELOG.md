# Changelog — co-op fork of `opencourier-mobile`

This fork adapts [Princeton-HCI/opencourier-mobile](https://github.com/Princeton-HCI/opencourier-mobile),
the courier app, for a Greek workers' cooperative delivering by moped in Volos.

Everything below sits on top of upstream `main` on the branch `feat/courier-earnings`
(159 commits, 26 July to 2 November 2026). Each entry names its commit, and the commit message
has the full reasoning and verification notes.

---
Scope row 338 (the forms and address notes in the new design) was built on the branch `feat/forms-new-design` on 23 December, from spec 0091, and merged in the same day. Reporting a problem or a product, asking to come off an order, for a split or for a review, a complaint and an address note look and work alike: the order on top, one question after another, one button at the bottom. A send that fails says why in a box at the top and keeps everything the rider typed; none of them opens a phone pop up. An address note is a page of its own, and deleting one is a question in the app's dialog. The date picker, which nothing opened, is gone with its package.

Scope row 337 (Earnings in the new design) was built on the branch `feat/earnings-new-design` on 23 December, from spec 0090, and merged in the same day. Earnings opens on a day or a week with the money first; the week lists its days, the day its jobs, newest first, and a shift's times, breaks and status changes open with a tap on its title. Monthly statements have a screen of their own. One job shows its pay lines, why the rider got it, what happened, and the review request about it, also once it is answered. When one month of a week could not be read, a box says that days are missing from the list. The payout screen, which nothing opened, is gone.

Scope row 313 (the shared screen parts, Settings and Account in the new design) was built on the branch `feat/screen-frame` on 23 December, from spec 0089, and merged in the same day. Settings and its five screens, More, Account and its five screens draw from the same few parts: a header, rows, choices, text fields with their label above, a page whose main button stays above the keyboard, and an empty page. Settings names the emergency contact or says "Not set"; it is read each time, never saved on the phone, and dropped at logout. The contact can be removed, after one question. Account shows the rider's name, phone and login email. How offers and pay work is folded in parts, and a new answer to a review request always opens its part. A refused password change is said in the rider's language. Every button got 1 px of space beside its words, because Android could drop the last word. Most long explanations are gone. No pay, matching or timing rule changed. Reviewed by Fable (1 major, 8 minor; one minor kept for row 339); tests by a separate Claude agent, agy out of quota, which found two faults, both fixed. 427 suites, 5,315 tests pass.

Scope row 312 (the menu as four tabs) was built on the branch `feat/menu-tabs` on 23 December, from spec 0088, and merged in the same day. The side menu is gone: Map, Earnings, Settings and More stand at the bottom, and More holds Chat, Shifts, Complaints, Account, the location permission and Log out. A red dot on More and Chat means a new message. The tabs go while the map shows an offer, and its answers ignore a tap in their first half second. The map fits the route again when the panel changes height, unless the rider moved it by hand (Android), and at the largest letters the panel stops under the bar at the top. `@react-navigation/bottom-tabs` replaces `@react-navigation/drawer`. The drawer had been the only thing giving Android its swipes, so the app now brings its own `GestureHandlerRootView`. No pay, matching or timing rule changed. Reviewed by Fable (2 major, 7 minor; the majors and three minors fixed, four left with a reason); tests by a separate Claude agent, agy out of quota. 417 suites, 5,196 tests pass.

Scope row 335 (the ended job cards in the new design) was built on the branch `feat/ended-job-cards` on 23 December, from spec 0087, and merged in the same day. A job that was cancelled or given to another rider opens as a sheet over the map: the pay first, then the order, then what to do with the food. The cross means Later and a tap outside does nothing. "Couldn't return it" turns the sheet into a text field that stays above the keyboard at every letter size. Home now says "Delivered" with the order code and the job's stored pay, read from the server after the step, and "Food returned" or "Your note was sent"; one such notice at a time, in memory only, gone with the next pickup. No pay, matching or timing rule changed. Reviewed by Fable (4 minor, all fixed); tests by a separate Claude agent, agy out of quota. 418 suites, 5,124 tests pass.

Scope row 333 (the delivery screens in the new design) was built on the branch `feat/delivery-screens-new-design` on 23 December, from spec 0086, and merged in the same day. The job is one panel: the restaurant's street on the way, the order code at the counter, the customer after the pickup. The swipe is always at the bottom, and a screen reader can do it with a double tap. Food and wait, a split and dispatch's answers stand in coloured boxes. Hand back and Leave are buttons above the swipe while they are open, no longer behind ⋯, which is now a list with icons. Calling the restaurant moved into ⋯. With two orders together the next stop comes first and the list of stops under it. One dialog of the app's own replaces the phone's pop ups on Home and on a job; `react-native-action-sheet` is gone. No pay, matching or timing rule changed. Reviewed by Fable (2 major, 7 minor; all fixed but one that concerns iPhone only, kept for row 85); tests by a separate Claude agent, agy out of quota. 413 suites, 5,055 tests pass.

Scope row 311 (the offer panel in the new design) was built on the branch `feat/offer-panel-new-design` on 23 December, from spec 0085, and merged in the same day. The time left and the pay stay on top of every offer and only the details scroll; the panel takes 78% of the screen at most. The striped bar became a plain one, green and then yellow for the last 15 seconds. Decline and Accept are still held, as wide as the panel, with "Hold" under Accept. A failed answer is said in a red box on the offer itself, not in a phone pop up, and Home goes to the card it is about. An offer that ended is a blue notice on Home. A held Accept that got no reply now reads the offers and the jobs again, since it may have landed. The alert over the lock screen has the same look. The map fits the route above a new card also for two orders together. No pay, matching or timing rule changed. Reviewed by Fable (1 major, 5 minor, all fixed); tests by a separate Claude agent, agy out of quota. 411 suites, 4,982 tests pass.

Scope row 309 (the courier home in the new design) was built on the branch `feat/home-new-design` on 23 December, from spec 0084, and merged in the same day. Home has a grey map (Android), one bar on top with the status, this shift's money and time and the SOS button, and one panel below. The status in the bar is a button, so a rider with an order in hand can still choose Last call, Offline or Online. Seven banners became one list of notices, the most urgent first, two at most and then "+N", one only while an offer is on screen. New: "No connection" after five seconds, and a weak GPS signal past 50 metres; neither is saved or sent. Every swipe now counts at 85% of the way instead of half. Euros per hour left Home and stay in Earnings. Reviewed by Fable (changes requested, all but three nits fixed: the opened list stays above the panel, the buttons stack on a narrow phone); tests written by agy, which also found that an expired session kept the last rider's closed notices. 403 suites, 4,872 tests pass.

Scope row 310 (the customer's street shows on an offer, GA) was built on the branch `feat/street-on-the-offer` on 22 December, from spec 0083, and merged in on 23 December. Before accepting, a rider reads the customer's area and street as the restaurant typed it, house number included: on the offer card, in the stop list of two orders, and under the customer's map pin when there is one order (with two, the map shows only numbers). While the free hand back is open, the job card says where the order goes. An order with no street shows the area alone. The lock screen, the push, the full screen alert and Earnings still show the area only, and the customer's name, phone, floor and doorbell wait as before. The phone already received the address, so no server change was needed. Reviewed by Fable and agy; tests written by agy.

Scope row 306 (new design foundation) was built on the branch `feat/new-design-foundation` on 22 December, from spec 0082. It changes the look only. The theme is a byte for byte copy of the file generated from the design's `tokens.json`; a test compares them. Outline buttons, toggles and choices have a 2 px edge that can be seen in sunlight (3.32 to 1 on white, was 1.47), text fields too, and the route on the map is a darker blue. Reviewed by Fable; tests written by agy.

Scope row 324 (dispatch records what happened to cancelled food) was built on the branch `feat/dispatch-records-food` on 22 December, from spec 0081. When dispatch records, for a rider, whether food cancelled after pickup came back, the phone shows one quiet notice with the order's code and reads Earnings and the cancelled jobs again. The live connection and the push show it once between them, a correction to Returned replaces the first notice, and a late Not returned never replaces a Returned. No note, no admin name and no money is shown, and nothing is asked of the rider. The server's new sentences are copied, and the six webhook ones of row 291. Reviewed by Fable; tests written by agy.

Scope row 299 (a job says "Reassigned" only when another rider took it, spec 0042, AC-8) was built on the branch `fix/reassigned-word` on 19 December. An order that a dispatch stop or a long wait put back to waiting says "Back to waiting" («Ξανά σε αναμονή») in the Earnings list and in the job's details, the words the timeline already used. Both screens get their words from one function, `endLabelKey`, and an ending this version does not know reads "Ended". An older server, or an answer saved on the phone by the older version, reads as before. Reviewed on Fable; tests written by agy, with 7 bugs put back by hand. Not run on an emulator.

Scope row 297 (someone who comes back after an erase gets a new login email) was built on the branch `fix/login-email-on-return` in the backend and the admin site on 19 December. The server's new refusal, `RESTAURANT_NEEDS_EMAIL`, is copied here in English and Greek, so the test that compares the copies still passes. Riders never meet it.

Scope row 296 (an erase holds its request, and a person who comes back is handled) was built on the branch `fix/erase-holds-its-request` in the backend and the admin site on 19 December. The server's new refusal, `RESTAURANT_ERASED`, is copied here in English and Greek, so the test that compares the copies still passes. Riders never meet it.

Scope row 292 (an order too old to open has a code of its own) was merged in on 19 December. The server's new sentence, `ORDER_OLDER_THAN_HISTORY`, and its words for "day" and "days" are copied in English and Greek. Riders never meet it; the copy keeps the two files the same. The 24 server texts that row 46's slices 3 and 4 added (people's requests about their data, the privacy notices) had not been copied here, so the test that compares the copies would fail against the current backend; they are copied now too.

Scope row 46, slice 4 (the riders' privacy notice, spec 0078, AC-21, AC-22, AC-24 and AC-25, GA) was built on the branch `feat/privacy-slice-4` and merged in on 18 December, after its backend half. A Privacy («Απόρρητο») screen opens from Account and from the sign in screen, works before signing in, says Draft («Προσχέδιο») until the co-op approves the notice, and shows the approval day after (`fa06908`, `3588567`). After the first approval, or one marked "Show this to everyone again", the rider sees the notice once, full screen, and one tap closes it. It opens only while the rider is Offline, and never over a job, an offer, an SOS or the card of a cancelled or taken away job; if an offer or an SOS arrives it steps aside. Only the phone remembers it was shown, and signing out forgets it, so the next rider on a shared phone sees it too. Reviewed by Fable (changes requested, all fixed): waiting for those cards, opening only while Offline and forgetting at sign out came from that review and the operator's calls on it, with shorter wording (`942e7e3`). Tests by fresh Claude agents, agy out of quota (`1721ed6`, `fad6923`). Checked on the emulator. 4636 tests pass.

Scope row 46, slice 2 (erased words and hours no longer kept, spec 0078, GA) was built on the branch `feat/privacy-slice-2`, on top of rows 286 and 287, and merged in on 17 December, after its backend half. Where the server erased someone's words from a closed case, the app says "(text erased)" («(το κείμενο διαγράφηκε)») in grey, only where there surely were words: complaints filed by or about the rider (their photo line goes too), review requests in How offers and pay work, and dispatch's answer to a removal or split on a job's card, which then no longer opens on a tap. Changes by the co-op says "(erased)" for a rider who left and came back, never "empty → empty". A statement of a month no longer kept says so and leaves the list, and is never downloaded. Three texts about position now say that an SOS is the exception to "no history is kept" (`31ceaf1`). Tests by fresh Claude agents, agy out of quota (`5e9e26a`, 66 tests). Reviewed by Fable (approve with nits); by its findings nothing claims an erase that did not happen: a refusal line that no longer opens gets two lines, "(erased)" needs a named field, and a list of months that comes without months is an ordinary failure (`ea9d76a`, tests `b996284`). Decisions 46.60 to 46.63. 380 suites, 4566 tests pass.

Scope rows 286 and 287 (the app at a large font, found while closing row 46 slice 1) were built on the branch `fix/large-font` and merged in on 17 December. Changing the phone's font size, bold text or language while the app is open no longer crashes it (row 286): Android rebuilt the screen from saved state, which React Native's screens can't take. The saved state is dropped, those settings no longer rebuild the screen, and its text is measured again; the same crash met a rider reopening the app after Android ended it for memory (`6b56192`, native, so it needs a new build). At the largest font every full screen card can be closed (row 287): the cancelled job, taken away job and session ended cards, the status popup, the note sheet, the offer alert and the Language page scroll, and the alert's Accept and Decline always stay on the screen (`cc188bf`). Reviewed by Fable (approve); by its findings the alert keeps its scroll bar drawn and the note sheet sits above the keyboard (`348b153`). Checked on the emulator at font scale 2.0 in Greek on a 360 x 640 screen. Tests by a fresh Claude agent after agy ran out of quota partway (`c1030d9`, 22 tests); row 286 keeps its recorded emulator check, since Jest can't reach native code.

Scope row 46, slice 1 (a past job whose customer was erased, spec 0078, GA) was built on the branch `feat/privacy-slice-1` and merged in on 16 December, after its backend half. When the server has erased the customer from an old delivery, the job's details in Earnings say "Customer details erased" («Τα στοιχεία του πελάτη διαγράφηκαν») under the drop off area. The area, the pay, the km, the times and the record stay, and so do the review and complaint buttons (`93981b1`, `dd37bbb`). Reviewed by Fable (approve); from its findings the list of jobs no longer carries the line, since rider text must be the shortest (`0529cc8`). A complaint about the customer stays possible on such a job on purpose: a rider who was threatened must be able to say so. Tests by a fresh Claude agent, agy out of quota (`9b25ebb`), changed with the ruling. Checked on the emulator: an ordinary past job looks as before, and the line does not crowd the area at the largest font size. Decisions 46.27 and 46.29. 369 suites, 4464 tests pass.

Scope row 284 (switching language refreshes the offer and job on screen, from row 236's live check) was built on the branch `fix/language-refresh` and merged in on 16 December. The server words the drop off area in the rider's saved language, so after a switch the area on screen kept the old language until a restart. Once the server has the new language, after a switch or a login, the app asks again for offers, jobs, Earnings months and delivery details; a failed send changes nothing and can be tried again as before (`3252809`, tests `ab570a0`). Reviewed by Fable (pass); one comment made complete (`2290f45`).

Scope row 281 (a note that is too long is refused in words) was built on the branch `fix/note-length-in-words` and merged in on 15 December, with the backend half. The backend's two new sentences, `PICKUP_NOTE_LENGTH` and `DROPOFF_NOTE_LENGTH`, are copied in English and Greek (`c2ddb58`); the app never shows them, but a test compares every server sentence.

Scope row 276 (the unused components and packages, from the Fallow run) was built on the branch `chore/delete-unused-components` and merged in on 15 December. Six components no screen renders (`ButtonSearch`, `DeliveryInstructionsCell`, `NoteCell`, `OrderDelivered`, `SearchBar`, `WaitingForOrders`), the old `usePushNotifications` hook and `utilities/error.ts` are deleted, with the two texts and the `DeliveryType` enum only they used. Twelve packages nothing imports are removed, three of them with native code (`react-native-pager-view`, `react-native-permissions`, `@react-native-clipboard/clipboard`); no package that stays changed version. The iOS `Podfile` no longer loads the `react-native-permissions` setup script; `Podfile.lock` is not regenerated and the iOS build is not checked (no Mac) (`514895b`). The suite is at 4443 passing tests (367 suites). Reviewed by Sonnet (approve with nits). Nothing a rider sees changes.

Scope row 277 (Fallow knows each component's entry points, from the Fallow run) was built on the branch `chore/fallow-entry-points` and merged in on 15 December. A new `.fallowrc.json` names what the unused code check cannot see is in use: `scripts/copyGivenNames.js`, the hard coded words lint rule, the `@env` module and Reactotron (dev builds only), each with its reason. 4 false findings are gone (183 to 179) and nothing else is hidden. No app code changes.

Scope row 270 (a live dispatch stop refreshes the rider's banner, from run 9's verify) was built on the branch `fix/dispatch-state-reader` and merged 13 December. A dev build showed a red `[["dispatchState"]]: No queryFn was passed` line: row 237's stop reader (`useIsDispatchStopped`) read the shared cache with no fetch function, which React Query's development check reports on every render. The banner was never stale (a refetch borrows a mounted hook's fetch function). The fetch is now one named function, `fetchDispatchState`, passed by both the banner and the reader, which keeps `enabled: false` and so still never asks the server (`7d3d3ef`). Tests by agy (`5e5efea`): the reader logs no error alone or beside the banner in either order, makes no call and starts no timer of its own, and a live or push stop start and end refresh the banner and reader at once; each fails with its bug put back. The suite is at **4443 passing tests** (367 suites).

Scope row 267 (a complaint can be decided as no fault, spec 0075) was built on the branch `feat/complaint-finding` and merged 13 December, with the backend half. The Complaints screen shows a decided complaint's finding word in the rider's language (No fault, Upheld, Unclear, in Greek too) in place of the "Outcome" heading, with the note under it; an old decision, or a finding the app does not know, keeps "Outcome" over its text. The three server sentences are copied and `COMPLAINT_OUTCOME_LENGTH` is removed (`bc7ca47`; tests by a Claude subagent while agy was out of quota `ebdaf2d`, among them a value 5 check that no file counts or tallies findings, put backs redone by hand). Reviewed by Fable (approve). Verify is still owed.

Scope row 266 (an edited note reaches the rider, from row 241's review) was built on the branch `fix/edited-note-reaches-rider`, on top of row 235, and merged 13 December, with the backend half, which now writes a restaurant's edited note to the rider's copy (`dropoffSellerNotes`) when the two held the same note, so the job card shows the edited note. The first build took off any first line shaped like "Floor: · Doorbell:" (`5cfcc8d`); the review ruled that a line the restaurant corrected by hand is its note and must reach the rider, so only the order's own exact floor and doorbell line comes off the customer's note, the same rule as the backend's (`6753549`). Tests by a Claude subagent while agy was out of quota (`2d79ae2`, with a parity file that runs the backend's `sellerNoteAfterEdit` and draws its result with the app's `notesFor`), put backs redone by hand. Reviewed by Fable (changes requested; ruled and fixed).

Scope row 263 (a dispatch stop takes a written reason, from the test round) was built on the branch `fix/dispatch-stop-reason` and merged 13 December, with the backend half. An admin's own short words for a stop (`reasonText`) follow the stop sentence after a colon, as the backend's English does, on the Home banner and on the stop notice, live and by push; they are shown as written, never translated, and no new app text was needed. `DISPATCH_STOP_REASON_TEXT_LENGTH` and row 268's `ADMIN_DISPLAY_NAME_LENGTH` are copied word for word (`8ec9df0`, the colon `334c870`; tests by a Claude subagent while agy was out of quota `cebecad`, put backs redone by hand).

Scope row 259 (surge pricing is marked or removed, spec 0074, GA, value 5) was built on the branch `chore/remove-surge-list` and merged 13 December, with the backend half, which removes SURGE pricing. The app's unused `SUPPORTED_EARNING_METHODS` list, its `EarningMethod` type and the six translations only it used (`earning_method`, `select_earning_method`, `per_delivery_rate`, `distance_based_rate`, `surge_pricing`, `min_earnings_guarantee`) are deleted in English and Greek; nothing rendered them, and `PayRate.surgePricingPreference` stays as a live type (`e960c1c`; tests by a Claude subagent while agy was out of quota `69a85a2`, a scan of every source file, `App.tsx` and the Android strings for surge or dynamic pricing, put backs redone by hand). Reviewed by Fable (approve). agy's GA review of this half said ship, with two test items ruled to hold (`docs/reviews/2026-12-13-opencourier-mobile-chore-remove-surge-list-agy.md` in the workspace): the guard now strips XML of `<!-- -->` comments only, so a URL in the Android strings cannot hide a surge word, and allows one `surgePricingPreference`, inside `PayRate` (`6782967`, agy; suite 367 suites, 4426 pass). Verify is still owed.

Scope row 235 (the notes the rider sees are said once, from the test round) was built on the branch `fix/notes-said-once` and merged 13 December, with the admin and request-web halves. The rider saw the restaurant's note twice, once labelled as the customer's with an English "Floor: · Doorbell:" line, though floor and doorbell are already in the address. The drop off stop's customer note now loses that line and is left out when what remains is the restaurant's note again, which shows once, as the restaurant's; a customer note sent any other way stays as it is (`5c46129`). `adminFloorLine` is a hand copy of request-web's `composeAdminNote`, and a comment at both ends says a wording change is made in both (`cb84ec1`; tests by a Claude subagent while agy was out of quota `5641cd4`, in both languages, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 231 (a shift spanning days reads clearly, from the test round) was built on the branch `fix/shift-spanning-days` and merged 13 December. A shift over several days listed its status changes as times with no dates, and its lines overlapped. The shift line, its breaks and its status changes now carry the day when it is not the shift's start day (`coopWhen`), and the week list draws a shift spanning days whole once, on its earliest shown day, with later days saying only "Continues from" (`a3ae4f0`; tests by a Claude subagent while agy was out of quota `9eb011e`, put backs redone by hand). No backend change: the server already sends dated, sorted changes. Rebased onto row 237's accent fix, `TimeWorkedSection` combines both: the shift line keeps row 237's `withRoomForAccent` around the day aware times. Reviewed by Fable (approve with nits). A shift crossing a month's read edge can still show twice (spec 0040 AC-11, accepted); Verify still owes a look at the longer lines on the emulator.

At the merge `src/localization/server/en.ts` and `el.ts` were made the backend's files again (`7106785`): row 252's 15 `SETTING_*` codes, the new codes of rows 236, 249, 253, 254, 263, 267 and 268, `NO_COURIER_AVAILABLE_SKIPPING`, `CANCELED_BY_ADMIN_WITH_NOTE` and the cancel templates worded by row 255, and row 246's reset words. Merged 13 December.

`c4c98b0` copies row 253 and 262's new event codes into `src/types/event-messages.ts` and lets row 237's accent test pin its clock to the shift's own day, since row 231 names the start day of an open shift that ran into a later day. With these rows the suite is at **4421 passing tests** (367 suites), checked against the merged backend default `6535f66`.

Scope row 237 (rider app cosmetic fixes from the test round) was built on the branch `fix/rider-cosmetic` and merged 13 December. Notification channels take the app's language at start and on a language change; Έ, Ή, Ί, Ύ get a hair space in front where Roboto's accent was clipped; the removal waiting line and a note-less refusal wrap to two lines; a sent product report says it was sent and that dispatch sees it, with a Greek back button; statement months, account record dates and Shifts day labels are in words on the co-op's clock; licence names split at the last "@"; four titles at the common size; the logout and Last call confirms say what they do; confirms keep functions out of navigation params; chat labels dispatch in the app's language; the food ready notice leaves the tray past the restaurant; "Waiting for offers" is hidden during a dispatch stop (`02bf68b`, review rulings `a406345`; tests by agy `6cd6e32`, `a793f41`, put backs redone by hand; at the merge its new Greek sent alert test picks a kind and an item first, as row 234's form now requires). Reviewed by Fable (approve with nits).

Scope row 234 (report forms start with nothing chosen, from the test round) was built on the branch `fix/report-forms-nothing-chosen` and merged 13 December. Report product opened with Wrong item and the first item chosen, so it could be sent with no choice; it now starts with nothing chosen and Send disabled, its chips are radios, taps go through the keyboard, and both it and the removal form repeat the choice above the note while it is written (`b930a8d`, review rulings `ca7f347`; tests by agy `36e656b`, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 233 (the location switch says what it does, from the test round; value 5 wording) was built on the branch `fix/location-switch-says` and merged 13 December. The side menu's "Real-time location" read as live tracking; it is the phone's location permission, now "Location permission" / «Άδεια τοποθεσίας» with a short line naming dispatch, delivery and SOS as its only uses (`98a99c9`, review rulings `da643f0`; tests by agy `19ead43`, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 230 (one job, one date and one code, from the test round) was built on the branch `fix/one-job-one-date` and merged 13 December. The Earnings job page and the review and complaint forms name the job by its order code (#tz8n38), never the full id, and say which day its pay counts on, the day it was accepted; the line is hidden on a 0 total or a job still held (`a90b9c1`, review fixes `fab6cbf`; tests by agy `e7254c2`, `21e675d`, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 227 (the emergency contact is a callable number, from the test round; safety) was built on the branch `fix/emergency-contact-callable` and merged 13 December, with the backend half. The screen checks the server's rule before sending (+ then 7 to 15 digits once spaces, dashes, dots and brackets are taken out), flags a stored number that cannot be called when it loads, shows the server's coded refusal `EMERGENCY_PHONE_NOT_INTERNATIONAL` (copied word for word) in a live region, and says plainly when emptying the phone leaves the co-op no number to call (`e5d5056`, review fixes `d57bfbb`; tests by agy `e624706`, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 226 (the hours chip and Earnings agree on an open shift, from the test round) was built on the branch `fix/shift-listed-once` and merged 13 December, with the backend half. A shift left open across the 1st of a month was listed twice in Earnings, since each month's answer cuts it at its own read start; `mergeMonths` now takes entries from two months that overlap in time as one shift, with the newer month's figures (the ones the Home hours chip matches) and both months' jobs (`f1713f9`; tests by agy `2973b9e`, put backs redone by hand). Reviewed by Fable with the backend half (approve with nits).

Scope row 240 (address lookup does not depend on the public map service; spec 0073) copied the backend's new code `ADDRESS_SEARCH_UNAVAILABLE` word for word (`fc10bc5`), which the parity test checks. Merged 13 December.

Scope row 229 (an open review request shows on its job, from the test round) was built on the branch `fix/open-review-on-job` and merged 12 December. The Earnings job page reads the rider's open review request for that job (from the existing list, up to 5 pages) and then shows "Review request open" with its due date in co-op time, or overdue, and Withdraw, in place of the Ask button; Ask returns after a withdraw. A failed read retries once and then shows Ask as before; Withdraw stays disabled until the reread lands (`63862e7`, review fixes `91d2002`; tests by agy `c760d5f`, `7c8337a`, put backs redone by hand). Reviewed by Fable (approve with nits; a backend filter by delivery is on the Deferred list). Checked on the emulator in Greek and English.

Scope row 228 (Report issue asks before sending, from the test round) was built on the branch `fix/report-issue-confirm` and merged 12 December. A tap on a reason now only picks it (a radio row in a radio group); Send report sends it, Other still needs a note, and a tap goes through while the note's keyboard is open. The rows are worded as problems ("Already handed to the customer" / «Δόθηκε ήδη στον πελάτη», the meaning admin's label already names), and the sent screen says dispatch sees it, with a Call dispatch button only when the co-op has set a number (`3346135`, review fixes `2a392e7`; tests by agy `db27159`, `a4dbad4`, put backs redone by hand). Reviewed by Fable (approve with nits, rulings applied). Checked on the emulator in Greek and English.

Scope row 225 (the rider is told when a job is taken away, and what they are paid; spec 0070) was built on the branch `feat/taken-away-notice` and merged 12 December. A job reassigned away or returned by a dispatch stop now shows a full screen card like a cancelled job's: "Given to another rider" or "Dispatch stop", the restaurant and the order code, the pay (or "ask dispatch" when nothing was paid), and for food already picked up "Keep the food. Call dispatch." with Call and Chat. OK closes it for good (kept on the phone for a day); Later sets it aside as a banner on Home. The card waits while a cancelled card covers the screen, or may, so a cold start never shows two. A Reassign rings the cancelled jobs alert once; a stop rings nothing. The list refreshes on the socket's status message and the push, and is kept offline. Build `c0854d3`, review fixes `6be9c7f`, the order code on the card `d6c3974` (found on the emulator), tests by agy `a88875e` (4014 pass). Reviewed by Fable (changes requested, fixed). Checked on the emulator.

Scope row 220 (a stuck offer is visible and can be cleared; spec 0069) copied the new server codes `RIDER_HAS_JOB` and `STUCK_OFFER`, `STUCK_OFFER_PAIR`, `STUCK_OFFER_ADD_ON` word for word. Merged 12 December.

Scope row 218 (a dispatch stop pays the rider once, on the record; spec 0068) copied the three new pay event codes word for word; Earnings labels a stop payout "Παύση διανομών" (no longer "Δόθηκε σε άλλον διανομέα") and shows a payout settled into the delivery at 0 with "· μετρήθηκε στη διανομή" (`a764665`); tests by agy `7dc0b66`. Merged 12 December.

Scope row 251 (every server sentence a person reads has Greek words, from the test round) copied the backend's new codes word for word (`e5ab54d`, plainer Greek after review `fb6fa75`), which the parity test checks. Merged 11 December.

Scope row 219 (Reassign offers only riders who can take the job, from the test round) added the server code `RIDER_OFFLINE` (an admin's reassign or hand offer to an Offline rider is refused); its wording is copied here word for word in both languages, which the parity test checks (merged 11 December).

Scope row 223 (the payout method screen collects nothing it cannot use, from the test round) was built on the branch `fix/payout-screen-hidden` and merged in on 11 December. The side menu's payout method screen asked for a US style bank code and account number, or a card number, expiry, CVV and postcode, and its Save did nothing: what a rider typed was thrown away. Deleted with everything only it used (the screen, `PaymentTabs`, `PaymentTabItem` and `SideMenuItem.Payout`, the drawer route, the menu entry and icon, eight text keys) until row 38 builds real payout details (`7b0eaa6`; tests by agy `073e883`, incl. guards against card fields, no-op saves and a payout route, which row 38 will loosen; 3935 pass). Reviewed by Fable (approve with nits).

Scope row 224 (going Offline asks nothing of the rider, from the test round) was built on the branch `fix/offline-confirm-neutral` and merged in on 11 December. The Offline confirm said frequent changes disrupt orders and asked the rider to stay online (value 4, worker centred defaults). It now says only what going Offline does, "Δεν θα λαμβάνετε νέες προτάσεις." / "You won't get new offers."; the key is renamed (`offline_no_new_offers`) so the old sentence cannot come back by name (`f26c946`; tests by agy `769f555`, including a guard over every translation, 3908 pass). Reviewed by Fable (approve with nits). Seen on the emulator.

Scope row 217 (the app reads the screen size live) was built on the branch `fix/screen-size-live` and merged in on 11 December. `SCREEN_WIDTH` and `SCREEN_HEIGHT` (`constants.ts`) were read once when the JavaScript started, so a push starting the app from closed while another app held the phone sideways kept sideways sizes until a restart: a swipe wider than the screen, and wrong caps and bars. Every size worked out from them now comes from `useWindowDimensions` while drawing: the swipe's width, travel and half way point (`swipeWidthFor`, `useSwipeWidth`), the offer answers' row, the three offer cells' bar and stripes, Home's card cap, the job sheet's cap and the payment tabs (`tabWidthsFor`). `useCountdownBar` animates the share filled (0 to 1) and returns it times the current width, so the bar follows a resize without restarting. The two constants and the unused `isSmallDevice` are gone (`8cbfd85`, review nits `b146d63`; tests by agy `7f10516`, including a guard that fails on a `Dimensions.get(` in source; 3896 pass). Reviewed by Fable (approve with nits). Checked on the emulator: the swipe measured 900 px on a 1080 px screen and 666 px after the display was narrowed to 800 px, with no restart.

Scope row 215 (the map's fit keeps pins clear of the top slot) was built on the branch `fix/map-fit-top-slot` and merged in on 11 December. The fit on Home kept a fixed 96 dp at the top while the top slot (badge, hours, SOS, banners) is taller, so a pin near the top edge sat under the earnings chip (found by row 69's verify). `HomeTopSlot` reports its height (`onHeight`, from `onLayout`), Home passes it to `RouteMap` as `topInset`, and both fits (a job, and the restaurants framed) pad with the pure `fitPadding` (`RouteMap/fitPadding.ts`): the slot's height plus 48 dp at the top, never under the old 96, the card's height plus 48 at the bottom, and when the two would leave less than 120 dp of map the top gives way first, then both shrink by the same share, so a band of map always stays (landscape, tall banners). The map fits once more when the slot's height is first known; a banner arriving later does not refit, so a rider's zoom is kept (`66dd1b0`, review fix `b69042e`; tests by agy `9bbeae5`, 3875 pass). Reviewed by Fable (changes requested, all addressed). Checked on the emulator: the customer pin moved from under the chip to below the slot.

Scope row 216 (the Android app is portrait only) was built on the branch `fix/portrait-only` and merged in on 11 December. Turned sideways, Home's card (capped at half the portrait height, read at start) covered most of the map and could hide it after a rotation mid job. Every screen is laid out for an upright phone and the iPhone build was already portrait only, so the operator chose to lock rather than make each screen work sideways. `MainActivity` and the full screen `OfferAlertActivity` carry `android:screenOrientation="portrait"`; a comment above `targetSdkVersion` notes that SDK 36 lets large screens ignore the lock (`64855bd`, review nits `dfc0b21`; tests by agy `9696e91`: both activities and the iPhone list pinned by name, 3858 pass). Reviewed by Fable (approve with nits). Checked on the emulator: with the screen forced to 90° the app stays at rotation 0.

Scope row 209 (a phone that died is not matched at its old position, spec 0066, GA), courier app half, was built on the branch `feat/stale-position` and merged in on 4 December, in the unattended run, after the backend half. The backend now skips riders whose last position is older than a co-op setting, so a healthy phone that is not moving must still say it is alive: the location watch fires at its interval even when still (`osWatchOptions`), and a position goes out when the rider moved enough or about every 4 minutes whatever the distance (`POSITION_REFRESH_MS`, due one watch interval early so it is never later). The send is marked before it and the mark taken back if it fails, so an SOS still sends ordinary positions no more often than without it (spec 0022). `COURIER_STATUS_CHANGED`, live or by push, reads the rider's jobs and then the rider, so an admin's Offline stops tracking at once (`509d887`, fixes `7b24cc4`, `37814ed`; tests by agy `20ae0a9`, 3836 pass). Reviewed by Fable (changes requested, both majors fixed).

Scope row 208 (the rider is not told it failed when the server already acted) was built on the branch `fix/no-false-failure` and merged in on 4 December. Leave and the hand back are sent once, online only; when the request got no answer (no signal, the 10 s timeout, or a proxy's 502 or 504) the app said "No connection. Try again" though the server may have acted, so the rider retried into "no longer yours" or rang dispatch. Now `checkAfterNoAnswer` (`services/afterNoAnswer.ts`) first reads the rider's jobs once: the job gone means it landed, and the app finishes exactly as after a yes, with no alert; the job still theirs keeps "No connection. Try again when you have signal."; no answer to the check either says "No connection. Check your jobs when you have signal." («Δεν υπάρχει σύνδεση. Ελέγξτε τις παραγγελίες σας όταν έχετε σήμα.»), never a failure (`aef4514`, review fix `c9b0d31`; tests by agy `8a81fb3`, `1d83d8d`, 3804 pass). Reviewed by Fable (approve with nits). Checked live on the emulator with the request's answer dropped: the hand back landed on the server and the card simply left Home.

Row 207 follow up (the stop notice's body is short, operator's cut from the screenshots, 3 Dec), on the branch `fix/dispatch-stop-notice-short`: the title already says dispatch stopped, so the body is only until when and why, "Until 23:00 (heat)" («Έως 23:00 (καύσωνας)»), or "Until restarted (storm)" for a stop with no end, on one line. Built from the server's own values for `DISPATCH_STOPPED_RIDER` and `_OPEN`; anything else shows the server's whole sentence. The Home banner keeps the whole sentence (`11b1b2b`; tests by agy `c2ddd9d`, 3770 pass).

Scope row 207 (a dispatch stop reaches riders' phones, from spec 0014), courier app half, was built on the branch `feat/dispatch-stop-notice` and merged in on 3 December, after the backend half. The app now acts on `DISPATCH_STOP_CHANGED`, from the live connection (`onDispatchStopChanged`, set in `socket.tsx`) or a push (`pushHandlers.ts`, only on a phone still logged in): it reads `dispatch-state` again, so Home's banner changes at once, then posts a notification with the phone's sound on its own `dispatch-stop` channel (high importance). A stop says "Dispatch stopped" («Παύση διανομών») and the server's sentence in the rider's language; a restart says only "Dispatch restarted" («Επανέναρξη διανομών»). One notice per stop and kind: the live copy and the push post once, also after Android ends the app's process (the tray is read), and a late STOPPED after its RESTARTED is dropped; the restart replaces the stop's notice in the tray. Logout and session end clear them (`clearDispatchStopNotices`). The banner and the notice word the sentence in one place, `dispatchStopSentence` (`0970f2a`, review fixes `575e7b2`; tests by agy `65a4bf9`, `0afe0fa`, 3754 pass). Reviewed by Fable (approve with nits). Checked live on the emulator, the push path by feeding `onRemoteMessage`; a real push to a closed app waits for the co-op's Firebase project (row 1).

Scope row 194 (the rider's job record names a split) was built on the branch `fix/split-job-record-labels` and merged in on 3 December, in the unattended run. The job record labelled the split events "Update" («Ενημέρωση»), so a rider could not tell an order had been split. The six split events and the size change a split writes now each have a short label in both languages (`71bc939`; review fix `33512e0`: «Κλείσιμο αιτήματος διαχωρισμού», «Απόρριψη διαχωρισμού»). Tests by agy (`f193c6d`). Reviewed by Fable.

Scope row 193 (the English split size line names the size) needed the server's reworded sentence `BOX_SIZE_SET_BY_SPLIT` (the two sizes as size words, not the raw codes), copied word for word on the branch `fix/split-size-line-words` and merged in on 3 December, in the unattended run (`fc8d16f`). The copy test compares it with the backend's and fails with the old line (checked by hand in adminweb).

Scope row 190 (the offer ended push's keys are checked against the backend), courier app half, was built on the branch `fix/offer-ended-push-keys` and merged in on 3 December, after the backend half. `OFFER_ENDED_PUSH_KEYS` in `offerMessage.ts` is a copy of the backend's list, and an `OFFER_ENDED` push is read only through it (`b53d983`). Tests by agy (`9a74b9e`): `backendCopiesParity.test.ts` compares the copy with the backend's list, keys and order, under the shared skip rules; renaming the key in either list fails (3 and 6 tests, checked by hand). Reviewed by Fable (approve with nits).

Scope row 191 (the Why you card names the test courier for a STATIC offer) was built on the branch `fix/why-you-static` and merged in on 3 December, in the unattended run. Under a job, Why you said "Dispatch gave you this job" for the STATIC matcher too, which reads as a person choosing; STATIC offers every order to one test rider fixed in the code. It now says "You are the fixed test courier. Testing only." / "Είστε ο διανομέας δοκιμών. Μόνο για δοκιμές.", the name rows 179 and 185 agreed; ADMIN keeps its sentence (`4467026`, wording `4cdfac9`). Tests by agy (`e49e651`); folding STATIC back into ADMIN's case fails 5 (checked by hand).

Scope row 188 (a split that keeps an assumed size is on the record, spec 0059) needed the server's new sentence `BOX_SIZE_CONFIRMED_BY_SPLIT` in both languages and in the `event-messages` copy, on the branch `fix/split-confirms-assumed-size`, merged in on 2 December (`54701be`; tests by agy `02560b0`, the code count now 91). The job record shows it with the existing line "Size confirmed" / "Επιβεβαίωση μεγέθους" (seen on the emulator). The copy tests fail with the sentence removed (checked by hand).

Scope row 186 (Withdraw offer, spec 0058) was built on the branch `feat/withdraw-offer` and merged in on 1 December. An offer an admin withdrew ends on the phone with reason `WITHDRAWN`, dropping the card and its alert quietly like every other reason, and the job record says "Offer withdrawn" / "Απόσυρση πρότασης" (`6070d12`). Tests by agy (`d5fd47d`, `9465ca1`); put back by hand.

Scope row 184 (confirming an assumed size, spec 0057) needed the server's new sentence `BOX_SIZE_CONFIRMED_BY_RESTAURANT` and the job record line "Size confirmed" / "Επιβεβαίωση μεγέθους", on the branch `feat/confirm-assumed-size`, merged in on 1 December (`281cbdc`, `5e9c906`). The copy test fails with the sentence removed (checked by hand).

Scope row 182 (an admin finishes a picked up delivery for the rider, spec 0055) was built on the branch `feat/admin-finish-for-rider` and merged in on 1 December. When dispatch finishes a job for the rider, `JOB_FINISHED_BY_DISPATCH` (live and by push) posts one quiet notice per delivery, "Dispatch marked #<shortId> delivered." / "Ο συντονισμός σημείωσε την #<shortId> ως παραδομένη.", with "You're Offline." when set; it is cleared at logout and when a session ends, and steps queued on the phone before the finish show no refusal card (`7a7938d`, review fix `098ed23`, copies `8f5d381`). Tests by agy (`05a6a99`); put backs by hand. Seen on the emulator: one silent notice with the Offline line.

Scope row 183 (REJECTED leaves the admin menu, spec 0056) needed only the server's new sentence `ADMIN_REJECTED_REFUSED`, copied word for word on the branch `fix/admin-rejected-refused` and merged in on 1 December (`751c04b`, `096c3ba`). The existing copy test fails if it is missing (checked by hand).

Scope row 180 (the courier app's other copies are checked against the backend) was built on the branch `fix/other-copies-checked` and merged in on 26 November. The personal data check on address notes now folds and splits words exactly as the backend's does (every accent mark dropped with `\p{M}`, words as runs of letters in any alphabet with `\p{L}`); the React Native Babel preset rewrites both into plain ranges, so Hermes runs them. Before, the two disagreed on 133,603 code points outside Latin and Greek; now on none. What a rider sees: a name glued to a letter from another alphabet ("ømaria") no longer warns on the phone, and a name with an unusual accent mark now warns on the phone as it already did on the server. The offer push keys became an explicit list, `OFFER_PUSH_KEYS`, a copy of the backend's (`57ad95a`). `src/utilities/backendCopiesParity.test.ts` compares the personal data check, the complaint categories and the offer push keys with the backend's files under row 163's skip rules (tests by agy, `aea7b10`). Inside Jest both checks use the app's Unicode tables, so the test proves the same logic, not the server's own answer. Review fixes: honest comments, and the three backend copy checks share one helper module, `src/testing/backendCopies.ts`, with no assertion changed (`ad226ff`). The offer ended push's four keys stay unchecked until the backend names them. Reviewed by Fable.

Scope row 174 (the given names list is checked against the backend) is tests only, written by agy on the branch `test/given-names-checked` and merged in on 26 November. `src/utilities/addressNotes/givenNamesParity.test.ts` compares the app's `given-names.json` with the backend's, byte for byte and name by name, both ways, with row 163's rules: it skips with a warning only when the backend folder is absent, `REQUIRE_BACKEND=1` makes that a failure, and a missing file fails, naming it (`a41fbbb`, review follow up). Row 82's older byte check, which failed outright with no backend, moved into it. A failure names the fix: `node scripts/copyGivenNames.js`. No difference found; reviewed by Fable.

Scope row 172 (a single order left taken but not accepted is completed or given back) needed only the server's new sentences here, copied word for word on the branch `fix/claimed-single-swept` and merged in on 26 November: `ACCEPTED_ALONE_BY_SWEEP`, `ACCEPT_GIVEN_BACK` and its reasons (`enum.acceptGivenBackReason`), in English and Greek. Row 163's test compares them with the backend's.

Scope row 163 (every copied server sentence is checked against the backend) is tests only, written by agy on the branch `test/server-copies-checked` and merged in on 25 November. `src/localization/translationsParity.test.ts` loads the backend's `en.ts`, `el.ts` and `event-messages.ts` from the sibling folder and compares every server group, English and Greek, and both event code lists, both ways and word for word, so a copy that drifts from the backend fails the suite (`71238a2`, follow up `3114b58`). The three copies' headers name the test (`8641aa1`, `4a82ba8`). It compares with whatever the backend folder has checked out. With no backend folder beside the repo it skips with a warning; `REQUIRE_BACKEND=1` turns that into a failure; a backend with a file missing fails, naming it. 3552 pass; every put back repeated by hand; reviewed by Fable.

Scope row 164 (the rider sees a restaurant's edit to a held order), the courier app part, was built on the branch `feat/rider-sees-restaurant-edit` and merged in on 25 November, in the unattended run. The app reads the server's new `JOB_EDITED` live or by push, marks the job in memory only (nothing is stored or sent back), shows a notice on the ready channel ("Αλλαγή στην παραγγελία" / "Volos Test Kitchen: σημειώσεις, ώρες"; the live copy and the push of one edit once), reads the held jobs again, and the card shows one line under the notes: "Αλλαγή από το κατάστημα: σημειώσεις, ώρες" / "Restaurant changed: notes, times" (`5e4887d`). Logout clears the marks and those notices (`d3aa3ce`, Fable's review). Tests by agy (`61e1c15` and before, 3527 pass; seven put backs by hand), seen on the emulator for a notes only and a times only edit.

Scope row 161 (the partner edit's status check is a conditional write) needed only the server's new refusal here: `PARTNER_EDIT_CHANGED` is copied word for word in English and Greek (`d6b41c3`, merged in on 25 November), so the copy stays equal to the backend's. Riders never see it (it answers a restaurant's edit). Localization tests pass (76).

Scope row 160 (a restaurant's tip change is on the record), the courier app part, was built on the branch `feat/tip-change-event` and merged in on 25 November. `TIP_CHANGED_BY_RESTAURANT` is copied word for word in English and Greek, the Earnings timeline has the label "Tip changed" / "Άλλαξε το φιλοδώρημα" (`334fbda`), and the parity test counts 83 codes, moved by hand (`a306e62`). The server does not show this line to riders today (it is written before a rider holds the order), so the label only guards against the generic "Update". Suite: 3463 pass.

Scope rows 149 and 152 to 159, built in the unattended run of 24 November and merged in that night:
- **Answering on one phone silences the others (row 154) and a late offer push after its end does not ring (row 155).** `OFFER_ENDED` now carries the ended offer's `offeredAt` and a new reason, `ANSWERED`, which the server sends to every phone of a rider who accepted or declined. The phone keeps an ended offer's key in its answered offers list, so a `NEW_DELIVERY_OFFER` push of that very offer arriving late is dropped, while a new offer of the same delivery still rings; and an `OFFER_ENDED` now drops only the offer it names, never a newer one of the same delivery (`5c9d167`, review fix `8612b3a`; tests by agy, `69cad0b`, `945a6df`, a mechanical fix `d3e297d`).
- **A warning when location is off while Online (row 156).** When the location watch reports that the phone's location is switched off (or set so no fix can come), Home shows "Location off · Turn on" / "Τοποθεσία κλειστή · Άνοιγμα" until the next fix; the tap opens Android's location settings. Never shown Offline, and nothing about it leaves the phone. Google's own dialog no longer opens by itself, and the watch starts again on returning to the app and every 30 s while the warning is up. Seen on the emulator (`17ca96d`, review fix `3202e72`; tests by agy, `44e8c18`, a mechanical fix `c9deb56`).
- **The `Order` type for the other nullable fields (row 159).** The fields the server may leave null say so, the three pay figures included, `requiresDropoffSignature` is a boolean, and the order's items, free JSON on the server, are read only through `orderItemsOf`, which keeps named items and normalises their quantity, size and kind (`4926e3d`, review fix `7b20c5f`; tests by agy, `12bdd0c`, a mechanical fix `fb6f32a`).
- **The suite's worker exit warning (row 158).** Two test side leaks fixed: one test's teardown woke a still mounted hook, and eight test files made query clients without `gcTime`. The full suite ran twice with no "failed to exit" warning (`5477949`).
- **Server words (rows 149 and 152).** `ADD_ON_LEFT` is copied word for word, labelled "Added order taken off" / "Αφαιρέθηκε παραγγελία" on the Earnings timeline (`027b69f`, parity count `5be0759`), and the two partner edit refusals are copied (`8740b75`).
Each row was reviewed by Fable; the findings that held were fixed.

Scope row 146 (the job records when an add on joins it), the courier app part, was built on the branch `feat/add-on-joined-event` and merged in on 24 November. The backend now writes `ADD_ON_JOINED` on a job an accepted add on joined, with the rider's id, so it shows on that rider's Earnings timeline for the job; unknown to the app, it read "Update". It now reads "Another order added · System" / "Προστέθηκε παραγγελία · Σύστημα" (operator decision, 2026-11-24), and the code and its sentence are copied into the app's copies of the backend files, a check comparing them when the backend is beside it (`7591b30`; tests by agy, `60535a6`). Reviewed by Fable.

Scope row 142 (the `Order` type says what the server leaves out) was built on the branch `fix/order-type-honest` and merged in on 24 November. The server leaves the customer's name, the business name, the items, the customer's notes and the two drop off notes out of offers and ended jobs, so `Order` now marks them optional (with `| null` where the server can send null), and the type checker tells the next screen that reads them. Every reader already coped; the job card's name line is now drawn only when there is a name. Nothing changes for a rider (`bb70285`, review fix `9b5dbf4`; tests by agy, `1e2f7e3`). Reviewed by Fable; the findings that held were fixed.

Scope row 136 (one hold logic for SOS and the offer buttons) was built on the branch `chore/one-hold-hook` and merged in on 23 November. The SOS button and the offer's Accept and Decline now share one hold logic, `useHoldTimer`: the timer decides, the fill or ring shows progress, a release before the time does nothing, and leaving the screen mid hold never fires. Nothing changes for a rider; the existing SOS and offer tests pass unchanged (`d7e1016`, `50489f1`). Reviewed by Fable.

Scope row 138 (job actions behind one button beside the address) was built on the branch `feat/job-actions-button` and merged in on 23 November, from the operator's notes. The job card's footer keeps only the swipe and its notices; the small actions (Έφτασα, Επιστροφή, leaving a late restaurant, calling dispatch, Chat, the removal request, the split, a wrong product, Report a problem) sit behind one round ⋯ button at the right of the current stop's address, which opens a sheet with one full width button per action, under the same rules as before (`useJobActions`, `JobActionsButton`). Έφτασα is offered only at the restaurant, where the arrival starts the paid wait; at the customer the Delivered swipe records it. The button shows a dot while the hand back, leaving a late restaurant or leaving an unsplit order is open, or the chat has something unread, and a screen reader hears which. Every `Button` now has the button role (`8bdcf2e`, fixes `1c864e4`, including a bug the tests found: Leave did not appear by itself when its time came; tests by a Fable subagent while agy was out of quota, `05278cd`, `da1aee9`). Reviewed by Fable; the findings that held were fixed.

Scope row 137 (the screenshot tour's leftovers) was built on the branch `fix/tour-leftovers` and merged in on 23 November, with its backend half. "How offers and pay work" and its "What changed" list are read in the app's language: the app sends `lang` with both requests and keeps the language in their query keys, so switching it in Settings fetches the Greek or English text again. The items sheet words an item's size ("Μικρό", "Small") in any letter case and shows nothing for a size it does not know, instead of the raw "SMALL". A time under an hour says "λ." in Greek ("48 λ."), on the hours pill and in Earnings. The side menu's Support entry, which never did anything, is gone (operator's choice) (`800bed8`, `9d3b575`, `e4ee090`; tests by a Fable subagent while agy was out of quota, `bf08f10`). Reviewed by Fable; its one minor (sizes in any case) was fixed.

Scope rows 134 (Home header and button text fit) and 135 (offer answers held, not swiped) were built on the branches `fix/home-header-button-text` and `feat/offer-answers-held` (row 135 on top of row 134) from the operator's notes on the screenshot tour, and merged in on 23 November. Row 134: the top of Home says less. The connection dot has no words (a hollow ring unless live; a screen reader still names its state), the status word sits centred under the white frame and still opens the menu, the shift's hours pill sits in the top row without the word "online", and SOS is a round siren with no word, still held 3 s. The avatar button tells a screen reader "Menu, Online" (or Last call, Offline). Button and screen titles no longer run off their edge or under the back arrow in Greek, the job's swipe words are centred on the whole button and move ahead of the knob, a standard swipe's second line fits one line, the Last call word is dark on its yellow, and the job's links sit two per row, centred (`bb46658`, `1641970`, `3d79042`, `d77f6e6`, review fixes `7520955`, `0a95f56`; tests by agy, `beb4ea1`, `2d79cc3`). Row 135: an offer is answered with two held buttons pinned below the card instead of a swipe: Decline on the left, red with a white X and its word, held 1 s; Accept on the right, green with a white tick and its word, about two thirds of the row, held 0.2 s. A lighter fill shows the hold, the phone buzzes once when it fires, a shorter press does nothing, and a screen reader's double tap answers at once. The old Decline button (`ButtonOrder`) and the "Slide to ..." texts are gone (`e38e5a7`, `4a32bd2`, `90dbf98`; tests by agy, `7d21f3c`). This replaces spec 0018 AC-9 and spec 0019 AC-5 by the operator's decision. Both rows reviewed by Fable; the findings that held were fixed, and the operator kept the dot's look and the Accept with no pause. A follow up on the branch `fix/last-call-tag-word`: the Last call tag under the frame says "Τελευταία", on one line, from its own key; buttons and dialogs keep "Τελευταία παραγγελία" (`4f3b292`; test by agy, `138dbb4`).

Scope row 131 (a Decline from the alert that fails is then accepted by the phone) was built on the branch `fix/alert-decline-not-accepted` and merged in on 23 November. A rider on auto accept who taps Decline on the ringing alert, when that decline cannot be sent (no signal), no longer finds the order accepted by the app a moment later: the phone remembers the failed decline (kept on the phone only, cleared at logout and when a session ends) and shows the offer as a card for the rider to answer by hand. Auto accept now waits until that list is read from the phone's storage, which takes milliseconds. A failed Accept from the alert is unchanged: the app takes the order, as asked (`fa61239`, review nits `2a424b7`; tests by agy, `d8d5d8c`). Reviewed by Fable; the findings that held were fixed or accepted on purpose.

Scope row 130 (a single order that auto accept could not take stays hidden) was built on the branch `fix/auto-accept-single-hidden` and merged in on 23 November. With auto accept on, when the phone's own accept of a single order fails (no signal, a dispatch stop, any refusal but "offer ended"), the order is shown as a card for the rider to accept or decline by hand, with its countdown, instead of staying hidden until it ended. The phone still tries only once, an ended offer is still dropped, and both lists are fetched again so an accept that timed out after the server took it shows as the job (`1db6257`, review fixes `8755551`; tests by agy, `a957b40`, `17b6af5`). Reviewed by Fable; the findings that held were fixed, and whether a handed back card should ring again is left to the co-op.

Scope row 128 (auto accept takes stacked pairs, GA) was built on the branch `feat/auto-accept-pairs` and merged in on 23 November, on the operator's decision. With auto accept on, a pair is taken with one call once both orders are on the phone, with no ring and no card, and the notice says "Two orders accepted automatically" with the restaurants. Half a pair asks the server for the other order at once. A pair the phone cannot take (the accept fails, only one order could be claimed, the rider already holds a job, or another offer was taken in the same pass) is shown as a card for the rider to answer by hand, never hidden. Add ons are still never taken by the phone (`fb375a4`, review fixes `17e8afc`; tests by agy, `5836ad3`). Reviewed by Fable and by agy; the findings that held were fixed.

Scope row 1 (rotate the leaked keys), the mobile part that needs no new key, was built on the branch `chore/maps-key-local` and merged in on 23 November. The Google Maps key is no longer written in `AndroidManifest.xml`, which our public fork publishes: the manifest takes `${mapsApiKey}`, and the build fills it from `MAPS_API_KEY` in the untracked `android/local.properties` or the environment. A debug build without a key warns (the map will not work); a release build without one stops. Swapping in the co-op's own key is now a local change with no commit; `google-services.json` waits for the co-op's own Firebase project (`19b41e5`, review fixes `56ae8e5`; guard test by agy, `308f5f8`). Reviewed by Fable; the findings that held were fixed. The old key stays in git history until upstream revokes it.

Scope rows 47 (Greek interface, spec 0054, Beta), 84 (Settings trimmed to six), 124 (Greek interface loose ends) and 125 (the home map runs out of memory) were built on the branch `feat/settings-six` (row 124 on `fix/greek-loose-ends` and row 125 on `fix/map-marker-memory`, both merged into it) and tested, and merged in on 23 November after an emulator check (two 45 minute runs on the home map, one job and a two order stack: no OutOfMemoryError, the Java heap level). Row 47: the app is in Greek on a new install, with English in Settings → Language; the choice is kept on the phone (never cleared at logout) and sent to the server (`PUT courier/v1/courier/language`) when chosen and after every login. A Greek file matches every English key, plurals work on Android's JavaScript engine ("1 είδος", "2 είδη"), money, distances (one helper, the language's decimal mark) and times follow the language, notifications are worded on the phone in its language, refusals are worded from the server's code and values (a copy of the server's templates), and chat presets and removal reasons show in the rider's language. Live check fixes: the status word under the avatar and the menu's status switch fit in Greek, leave wait and hand back refusals show whole instead of cut after two lines, and Greek headings in capitals drop their accents ("ΤΟ ΦΑΓΗΤΟ"). A hard coded text check (`yarn lint:i18n`) counts 0. Row 84: Settings holds six things: Language, Navigation app, Offer sound and volume (the Play button and the app's own ring use the sound chosen for New offers, which needs a native rebuild), Auto accept (moved from the side menu), Emergency contact, and "Is my phone ready to ring?", which names each problem it finds (notifications off, offer alerts blocked, full screen alerts denied, silent or Do Not Disturb, battery saving) and opens the phone setting that fixes it. Change password, Changes by the co-op and Licences moved to a new Account screen in the side menu, and upstream's dead setting screens were deleted. Row 124: Android's own dialog buttons are in sentence case instead of accented Greek capitals ("ΑΠΟΧΏΡΗΣΗ"), a theme change that needs a native rebuild. Row 125: the app died with an `OutOfMemoryError` after about 25 minutes on the home map because its pins kept redrawing; every pin now redraws for 1 s after it appears or changes its look, and stops while the app is in the background. Commits: row 47 `cfc6f44` to `b4f9ef4` and `549facb` to `b0d7a29`, row 84 `3524dcd` to `f2f9437`, row 124 `728abd1`, `53c4fd1`, row 125 `5cc0a76`, `acdb8b7`; tests by agy, `6e2e599`, `9e437c9`, `bc2092f` (the typecheck baseline down to 1). Reviewed by Fable (rows 47 and 84) and a fresh Opus session (rows 124 and 125); the findings that held were fixed. The Greek waits for a Greek speaking member's check before go live (scope row 127).

Scope row 81 (mid job add on offers, spec 0048, GA) was built on the branch `feat/add-on-offers` and merged in on 22 November. When the co-op switches add ons on (they are off by default), a rider on a job can be offered one more order on the way: the card shows the km and minutes it adds and the stops in order, Decline leaves the job as it was, auto accept never takes one, and each add on is paid its own full fee. The co-op chooses the moment an add on may come (before the first pickup, any time before the first drop off, or only at the same restaurant), and while the rider carries food the offer arrives calmly, with an alert that never rings insistently and twice the time to answer (`97b4ab3`, `cef6fbd`, Fable review fixes `d9728ca` to `b6e3a9e`, agy review fix `8a8d7b0`; tests by agy, `633c7cb`, `a8d94fb`, `44b718c`). Reviewed by Fable and by agy; every finding was ruled and the ones that held were fixed.

Scope row 80 (stacked orders, spec 0048, GA) was built on the branch `feat/stacked-orders` and merged in on 22 November. When the co-op switches stacking on (it is off by default), two orders offered together show as one card with both pickups and both drop offs numbered on the map and listed in order, and the rider takes or declines the pair with one answer; each order is paid its own full fee. Auto accept never takes a pair, and a pair's alert opens the app on the card rather than offering Accept from the lock screen. A stacked job is one stop card for the next stop with the numbered stop list above it; an offer's list names only the drop off area, never a street, and a refused answer shows the server's sentence and brings both orders back (`17fd754`, `eed681b`, Fable review fixes `d9267a3` to `a8e0bb5`, agy review fixes `8cb9762`, `cae6de2`; tests by agy, `480cd58`, `4d84c37`, `3359650`). Reviewed by Fable and by agy; every finding was ruled and the ones that held were fixed.

Scope row 82 (courier notes on addresses, spec 0053, Beta) was built on the branch `feat/address-notes` and merged in on 22 November. The job card's notes sheet shows colleagues' notes about the place, without an author, with an upvote and its count and a flag, and the rider's own with edit and delete; "Add a note about this place" checks the text for a phone, an email or a first name (the same rule and name list as the server) and asks Edit or Save anyway before sending. A rules notice opens the first time and from "How notes work", with the co-op's retention period; a failed action says what happened (the note or the job is gone, the server failed, no connection) and reads the jobs again, and upvote and flag wait for the last tap to finish (`8f61cd0`, `d9106f5`, review fixes `5841c67` to `12afc0d`; tests by agy, `4f5c4b5`, `98d390f`).

The cross family review (agy, `/crosscheck review`) that rows 79, 10 and 11 owed was given on 22 November, and its fixes, built on the branch `fix/agy-owed-reviews`, were merged in the same day. Row 11: while a split request is open, the ordinary Leave no longer shows beside the split's own (the server refused it then), since `canLeaveWait` now says no (`c5712c8`); Request split pads its bottom by the Android inset, so "Send to dispatch" no longer sits under the navigation bar (`6d63c53`); leaving a split takes the job off home at once and reads offers and both earnings queries again, as the ordinary Leave does (`45aa2ef`). Row 10: the full screen offer alert and its stored copy say "Leg 1 of 2" for one leg of a bigger order, in the offer card's place and words, and nothing for a single delivery (`6b5abab`). Row 79 needed no mobile change (tests by agy, `6c234dc`).

Scope row 83 (complaints both ways with no ratings, spec 0052, Beta) was built on the branch `feat/complaints` and merged in on 22 November. A job's Delivery details in Earnings gains "Make a complaint": the rider picks the restaurant or the customer, a category and a few lines, and may attach one photo from the gallery through Android's system Photo Picker (no storage permission, no camera; a file over 5 MB is refused before sending, and the picker's copies are deleted from the phone afterwards). A new Complaints screen in the menu (no dot, count or badge) lists the complaints the rider filed and the ones about them, with the full text, a single reply box for a complaint about them (a stored reply shows at once and says "Reply sent") and the outcome; a complaint about the rider arrives as a quiet push, shown Online or not, which opens Complaints and is cleared there, at logout and at a session end. New package `react-native-image-picker` 7.2.3 (`ebf9b26` to `737921c`, review fixes `b2872d7` to `12722d8`; tests by agy, `607e921`, `a9ad73e`). The iOS `Podfile.lock` is not updated yet.

Scope row 11 (split at pickup, spec 0047, GA) was built on the branch `feat/split-at-pickup` and merged in on 21 November. At the restaurant the job footer offers "Doesn't fit one box": a screen to pick 2 to 4 boxes and a size each (box 1 is the rider's) and send it to dispatch, online only. While dispatch answers, the card counts the wait and says when Leave comes, the ordinary wait clock steps aside and the Picked up swipe waits; past the co-op's limit Leave appears and asks first. The times are put on the phone's clock as soon as the request is sent. Dispatch's answer arrives by live connection or push and is told once, with its own notification channel and the phone's sound, as removal answers are; the card then says the size the rider keeps, or dispatch's sentence. The notices are cleared at logout and session end (`5d95891`, `28395f8`, review fixes `1766811`; tests by a Fable subagent while agy was out of quota, `eb2f262`, `cae626d`). Owes a cross family review (`/crosscheck review`) once agy is back.

Scope row 10 (multi leg orders, spec 0046, GA) was built on the branch `feat/multi-leg-orders` and merged in on 21 November. The offer card and the job card say "Leg 1 of 2" when an order goes as several deliveries, the job card at every step, so the rider knows at the door that a colleague brings the rest (`e60b6d2`, `95f453d`; tests by a Fable subagent while agy was out of quota, `cfea694`). Owes a cross family review once agy is back.

Scope row 76 (monthly statements, spec 0050, Beta) was built on the branch `feat/monthly-statements` and merged in on 21 November. Earnings gains Statements: each finished month since the rider joined, as PDF or CSV, opened in the phone's own viewer through `react-native-blob-util` 0.19.11 (the app needs a native rebuild). Pulling Earnings refreshes the months; a failed download deletes what it saved, and logout and a session end delete every statement file in the cache. Four permissions the library declares and the app does not need are removed from the merged manifest. "Changes by the co-op" words an admin's download of the rider's statement (`1e50393`, review fixes `d49654e`; tests by a Fable subagent while agy was out of quota, `bcd0f00`, `0a23edf`). The iOS `Podfile.lock` is not updated yet.

Scope row 108 (rider account upkeep, spec 0051, Beta) was built on the branch `feat/rider-account-upkeep` and merged in on 21 November. A session the co-op ended (a deactivated account, or a changed password or login email) shows a full screen card with the reason instead of a generic alert, from a refused renewal or a refused live connection. Settings gains Change password (fresh tokens, the live connection reopened, a request in flight retried with the new token) and "Changes by the co-op" (the rider's account record, never saved on the phone). The emergency contact screen, which saved nothing before, reads and saves a name and phone on the server, and only after it loaded (`5c287c8`, review fixes `0618602`; tests by a Fable subagent while agy was out of quota, `d2359bb`, `7df23ba`).

Scope row 79 (shift priority in dispatch, spec 0049, GA) was built on the branch `feat/shift-priority` and merged in on 21 November. The Shifts screen shows "Recorded on your shifts" when the server sends the rider's own Offline records of the last 7 days: the server's sentence (time, shift, cause) and "This changes nothing about your offers or pay." Why you got this says "You were on a booked shift" when the shift factor counted (`1111bb1`; tests by a Fable subagent while agy was out of quota, `f470b95`). Owes a cross family review once agy is back.

Scope row 14 (why this offer, for couriers, spec 0045, Beta) was built on the branch `feat/why-this-offer` and merged in on 21 November. A job's page in Earnings has a "Why you got this" card under the pay breakdown, worded from the server's `whyYou`: for the fairness matcher the road time (marked estimated when no route was worked out), the rider's pay per hour today or that the co-op average or equal counted, the waiting, and the co-op's weights, each line only for a factor that counted; for Nearest the distance or the road time; one sentence for Seniority and for Dispatch; a fallback for an old job; a link to How offers and pay work. Known open: when the matcher could not read the day's figures, the card says "Waited under a minute" (decision 14.5) (`4984fdd`, review fixes `c666157`; tests by a Fable subagent while agy was out of quota, `c29fbf1`, `ac89607`).

Scope row 9 (the box model, spec 0043, GA) was built on the branch `feat/box-model` and merged in on 21 November. The offer card and the job card at the restaurant say "Small order", "Medium order" or "Large order", so a rider knows what they will carry before accepting; no box gauge anywhere. A job's timeline words an admin's confirmed override as "Given to you past a full box" (`b3ea1a1`; tests by agy `b7f00f6`, which also pinned the clock in two Earnings suites that failed once the date passed 20 November). Known open: the full screen offer alert does not show the size yet (decision 9.8).

Scope row 120 (a break under a minute) was built on the branch `fix/break-under-a-minute` and merged in on 20 November. In Time worked, a break shorter than a minute used to read "Break 01:35 to 01:35", which looks like a mistake. It now reads "Break at 01:35, under a minute" (new key `time_worked_break_under_a_minute`); it is never hidden, and breaks of a minute or more read as before. Seen on the emulator. Reviewed by Fable (approve with nits); tests by agy, each important one shown to fail with its bug put back, including a 59 second break. Commits `b2d88ed` to `8fdda58`; decision 75.43. With it the suite is at **2081 passing tests**.

Scope row 75 (earnings and one merged history, spec 0042) was built on the branch `feat/earnings-history` and merged in on 20 November. Four screens become one. Earnings opens on today with a Day | Week switch and the period between arrows; tapping the period opens a month calendar (Monday first, a dot on each day with work, days after today and before the 2 month reach greyed). Under it: the figures card (money, drop offs, time worked, € per hour worked, € per hour on a job, € per paid km, the typical pickup wait), row 36's co-op card, then each shift that touched the day with its job rows (accept time, restaurant → area, km, minutes, money, a label when not delivered), "Continues from" for a shift that began the day before, and jobs in no recorded shift under their own heading. The first reachable day says "For older work, ask the co-op." Tapping a job opens its detail: the pay breakdown, the rider's own job lines, the timeline (You, Restaurant, Dispatch, System, with the day shown when it changes) and Ask for a review. History leaves the side menu, and the old day and delivery screens are gone. Every day and clock time is the co-op's (Europe/Athens), whatever the phone's time zone. A month or job already opened stays on the phone for 24 hours: with no signal it shows with "No connection. As of 11:46.", or "Could not refresh. As of …" when the server refused, at once rather than after the retries; a job never opened says it needs a connection instead of "Delivery not found" (review fix). Pull to refresh always answers the rider's pull, a delivery status message refreshes Earnings, and a screen left on today moves to the new today after midnight. How offers and pay work gains "How your earnings figures are counted". Seen on the emulator. Reviewed by Fable (changes requested: two majors, both fixed, then every accepted minor); tests by agy, each important one shown to fail with its bug put back. Commits `b46f88b` to `7f52b3d`; decisions 75.37, 75.38 and 75.43 to 75.46. With it the suite is at **2073 passing tests**.

Scope row 36 (paid and unpaid time per shift, spec 0040) was built on the branch `feat/time-worked` and merged in on 20 November. While a shift is open, the home map shows one quiet line under the status, "3 min online · €10.28 · €107.90/h", from the server's snapshot (`time-worked/current`) with the minutes added on the phone between reads; it reads again after a real fetch of the rider or their jobs, when the app or the home map comes back to the front, and every 5 minutes, and never on a cached update such as a location fix (review fix). On a break it reads "On break 24 min" until the co-op's break limit ends the shift. Earnings gains a Time worked section: the last 7 days by day, each shift with its start and end, breaks, the split into job time, paid waiting and unpaid time, its money and € per hour, the records behind it, and "Earlier" for the 7 days before; days and clock times are the co-op's (Europe/Athens), and the section stays open across re-renders (review fixes). A Co-op this week card shows this and last week's co-op totals, or only a sentence when fewer than 3 riders worked. How offers and pay work says how time worked is counted and that admins can see it. Commits `91877db` to `086d9ff`; decisions 36.43 and 36.48.

Scope row 17 (the courier app locked to the co-op instance, spec 0039) was built on the branch `feat/coop-instance-login` and merged in on 19 November. The app has one server, the co-op's, fixed by the build's `API_URL`: a fresh install opens straight on the new Login screen, and every instance screen (the intro carousel, the registry browser, the typed instance link, the organization switch) is gone with its code and strings. A phone updated from an instance build that had saved another server forgets that server's login, deliveries, waiting job steps, SOS positions and notes before anything is drawn, with no request and no alert; the same server keeps everything. Login has Forgot password: the rider gets a 6 digit code by email, types it with a new password and is logged in. After a login, a Permissions screen asks for location and notifications, once. Going Online needs precise location (decision 17.22, after the review): refused, the rider stays Offline and is told why, "Approximate" asks for Precise, and coming back to the app Online with no job and no location sets the rider Offline. Back from Login now leaves the app. Seen on the emulator; reviewed by Fable, every finding ruled; tests by agy, each important one shown to fail with its bug put back. Still to check outside the emulator: a release build without an https address (AC-4) and the keyboard on a real Android 15 phone (AC-17). With it the suite is at **1988 passing tests**; the typecheck ratchet is unchanged.

Scope row 30 (Platform Work Directive readiness, spec 0038, GA) was built on the branch `feat/platform-work-directive` and merged in on 19 November. Earnings opens with a link to "How offers and pay work": how an offer reaches you, how your pay is worked out, what a person decides and never the app, what the app records about you, ask for a review, and what changed, all with today's numbers from the server, and a line saying when they may be out of date. A rider can ask for a review from a delivered order's pay breakdown or from the page; Send says it went and by when a representative answers, and a second request on the same delivery gets the app's own sentence. The page lists the rider's requests with their due dates, "Overdue", the answer and any correction, and an open one can be withdrawn. An answer the rider has not opened is marked "New answer" on the page and on the Earnings link; that mark lives only on the phone, and Earnings asks for the list again whenever it comes back into view. An answer's push shows "Your review request has an answer" on the chat's quiet channel and opens the page (not seen on the dev instance, where push is off). A review correction shows as "Review correction" in the day and in the breakdown, in its own currency. When the server refuses a position because the rider is Offline with no job, the location watch stops quietly and the rider is loaded again. Logging out and an expired session both clear the review marks and the notice. Reviewed by Fable and by agy; the findings that held were fixed, including an SOS location test that could not fail, and agy's tests for them bite. Seen on the emulator. Decisions 30.10 and 30.11. With it the suite is at **1903 passing tests**; the typecheck ratchet is unchanged.

Scope row 116 (logging out leaves a blank screen) was built on the branch `fix/logout-blank-screen` and merged in on 18 November. Logging out from the side menu used to crash to a blank screen until the app was relaunched, because the menu read the rider's name after logout had already cleared the rider. It now greets with a plain "Hi!" for that moment, so logout lands on the intro screens and logging back in works without a relaunch. Seen on the emulator. Reviewed by Fable. With it the suite is at **1820 passing tests**.

Scope row 114 (typing a note or a report is not hidden by the keyboard) was built on the branch `fix/keyboard-padding` and merged in on 18 November. The app draws edge to edge on Android 15, so Android no longer shrinks the screen for the keyboard, and a text box that only made room for it on iPhone ended up underneath. Report Issue, Request removal, Report a product, the Welcome login form and Choose instance now make room on Android too, the same fix Chat got. Seen on the emulator for four of the five (Choose instance needs a registry). Reviewed by Fable. Decision 114.1. With it the suite is at **1817 passing tests**.

Scope row 112 (honest labels for jobs the rider did not deliver) was built on the branch `fix/honest-job-labels` and merged in on 18 November. A wait, a removal, a return trip, a cancelled or a reassigned job never says "Delivered" in its detail: it says "Paid on", and a cancelled or reassigned job's first line says so. A day or week that paid money with no drop off says "Paid for other work, no deliveries" on the summary, its day rows and the day screen, with the pay and tips line. Reviewed by Fable. Decision 112.1. With it the suite is at **1810 passing tests**.

Scope row 111 (chat between dispatch, riders and restaurants, spec 0034) was built on the branch `feat/chat` and merged in on 18 November. The side menu and a job's card open Chat, the rider's one thread with dispatch, which shows "Dispatch", "read" under the rider's own messages once dispatch opened them, and the co-op's quick replies for the road. A message dispatch writes arrives live, or by a quiet notice on its own `messages` channel when the app is away or another screen is in front, never while the rider is Offline; tapping it opens Chat. A message not sent stays, even after leaving the screen, with "Not sent, tap to retry", and one refused for an order the rider no longer holds can be sent without it. What the rider has seen is worked out on the phone; the server never learns it. Reviewed by Fable; every finding ruled and fixed with tests. Decisions 111.12, 111.13 and 111.15. With it the suite is at **1783 passing tests**; typecheck matches its baseline.

Scope row 24 (a rider asks dispatch to come off an order, spec 0035) was built on the branch `feat/removal-requests` and merged in on 10 November. Once the free hand back is over, a job shows Request removal. The rider picks a reason, seeing first whether it is Paid or Not paid, adds a note where one is needed, and sends. While dispatch decides, the job says so and offers Withdraw, and the rider keeps working the order. A refusal shows on the job with dispatch's sentence. An answer arrives over the live connection, as a notice on Home that stays until tapped and as a system notification, and logging out clears both. The earnings screens list a removal and a return trip as their own lines. The reasons are loaded fresh each time the screen opens, because each one says whether it pays. Decisions 24.22 to 24.27 and 24.50 to 24.54.

Scope row 90 (the Dispatch board, spec 0034) was built on the branch `feat/dispatch-board` and merged in on 9 November. The Online notices now tell riders that dispatch can see where they are while working, only to give out jobs, and that no history is kept.

Scope row 23 (restaurant delay pay and leaving a late order, spec 0033) was built on the branch `feat/wait-pay` and merged in on 9 November, behind `waitPayEnabled`, off by default. At the restaurant the job card shows "Waiting 6:12", counting up each second, and when the wait will start earning ("paid from 12:15"), counting from the tap while there is no signal. Leave appears once the time the server gave has come, asks first, is online only, and turns the swipe off while it is sent. Report Issue offers "Marked Ready But Not Ready" once the restaurant has marked the food ready. Earnings show a Waiting row, a delivered order's detail shows its waiting amount, and a left order's detail no longer reads as a delivery.


## Added

### Report a product at the door (row 15, spec 0032)
- At the customer's door the footer offers Report a product: wrong or missing, the item or something else, and a note. It says when it is sent.
- 1525 tests pass; put backs by hand. Reviewed by Fable. Seen on the emulator, the report stored and its note kept off the event.

### Ready signals on the job card (row 21, spec 0023): `62523f8` to `8a3bb33`
- The job card shows "Preparing, ~8 min" or "Ready" until pickup, and a notice says when the restaurant delays or marks the food ready. The time is corrected for the phone's clock.
- A live message and a push for the same change post one notice (agy's cross family review found the race).
- The shared `escapeHtml` is used by both the offer alert and the ready notice.
- Tests by a fresh Claude subagent, then agy; 1501 pass; put backs by hand. Reviewed by Fable and agy.

### Drinks and sides first on the pickup checklist (row 103, spec 0028): `ea395c7` to `ce12144`
- The items line reads "3 items · 2 drinks, 1 side". The sheet lists drinks, then sides, then the rest, with a
  small Drink or Side pill, and ticks stay with their item. An order with no marks looks as before, and the
  swipe never waits on the checklist.
- Tests by a fresh Claude subagent while agy was out of quota: 1433 pass; put back by hand. Reviewed by Fable.
  Seen on the emulator with a marked order.

### Shifts: book, drop, swap, and a banner on home (row 78, spec 0027): `e76fbc8` to `5cc4115`
- **The switch.** With the co-op's Shifts switch on, the side menu has Shifts.
- **The Shifts screen.** Your shifts, with Drop (asks first), Offer swap and Withdraw swap. The next 14 days,
  with Book, Take swap or Full, and the places left.
- **The banner.** Home's top says "ON SHIFT until 23:00" or "FREE (no shift)" and redraws itself at the next
  start or end.
- **The reminder.** The phone schedules a local reminder 30 minutes before each shift, and cancels it when the
  shift is dropped or swapped away, when Shifts go off, and at logout.
- Every time shown is the server's Athens text; the schedule is kept on the phone for a restart with no signal.
- Tests by a fresh Claude subagent while agy was out of quota: 1405 pass; put back by hand. Reviewed by Fable
  (fixes in `babd27e`). Seen on the emulator: the banner, booking (its reminder scheduled) and dropping (the
  reminder cancelled).

### Every notification shows a restaurant's name as typed (row 105): `042f347`, `6d7197f`
On Android the notification library reads a title and body as HTML, so a restaurant named `<b>Bold</b> & Co`
lost its tags (row 100 found it on the offer alert). The cancelled job notice and the auto accept notice now
escape the name through one helper (`notificationText`, Android only). Tests by a fresh Claude subagent, with a
scan that fails if a notice carrying a restaurant's name is posted unescaped; reviewed by Fable (approve with
nits); both notices seen on the emulator.

### Screen titles clear of the status bar (row 104): `20cbebf` to the Report Issue fix
22 screens wrapped their content in React Native's own SafeAreaView, which keeps clear of the system bars only
on iOS, so on Android their titles and back buttons sat under the status bar. One `ScreenSafeArea` wrapper
(react-native-safe-area-context) now pads the top on Android and keeps iOS exactly as it was. Tests by a fresh
Claude subagent (`aaa4ac8`, including a guard that no file goes back to React Native's SafeAreaView); reviewed
by Fable (approve with nits). Seen on the emulator on 12 screens.

### The offer alert shows what the card shows (row 100): `bd9f219` to `4d2e58a`
No native rebuild needed. Needs the backend's row 100.
- **Same figures, same order, same words.** The alert and the full screen offer read "1.8 km to the
  restaurant · 1.0 km to the customer", "About 6 min", then "R73 Kitchen to Volos", from the card's own
  formatter. With routing down they show the money and the place, as the card does; the quote's single km
  is never shown.
- **Readable on the lock screen.** The expanded notification shows one line per row (big text style). On
  Android notifee reads the text as HTML, so the lines are escaped: a restaurant's name can never add
  markup to a rider's lock screen.
- Tests by a fresh Claude subagent while agy was out of quota; put back by hand. Reviewed by Fable
  (changes requested, fixed in `c1522f0` and `4d2e58a`). Verified on the emulator.

### SOS: hold 3 s to call 112 and alert the co-op (row 73, spec 0022): `53772f5` to `6ec125e`
No native rebuild needed. Needs the backend's row 73.
- **The pill.** A red SOS pill sits at the top of Home whenever the rider is online or holds a job.
  A 3 s hold (a ring fills; letting go earlier does nothing) opens the dialer with 112 typed (Android
  lets no app call an emergency number itself) and the SOS screen under it.
- **The co-op is told, even with no signal.** The SOS is written to the phone first and sent from
  there: the start, then positions every 5 s (also with the dialer or another app in front, under a
  standing "SOS active" notification), then the rider's "I'm safe" or "False alarm". Each keeps its
  true time. A hold after an "I'm safe" that is still waiting for signal starts a new SOS, sent after
  the first one ends.
- **Back and restart.** Home shows a red "SOS active" banner in place of the pill; a force stop or a
  new login reopens the SOS screen and resumes sharing (asking the server again every 15 s if it
  cannot be reached at launch). Logging out asks first and keeps anything not yet sent.
- **No job during an SOS.** Accept answers "You can't take a job during an SOS. Tap I'm safe first.",
  and auto accept skips offers, so the offer simply expires.
- **Value 5.** Positions go to the SOS only, sharing stops the moment it ends, and dispatch gets no
  finer location than the rider's ordinary mode gives it.
- Tests by agy (`e5268fa`, `b3658ac`) and, while agy was out of quota, by a fresh Claude subagent
  (`6ec125e`): 1201 pass; put back by hand each round. Reviewed by Fable (changes requested, its
  major fixed in `6ba2272`). Verified live on the emulator.

### Real earnings, down to each delivery — `2da05fd`
- The Earnings screen used to show hard-coded test data. It now reads the backend's
  courier earnings endpoints.
- A courier can tap a day to see its deliveries, then tap a delivery for its breakdown:
  address, pickup business, piece-rate pay, tips, drop-off time, and a selectable delivery
  id to quote when asking about pay.
- **Pay and tips are always shown separately**, so a good week for tips can't hide a bad
  rate.
- The currency comes from the API, not a hard-coded `'USD'`. The device timezone is sent
  with every request, so day boundaries match the courier's own day.
- The "All" tab is labelled "Last 12 months", because the API caps requests at 366 days.
- Day rows were redesigned as cards showing Today, Yesterday or the weekday, plus the date,
  the delivery count and the amount.
- Drawer navigation types were made composite, which also fixed 17 existing type errors.

### Images
- `hasImageUri` and a `RemoteImage` component render an equal-sized placeholder when an
  instance has no logo. This silences the "source.uri should not be an empty string"
  warning that covered the bottom of every dev screen. `74b0300`

### Live connection to the instance, with a dot on Home (row 57) — `e5bfb09`, `d87b245`, `aab453e`
- The app joined the default Socket.IO namespace, which has no login and is never sent an
  offer. It now joins `/couriers`, so offers and status changes reach the phone live.
- One `LiveConnection` (`src/services/liveConnection.ts`) owns the socket. It reconnects
  after a drop or when the app comes back to the foreground, closes on logout and when the
  rider is Offline with no job, and refetches offers and jobs on every connect and on
  `DELIVERY_STATUS_UPDATED`.
- A dot under the Home header says "Connected", "Connecting…", "No connection, retrying" or
  "Not connected". When the server refuses the login it says "Not connected, reopen the app
  to retry" instead of claiming it is retrying.
- Tests by agy: 48 at first, then the refused state and the connection life cycle.
  `316e807`, `917c1a8`

### Offers follow the server's deadline (row 61) — `ec79791`, `9389518`, `d6e56ad`, `77cdece`
This is the courier app half of offer expiry. It was built on the branch `feat/offer-expiry`
and merged on 26 October, together with the backend and adminweb halves of the same row.
- Each offer's countdown runs to the deadline the server set (`offerExpiresAt`), moved onto
  the phone's clock with the `serverNow` sent alongside the list, so a phone clock that is
  wrong does not move it (`src/utilities/offerClock.ts`). The phone reads its own clock on
  both sides of the request and uses the midpoint.
- At zero the phone sends nothing for the rider. It fetches the list once, 4 s after the
  deadline, and the server decides what happened. An offer already that late the first time
  the phone sees it gets the same single check at once.
- A rider on auto accept has each offer accepted as soon as it arrives, once per offer. The
  fixed auto accept timer is gone.
- With expiry off there is no countdown bar. The offer reads "Waiting X min" ("Waiting less
  than 1 min" at first) and alerts the rider again every 30 s, with a longer vibration after
  2 min, through a notification on its own `offer_reminders` channel. The reminder leaves
  the tray when its offer goes.
- When the server ends an offer (socket `OFFER_ENDED`), the offer leaves the screen at once
  and the list is fetched again. Accepting or declining an offer that has already ended gets
  a 409 with the code `OFFER_HAS_ENDED`: the offer is dropped, the rider sees "This offer has
  ended", and nothing is retried.
- An Offline rider's screen holds no offers, and going Offline empties the cached list, so
  going Online again shows only what a fresh fetch returns.
- Logging out sets the rider Offline first, waiting at most 3 s; if that call fails, logout
  carries on. So the next login starts Offline.
- After the review (both reviews on 2026-10-26): the midpoint clock, the words under a
  minute, the late offer check, the 3 s logout timeout, ended offers leaving the cache,
  reminders leaving the tray, Offline emptying the list. `8804870` to `6cf001e`
- Tests by agy: 214 pass in all. The builder removed 11 row 60 tests that asserted the old
  timer (an answer sent at zero); agy wrote the row 60 rules that still hold back in.
  `85d29dc`, `d2ca36d`, `c37067a`

### Offers ring on a locked Android phone (row 58) — `013d6ed` to `690f047`
This is the courier app half of offer push. It was built on the branch `feat/android-offer-push`
and merged on 26 October, together with the backend half. Real push waits on the co-op's own
Firebase project (scope row 1); until then the app ships upstream's Firebase settings and every
part below was checked on the emulator with messages handed to the app's own handler.
- **The phone registers for push** while a rider is logged in (on every start, and when Firebase
  replaces the token) and unregisters first on logout. The token never appears in a log.
- **A new offer is a full screen alert on a locked phone**, or a heads up alert when the rider
  has not allowed full screen alerts. It loops the co-op's own ring (`offer_ring.wav`, an original
  tone made by `scripts/make-offer-ring.py`) until the rider answers or the offer ends, and counts
  down to the deadline when there is one. A re send after 2 minutes (expiry off) uses a second
  channel with a longer vibration.
- **Accept and Decline work from the lock screen** without opening the app, even with the app
  closed. Each offer is answered at most once from the phone, whether from the alert or the app
  (the answered list is shared); a 409 leaves a short "This offer has ended" notice.
- **The offer screen** (`OfferAlertActivity`) is the only screen allowed over the lock screen. It
  shows the offer card's facts from the alert itself, at once, and nothing else of the app;
  "Open the app" asks for the phone's PIN first.
- **The alert goes when the offer goes**: an `OFFER_ENDED` push or socket message cancels it, and
  Android removes it by itself 5 s after its deadline.
- **On the offers list, no second alert**: the list shows the offer and rings once. On any other
  screen of the app, a heads up alert.
- **Going Online checks the phone can ring**: the first time, it asks for notification permission
  and explains the full screen alert setting; on silent, vibrate or Do Not Disturb it warns "Your
  phone is on silent. You may miss offers." The rider decides; nothing is stored or sent, and the
  questions hold going Online up for at most 30 s.
- Row 61's 30 s reminder stays the fallback and is skipped while an offer's alert is up.
- After the review (2026-10-26): the offer screen follows the alert that reopened it, no "ended"
  while an answer is sending, the 30 s limit, Home writes the answered list, logs without the
  token, the ring player's cleanup. `361e512`, `22480f3`
- Found in the live verify: the offer screen could take an old offer notifee kept from a button
  pressed in the shade, and say it had ended over a live one. `690f047`
- Tests by agy: 295 pass in all (214 before). `b93ae41`, `902534c`, `4faab04`
- The old push code this replaces (`pushNavigation.ts`, `onMessageReceived`) is gone. `f08df5e`

On 2 November the courier app stack built from 27 October to 2 November was merged in, from
row 65 (design foundation) to row 71. The GA rows (pay and matching) among them have the entries
below; the others are recorded in the workspace's scope and walkthroughs. With them the suite is
at **1025 passing tests**.

### Job steps wait for signal (row 20, spec 0009): `8fb0240` to `5f19e36`
Built on the branch `feat/bad-signal-outbox` with the backend half (the tap time). Merge the
backend first: this half sends `tapAgeMs`, which an older backend refuses.
- **A tap is accepted at once.** Every job step goes into an outbox kept on the phone and is sent
  in order when the server can be reached: after each tap, at login, on reconnect, when the app
  comes to the front, and every 30 s while steps wait. The step shows "Waiting to send" until then,
  and survives a restart. Each step carries its age, so pay lands on the day the rider tapped.
- **A refused step says so.** A step the server refuses (the delivery was cancelled meanwhile, say)
  and the later steps of that job are never sent; Home shows a card naming the restaurant and the
  step, with "Call the co-op".
- **What was loaded stays readable.** The rider, the jobs in progress and the earnings are kept on
  the phone for 24 hours (offers never are), and removed at logout.
- **Log out waits** while this rider's steps wait to be sent, since a Delivered is part of their
  pay; it also waits when the outbox cannot be read (`d7ececa`).
- Fixed after review: the saved cache kept data from queries that had errored, no double steps
  (`3665d25`).
- Tests by agy: 709 pass after the review round, then `sendJobStep`, the refusal cards and the
  logout guard (`5a5d16c`, `058efb7`, `79b640a`); every put the bug back check repeated by hand.

### No sign up in the app (row 16, spec 0013): `21d24de` to `1aba61c`
The co-op now issues every rider's login from admin, so the app's sign up screen is gone.
- The Join screen, the unused Forgot password screen and `userService.signup` are deleted. Log in
  is the main button on the instance page.
- "Forgot password?" says to ask the co-op to set a new password; the login email stays the same.
- A password change in admin signs the phone out (the backend refuses the old session with a 401,
  and the app ends it).
- Tests by agy (`f6b8a25`, `82b9ab0`): 734 pass; every put the bug back check repeated by hand.

### Dispatch stop banner on Home (row 29, spec 0014): `8dc73be` to `e4f2446`
- "Dispatch stopped" or "Dispatch stops soon" with the backend's own sentence, under the header.
  Home reads it when it opens, every minute while it is in front (`af6d39c`), and when the app
  returns to the foreground. It is never saved to the phone, so an old answer cannot show after a
  restart.
- `'STOPPED'` is a reason an offer can end.
- Tests by agy (`b053461`): 750 pass; every put the bug back check repeated by hand.

### A cancelled job still pays, and says what to do with the food (row 32, spec 0015): `1cb5ea0` to `824ed70`
- **A loud alert, once**, on its own channel, whether the app or a push sees the cancellation
  first. Found in the live verify: Android refused the first vibration pattern and the channel had
  no sound; both fixed (`cf2fa88`).
- **A card over Home** with the pay, who cancelled and what to do with the food; after a pickup,
  "Food returned" or "Couldn't return it" with a note. It can be set aside with Later (`96eebae`).
- The earnings day list labels a cancelled job's pay.
- The backend now refuses a rider's own cancel (decision 32.14).
- Tests by agy (`7c581ab`, `6a69208`): 849 pass; every put the bug back check repeated by hand.

### Auto accept rings its own sound; a free Hand back in the first minute (row 71, spec 0020): `df6fd95` to `aef7190`
Needs a native rebuild (a new sound file and notification channel).
- **An automatic accept says so**: the app sends `automatic: true`, and one notification "Order
  accepted automatically: <restaurant>" plays a new rising sound (`res/raw/auto_accept.wav`) on its
  own channel. A tapped accept plays nothing new.
- **Hand back · 42 s** on the job while the co-op's window is open, counted down by the server's
  clock so a wrong phone clock cannot stretch or cut it. A tap asks first ("No cost to you"); on
  success the job leaves Home and its waiting steps are dropped. A refusal shows the server's own
  sentence.
- **During the window** the card shows the drop off area, not the customer's name or full address.
- A 409 or 404 on the dispatched step after an accept (a hand back landed between the two calls)
  counts as done instead of "Error accepting order" (`f36b063`).
- Tests by agy (`5332208`): 1025 pass; 10 checked by hand by putting their bug back. Reviewed by
  Fable (approve with nits, fixed in `ab04175`).

### Two swipes per job, arrival noticed by the app, one stop at a time (row 19, spec 0021): `767f4bd` to `26bf756`
No native rebuild needed. Needs the backend's row 19.
- **Arrival is noticed.** The app compares the fixes it already takes with the restaurant and the
  customer. Within the co-op's radius (and an accuracy of at most max(radius, 30 m)), it records
  the arrival, marked "detected". Nothing new about the rider's position leaves the phone. Every
  job is checked on its own, legs included. An arrival made with no signal waits in the outbox with
  its true time.
- **The free hand back is kept.** An arrival detected during the hand back window is held, kept
  across an app restart. It is sent when the window ends, with the time the rider really arrived.
- **Two swipes.** "Picked up", then "Delivered", always in the same pinned spot below the card.
  A swipe with no arrival on record records a tapped one first. "I'm here" is the manual backup.
  The Mark as delivered screen, its note chips and the Items collected screen are gone.
- **One stop at a time**, in the general shape of the big rider apps. At the restaurant the order
  code (`#k3x9qz`) and "for Maria" lead; at the door the customer's name, address, floor and
  doorbell, with 48 px call, message and navigate icons. Every note (leave at door, the customer's,
  the restaurant's, other riders') fits on one line that opens a sheet by author. Items open a
  sheet with tick boxes that never leave the phone.
- Fixed after review (`15b5ba5`): "picked up HH:MM" showed the restaurant's planned ready time; it
  now shows the rider's own swipe.
- Tests by agy (`54dd3de`, `26bf756`): 1081 pass; 15 checked by hand by putting their bug back.
  Verified on the emulator, every acceptance criterion.

## Fixed

- **One countdown per offer, and accept or decline sent at most once (row 60).** Every
  fetch of the offer list started a new 60 second timer for each offer without stopping
  the old one, so the countdown restarted and stale timers could decline (or accept) the
  same offer twice. `OfferCountdowns` (`src/utilities/offerCountdowns.ts`) keeps one timer
  per offer, started the first time the app sees it, and lets only the first accept or
  decline through. A failed send lets the rider retry by hand without restarting the timer.
  The progress bars animate once per row, and the list is keyed by delivery id. `e4e43de`
- **An answered offer never comes back from an older fetch (row 60).** A failed send on
  one offer used to redraw an already answered one from the last fetch. `4d89a43`
  Tests by agy for both: `78b29aa`, `5079361`
- **The login screen crashed while typing an email address** ("Maximum regex stack depth
  reached"). The email regex could backtrack exponentially (ReDoS). The new pattern accepts
  the same addresses but rejects bad input in linear time. `93ff337`
- **A hand-typed instance link now configures the client.** The client previously kept its
  old base URL unless the registry returned details. The websocket URL is now derived from
  the link when the registry doesn't publish one. `3ce5ed0`
- **Missing React keys** in `HomeTabs` and `UserStatusSelector`. Also removed a misplaced
  key that did nothing. `7884c58`
- **`TabItem` and `StatusItem` were redeclared on every render**, which forced remounts.
  They are now at module scope, and the `useMemo` calls were deleted rather than given
  fixed dependency arrays. Keeping them would have frozen the selector colours. `b94a82b`

## Changed — toolchain

- **Moved to Yarn 4.** The pinned `yarn@3.6.4` crashed `react-native start`. `d98d9a3`
- `.env` is now ignored. It holds Auth0 credentials and was one `git add -A` away from
  being committed. `d98d9a3`
- **`yarn test` works.** `transformIgnorePatterns` now covers `@react-navigation`, and the
  never-passing `App-test.tsx` placeholder is removed. `f0aa803`
- **Installed `@types/jest`**, so test files are actually typechecked. Typecheck errors
  went from 222 to 83, and 7 real type errors in a test were fixed. `1ab7754`
- **A typecheck ratchet (row 6).** The navigators have typed param lists and the
  mechanical type errors are fixed, from 76 down to 15, with no change to what the app does.
  `corepack yarn typecheck:baseline` runs `tsc`, fails when the count rises above
  `typecheck-baseline.json`, and lowers the file when it drops. A tsc configuration error
  fails the check instead of being counted as one type error. Two unused test data files
  (`testData.ts`, `DemoClient.ts`) were deleted. `eb869da`, `b65f2c1`
- **The whole app renders under Jest (row 6).** `jest.setup.js` mocks the native modules
  once, and two smoke tests render the real `App` logged out (it reaches Landing) and logged
  in (it reaches Home and opens the live connection). Adds the dev dependency
  `@testing-library/react-native` 12.9.0. `7847b38`; tests by agy `33206bb`, `05cf40a`

## Housekeeping

- Ignored pipeline artifacts (`.aiflow/`, `plan.md`). `2c0fef6`
- `AGENTS.md`, context for AI coding tools that points at the co-op workspace rulebook, and a
  `CLAUDE.md` that imports it.

---

## Known open items

- 15 typecheck errors remain, each waiting on a behaviour decision (listed in the row 6
  walkthrough in the co-op workspace). The ratchet keeps the count from growing.
- Home crashes if it renders without a signed in user (`Home.tsx` reads
  `user!.deliverySetting`, from upstream). Queued in the co-op scope, row 66.
- A wrong phone clock (row 61) is covered by unit tests only; the emulator's clock could not
  be changed without root, which drops the `adb reverse` tunnels.
- Offer reminders only run while the app is on screen (React Native's timers stop in the
  background). With push on (row 1), the push alert covers a closed or backgrounded app.
- With offer expiry off, a late offer push that arrives after that offer's `OFFER_ENDED` rings
  until answered (the answer gets a 409). Needs `offeredAt` on `OFFER_ENDED`; queued in the
  co-op scope.
- Real push, a token refresh and the server's 2 minute re send are unchecked on a phone until
  the co-op's Firebase project exists (row 1).
- Building for Android needs JDK 17.
