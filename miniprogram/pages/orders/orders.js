const {
  callApi,
  showError,
  parseAmountToCents,
  moneyFromCents,
  formatChinaDateTime,
  resolveCloudImages
} = require('../../utils/cloud');

Page({
  data: {
    accountName: '',
    isAdmin: false,
    isMember: false,
    amount: '',
    note: '',
    orders: [],
    pendingCount: 0,
    applications: [],
    reviewingId: '',
    submitting: false
  },

  async onShow() {
    const profile = await this.requireApprovedProfile();
    if (profile) await this.load(profile);
  },

  async requireApprovedProfile() {
    try {
      const { profile } = await callApi('getProfile');
      if (profile.status !== 'approved') {
        wx.reLaunch({ url: '/pages/login/login' });
        return null;
      }
      this.setData({
        accountName: profile.name,
        isAdmin: profile.role === 'admin',
        isMember: profile.role === 'member'
      });
      return profile;
    } catch (error) {
      showError(error, '登录状态检查失败');
      return null;
    }
  },

  async load(profile) {
    const tasks = [this.loadOrders()];
    if (profile.role === 'admin') {
      tasks.push(this.loadApplications());
    } else {
      this.setData({ applications: [] });
    }
    await Promise.all(tasks);
  },

  async loadOrders() {
    try {
      const { orders } = await callApi('listOrders');
      const formattedOrders = orders.map(order => ({
        ...order,
        amountText: moneyFromCents(order.amountCents),
        createdAtText: formatChinaDateTime(order.createdAt) || order.date,
        reviewedAtText: formatChinaDateTime(order.reviewedAt)
      }));
      this.setData({
        orders: formattedOrders,
        pendingCount: formattedOrders.filter(order => order.status === 'pending').length
      });
    } catch (error) {
      showError(error, '订单数据加载失败');
    }
  },

  async loadApplications() {
    try {
      const { applications: source } = await callApi('listPending');
      const immediatelyVisible = source.map(item => ({
        ...item,
        avatarUrl: item.avatarUrl && item.avatarUrl.startsWith('cloud://') ? '' : item.avatarUrl
      }));
      this.setData({ applications: immediatelyVisible });

      const resolved = await resolveCloudImages(source);
      const visibleIds = new Set(this.data.applications.map(item => item.id));
      this.setData({ applications: resolved.filter(item => visibleIds.has(item.id)) });
    } catch (error) {
      showError(error, '成员申请加载失败');
    }
  },

  onAmountInput(e) {
    this.setData({ amount: e.detail.value });
  },

  onNoteInput(e) {
    this.setData({ note: e.detail.value });
  },

  onApplicationAvatarError(e) {
    const { id } = e.currentTarget.dataset;
    if (!id) return;
    this.setData({
      applications: this.data.applications.map(item => (
        item.id === id ? { ...item, avatarUrl: '' } : item
      ))
    });
  },

  openMemberManagement() {
    if (!this.data.isAdmin) return;
    wx.navigateTo({ url: '/pages/members/members' });
  },

  async submitRecord() {
    if (this.data.submitting || !this.data.isMember) return;
    const amountCents = parseAmountToCents(this.data.amount);
    if (!amountCents) {
      return wx.showToast({ title: '请输入最多两位小数的有效金额', icon: 'none' });
    }

    this.setData({ submitting: true });
    try {
      await callApi('submitOrder', {
        amountCents,
        note: this.data.note.trim()
      });
      this.setData({ amount: '', note: '', submitting: false });
      const { profile } = await callApi('getProfile');
      await this.load(profile);
      wx.showToast({ title: '已提交，等待确认', icon: 'none' });
    } catch (error) {
      this.setData({ submitting: false });
      showError(error, '订单提交失败');
    }
  },

  reviewMember(e) {
    if (!this.data.isAdmin || this.data.reviewingId) return;
    const { id, decision } = e.currentTarget.dataset;
    if (decision === 'approve') {
      wx.showModal({
        title: '通过申请',
        content: '请确认昵称、游戏信息和手机号无误。通过后即可进入系统。',
        success: result => {
          if (result.confirm) this.commitMemberReview(id, 'approve', '');
        }
      });
      return;
    }

    wx.showModal({
      title: '退回申请',
      content: '请填写退回原因',
      editable: true,
      placeholderText: '例如：手机号或成员信息无法核实',
      success: result => {
        if (!result.confirm) return;
        const reason = String(result.content || '').trim();
        if (!reason) {
          wx.showToast({ title: '请填写退回原因', icon: 'none' });
          return;
        }
        this.commitMemberReview(id, 'reject', reason);
      }
    });
  },

  async commitMemberReview(userId, decision, reason) {
    this.setData({ reviewingId: userId });
    try {
      await callApi('reviewRegistration', { userId, decision, reason });
      this.setData({
        applications: this.data.applications.filter(item => item.id !== userId),
        reviewingId: ''
      });
      wx.showToast({
        title: decision === 'approve' ? '申请已通过' : '申请已退回',
        icon: 'none'
      });
    } catch (error) {
      this.setData({ reviewingId: '' });
      showError(error, '申请处理失败');
    }
  },

  reviewOrder(e) {
    if (!this.data.isAdmin) return;
    const { id, decision } = e.currentTarget.dataset;
    wx.showModal({
      title: decision === 'confirm' ? '确认收款' : '退回记录',
      content: decision === 'confirm' ? '确认后该金额将计入排行榜。' : '确定退回这笔付款记录吗？',
      success: result => {
        if (result.confirm) this.commitOrderReview(id, decision);
      }
    });
  },

  async commitOrderReview(orderId, decision) {
    try {
      await callApi('reviewOrder', { orderId, decision });
      const { profile } = await callApi('getProfile');
      await this.load(profile);
      wx.showToast({ title: decision === 'confirm' ? '已核实并计入榜单' : '已退回记录', icon: 'none' });
    } catch (error) {
      showError(error, '记录处理失败');
    }
  }
});
