/* eslint-env jest */
// Runs once Jest is ready, so `beforeEach` exists here (jest.setup.js runs too early for it).
// The app keeps the rider's login in memory, which AsyncStorage.clear() does not empty (spec 0118).
beforeEach(() => {
  require('./src/services/sessionStore').resetSessionStoreForTests();
  require('./src/services/lockedQueryStorage').resetLockedQueryStorageForTests();
});
