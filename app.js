const { ensureData, getCurrentAccount } = require('./utils/store');

App({
  onLaunch() {
    ensureData();
    getCurrentAccount();
  }
});
