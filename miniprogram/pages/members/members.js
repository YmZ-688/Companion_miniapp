const {
  callApi,
  showError,
  formatChinaDateTime,
  resolveCloudImages
} = require('../../utils/cloud');

Page({
  data: {
    accountName: '',
    members: [],
    loading: true,
    deletingId: ''
  },

  onShow() {
    this.loadMembers();
  },

  async onPullDownRefresh() {
    await this.loadMembers();
    wx.stopPullDownRefresh();
  },

  async loadMembers() {
    this.setData({ loading: true });
    try {
      const { profile } = await callApi('getProfile');
      if (profile.status !== 'approved' || profile.role !== 'admin') {
        this.setData({ loading: false });
        wx.showToast({ title: '无权查看成员资料', icon: 'none' });
        setTimeout(() => wx.switchTab({ url: '/pages/orders/orders' }), 500);
        return;
      }

      const { members: source } = await callApi('listMembers');
      const members = await resolveCloudImages(source);
      this.setData({
        accountName: profile.name,
        members: members.map(member => ({
          ...member,
          joinedAtText: formatChinaDateTime(member.joinedAt) || '未知'
        })),
        loading: false
      });
    } catch (error) {
      this.setData({ loading: false });
      showError(error, '成员资料加载失败');
    }
  },

  onAvatarError(e) {
    const { id } = e.currentTarget.dataset;
    if (!id) return;
    this.setData({
      members: this.data.members.map(member => (
        member.id === id ? { ...member, avatarUrl: '' } : member
      ))
    });
  },

  deleteMember(e) {
    if (this.data.deletingId) return;
    const { id, name } = e.currentTarget.dataset;
    wx.showModal({
      title: `删除 ${name}`,
      content: '删除后该成员无法继续进入系统，并会从排行榜移除；历史订单记录仍会保留。',
      confirmText: '确认删除',
      confirmColor: '#c85f52',
      success: result => {
        if (result.confirm) this.commitDelete(id);
      }
    });
  },

  async commitDelete(userId) {
    this.setData({ deletingId: userId });
    try {
      await callApi('deleteMember', { userId });
      this.setData({
        members: this.data.members.filter(member => member.id !== userId),
        deletingId: ''
      });
      wx.showToast({ title: '成员已删除', icon: 'none' });
    } catch (error) {
      this.setData({ deletingId: '' });
      showError(error, '删除成员失败');
    }
  }
});
