export const QueryKeys = {
  user: 'user',
  userSettings: 'userSettings',
  newOrders: 'newOrders',
  inProgressOrders: 'inProgressOrders',
  // Whether dispatch is stopped for heat or a storm (spec 0014); never saved to disk.
  dispatchState: 'dispatchState',
  // Spec 0042: one month of the Earnings screen, and one delivery's breakdown and timeline. Both saved
  // to disk, so what the rider opened stays readable with no signal (AC-13).
  earningsMonth: 'earningsMonth',
  // Not 'earningsDelivery': the old delivery screen saved a different shape under that name, and a copy
  // restored from the phone within 24 hours would crash the new detail screen (review, decision 75.43).
  earningsDelivery: 'earningsDeliveryDetail',
  // The co-op's dispatch number for the job screen (row 72); saved to disk with the deliveries.
  jobContact: 'jobContact',
  // The rider's jobs cancelled after they accepted them (spec 0015); saved to disk too.
  cancelledJobs: 'cancelledJobs',
  // Spec 0070: the rider's jobs taken away (a Reassign or a dispatch stop) in the last 24 hours.
  takenAwayJobs: 'takenAwayJobs',
  // The road route of the offer or job on home (spec 0018). Never saved to disk:
  // it says where the rider is.
  deliveryRoute: 'deliveryRoute',
  // A stack's route with its numbered stops (spec 0048). Never saved to disk, like the route.
  stackRoute: 'stackRoute',
  // The restaurants' pickup points for the map's restaurant layer (spec 0018).
  pickupPoints: 'pickupPoints',
  // The shift schedule and this rider's bookings (spec 0027); saved to disk, so the banner survives a
  // restart with no signal.
  shifts: 'shifts',
  // The reasons a rider can give for coming off an order (spec 0035); never saved to disk.
  removalReasons: 'removalReasons',
  // The rider's chat with dispatch and the co-op's presets (spec 0034); never saved to disk.
  chatMessages: 'chatMessages',
  chatQuickReplies: 'chatQuickReplies',
  // Spec 0038: the explanation page, the rider's review requests and what changed. Never saved to
  // disk: the page must show the settings in effect when it opens.
  howItWorks: 'howItWorks',
  reviewRequests: 'reviewRequests',
  settingChanges: 'settingChanges',
  // Spec 0040: the home counter's snapshot and the co-op totals. Never saved to disk (AC-10): a snapshot
  // from yesterday would show a shift that has ended.
  timeWorkedCurrent: 'timeWorkedCurrent',
  coopTotals: 'coopTotals',
  // Spec 0052: the complaints the rider filed and the ones about them. Never saved to disk: a reply box
  // must show only while the server still waits for the reply.
  complaints: 'complaints',
  // Spec 0078: the riders' privacy notice, as anyone reads it, and the signed in rider's (which says which version to
  // show once). Never saved to disk.
  privacyNotice: 'privacyNotice',
  riderPrivacyNotice: 'riderPrivacyNotice',
  // Spec 0089 (AC-9): another person's name and phone, for Settings. Never saved to disk, and dropped at logout.
  emergencyContact: 'emergencyContact',
  // Spec 0117: the phones signed in to the rider's account. Never saved to disk.
  signedInPhones: 'signedInPhones',
};
