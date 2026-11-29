const { callApi, showError, resolveCloudImages } = require('../../utils/cloud');

Page({
  data: {
    loading: true,
    status: 'unregistered',
    profile: null,
    name: '',
    game: '',
    phone: '',
    avatarTempUrl: '',
    avatarFileId: '',
    submitting: false
  },

  onLoad() {
    this.refreshProfile();
  },

  async refreshProfile() {
    this.setData({ loading: true });
    try {
      const { profile: sourceProfile } = await callApi('getProfile');
      const [profile] = await resolveCloudImages([sourceProfile]);
      if (profile.status === 'approved') {
        wx.switchTab({ url: '/pages/leaderboard/leaderboard' });
        return;
      }
      this.setData({
        loading: false,
        status: profile.status,
        profile,
        name: profile.name || this.data.name,
        game: profile.game || this.data.game,
        avatarTempUrl: profile.avatarUrl || this.data.avatarTempUrl,
        avatarFileId: sourceProfile.avatarFileId || (
          sourceProfile.avatarUrl && sourceProfile.avatarUrl.startsWith('cloud://')
            ? sourceProfile.avatarUrl
            : ''
        )
      });
    } catch (error) {
      this.setData({ loading: false });
      showError(error, '无法连接云服务');
    }
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value });
  },

  onGameInput(e) {
    this.setData({ game: e.detail.value });
  },

  onPhoneInput(e) {
    this.setData({ phone: e.detail.value.replace(/\D/g, '').slice(0, 11) });
  },

  onChooseAvatar(e) {
    if (e.detail && e.detail.avatarUrl) {
      this.setData({ avatarTempUrl: e.detail.avatarUrl, avatarFileId: '' });
    }
  },

  onSavedAvatarError() {
    this.setData({ 'profile.avatarUrl': '' });
  },

  onChosenAvatarError() {
    this.setData({ avatarTempUrl: '', avatarFileId: '' });
  },

  async uploadAvatar() {
    if (this.data.avatarFileId) return this.data.avatarFileId;
    if (this.data.avatarTempUrl.startsWith('cloud://')) return this.data.avatarTempUrl;
    const matched = this.data.avatarTempUrl.match(/\.([A-Za-z0-9]+)(?:\?|$)/);
    const candidate = matched ? matched[1].toLowerCase() : 'jpg';
    const extension = ['jpg', 'jpeg', 'png', 'webp'].includes(candidate) ? candidate : 'jpg';
    const cloudPath = `avatars/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${extension}`;
    const response = await wx.cloud.uploadFile({
      cloudPath,
      filePath: this.data.avatarTempUrl
    });
    return response.fileID;
  },

  async submitRegistration() {
    if (this.data.submitting) return;
    const name = this.data.name.trim();
    const game = this.data.game.trim();
    const phone = this.data.phone.trim();
    if (!name) return wx.showToast({ title: '请输入成员昵称', icon: 'none' });
    if (!game) return wx.showToast({ title: '请输入游戏或分区', icon: 'none' });
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return wx.showToast({ title: '请输入正确的11位手机号', icon: 'none' });
    }
    if (!this.data.avatarTempUrl) return wx.showToast({ title: '请选择微信头像', icon: 'none' });

    this.setData({ submitting: true });
    try {
      const avatarFileId = await this.uploadAvatar();
      const { profile } = await callApi('register', {
        name,
        game,
        avatarFileId,
        phone
      });
      if (profile.status === 'approved') {
        wx.showToast({ title: '登录成功', icon: 'success' });
        wx.switchTab({ url: '/pages/leaderboard/leaderboard' });
        return;
      }
      this.setData({ status: profile.status, profile, submitting: false });
      wx.showToast({ title: '申请已提交', icon: 'success' });
    } catch (error) {
      this.setData({ submitting: false });
      showError(error, '注册申请提交失败');
    }
  }
});
