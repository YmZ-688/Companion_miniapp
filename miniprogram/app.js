const CLOUD_ENV_ID = 'cloud1-d6gnjipg22da3b2a3';

App({
  globalData: {
    cloudReady: false
  },

  onLaunch() {
    if (!wx.cloud) {
      wx.showModal({
        title: '基础库版本过低',
        content: '当前微信版本不支持云开发，请升级微信后重试。',
        showCancel: false
      });
      return;
    }
    wx.cloud.init({
      env: CLOUD_ENV_ID,
      traceUser: true
    });
    this.globalData.cloudReady = true;
  }
});
