const { getData, getCurrentAccount, setSession } = require('../../utils/store');

Page({
  data: {
    role: 'member',
    username: '',
    password: '',
    submitting: false
  },

  onLoad() {
    if (getCurrentAccount()) wx.switchTab({ url: '/pages/leaderboard/leaderboard' });
  },

  chooseRole(e) {
    this.setData({ role: e.currentTarget.dataset.role, username: '', password: '' });
  },

  onUsernameInput(e) {
    this.setData({ username: e.detail.value });
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value });
  },

  login() {
    if (this.data.submitting) return;
    const username = this.data.username.trim();
    const password = this.data.password;
    if (!username || !password) {
      return wx.showToast({ title: '请输入账号和密码', icon: 'none' });
    }

    this.setData({ submitting: true });
    const account = getData().accounts.find(item => (
      item.role === this.data.role
      && item.username === username
      && item.password === password
    ));

    if (!account) {
      this.setData({ submitting: false });
      return wx.showToast({ title: '账号、密码或入口不正确', icon: 'none' });
    }

    setSession(account);
    wx.switchTab({
      url: '/pages/leaderboard/leaderboard',
      complete: () => this.setData({ submitting: false })
    });
  }
});
