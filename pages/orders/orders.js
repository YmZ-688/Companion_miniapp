const {
  getData,
  saveData,
  getCurrentAccount,
  clearSession,
  parseAmountToCents,
  moneyFromCents
} = require('../../utils/store');

function todayString() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function uniqueId(prefix) {
  return `${prefix}${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
}

Page({
  data: {
    accountName: '',
    isAdmin: false,
    isMember: false,
    memberName: '',
    amount: '',
    note: '',
    orders: [],
    pendingCount: 0,
    submitting: false,
    showAddMember: false,
    newMemberName: '',
    newMemberGame: '',
    newMemberUsername: '',
    newMemberPassword: ''
  },

  onShow() {
    const account = this.requireAccount();
    if (account) this.load(account);
  },

  requireAccount() {
    const account = getCurrentAccount();
    if (!account) {
      wx.reLaunch({ url: '/pages/login/login' });
      return null;
    }
    this.setData({
      accountName: account.displayName,
      isAdmin: account.role === 'admin',
      isMember: account.role === 'member'
    });
    return account;
  },

  load(currentAccount) {
    const account = currentAccount || this.requireAccount();
    if (!account) return;
    const { members, orders } = getData();
    const member = account.role === 'member'
      ? members.find(item => item.id === account.memberId)
      : null;
    const visibleOrders = account.role === 'admin'
      ? orders
      : orders.filter(order => order.memberId === account.memberId);
    const formattedOrders = visibleOrders
      .slice()
      .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
      .map(order => ({ ...order, amountText: moneyFromCents(order.amountCents) }));

    this.setData({
      memberName: member ? member.name : '',
      orders: formattedOrders,
      pendingCount: visibleOrders.filter(order => order.status === 'pending').length
    });
  },

  onAmountInput(e) {
    this.setData({ amount: e.detail.value });
  },

  onNoteInput(e) {
    this.setData({ note: e.detail.value });
  },

  toggleAddMember() {
    if (!this.data.isAdmin) return;
    this.setData({ showAddMember: !this.data.showAddMember });
  },

  onNewMemberName(e) {
    this.setData({ newMemberName: e.detail.value });
  },

  onNewMemberGame(e) {
    this.setData({ newMemberGame: e.detail.value });
  },

  onNewMemberUsername(e) {
    this.setData({ newMemberUsername: e.detail.value });
  },

  onNewMemberPassword(e) {
    this.setData({ newMemberPassword: e.detail.value });
  },

  addMember() {
    const account = this.requireAccount();
    if (!account || account.role !== 'admin') return;

    const name = this.data.newMemberName.trim();
    const game = this.data.newMemberGame.trim() || '未设置游戏';
    const username = this.data.newMemberUsername.trim().toLowerCase();
    const password = this.data.newMemberPassword;
    if (!name) return wx.showToast({ title: '请输入成员昵称', icon: 'none' });
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
      return wx.showToast({ title: '账号需为 3-20 位字母、数字或下划线', icon: 'none' });
    }
    if (password.length < 6) {
      return wx.showToast({ title: '初始密码至少 6 位', icon: 'none' });
    }

    const data = getData();
    if (data.members.some(member => member.name === name)) {
      return wx.showToast({ title: '这个昵称已存在', icon: 'none' });
    }
    if (data.accounts.some(item => item.username.toLowerCase() === username.toLowerCase())) {
      return wx.showToast({ title: '这个登录账号已存在', icon: 'none' });
    }

    const memberId = uniqueId('m');
    data.members.push({
      id: memberId,
      name,
      avatar: Array.from(name)[0],
      game
    });
    data.accounts.push({
      id: uniqueId('a'),
      username,
      password,
      displayName: name,
      role: 'member',
      memberId
    });
    if (!saveData(data)) {
      return wx.showToast({ title: '保存失败，请清理缓存后重试', icon: 'none' });
    }
    this.setData({
      showAddMember: false,
      newMemberName: '',
      newMemberGame: '',
      newMemberUsername: '',
      newMemberPassword: ''
    });
    this.load(account);
    wx.showToast({ title: '成员账号已创建', icon: 'success' });
  },

  submitRecord() {
    if (this.data.submitting) return;
    const account = this.requireAccount();
    if (!account || account.role !== 'member') return;

    const amountCents = parseAmountToCents(this.data.amount);
    if (!amountCents) {
      return wx.showToast({ title: '请输入最多两位小数的有效金额', icon: 'none' });
    }

    const data = getData();
    const member = data.members.find(item => item.id === account.memberId);
    if (!member) return wx.showToast({ title: '当前账号未绑定成员', icon: 'none' });

    this.setData({ submitting: true });
    data.orders.unshift({
      id: uniqueId('o'),
      memberId: member.id,
      memberName: member.name,
      amountCents,
      date: todayString(),
      status: 'pending',
      note: this.data.note.trim(),
      createdAt: Date.now()
    });
    if (!saveData(data)) {
      this.setData({ submitting: false });
      return wx.showToast({ title: '订单保存失败，请稍后重试', icon: 'none' });
    }
    this.setData({ amount: '', note: '', submitting: false });
    this.load(account);
    wx.showToast({ title: '已提交，等待管理员核实', icon: 'none' });
  },

  review(e) {
    const account = this.requireAccount();
    if (!account || account.role !== 'admin') return;
    const { id, action } = e.currentTarget.dataset;
    if (!['confirm', 'reject'].includes(action)) return;

    wx.showModal({
      title: action === 'confirm' ? '确认收款' : '退回记录',
      content: action === 'confirm' ? '确认后该金额将计入排行榜。' : '确定退回这笔付款记录吗？',
      success: result => {
        if (!result.confirm) return;
        const data = getData();
        const order = data.orders.find(item => item.id === id);
        if (!order || order.status !== 'pending') {
          return wx.showToast({ title: '订单状态已发生变化', icon: 'none' });
        }
        order.status = action === 'confirm' ? 'paid' : 'rejected';
        order.reviewedAt = Date.now();
        order.reviewedBy = account.id;
        if (!saveData(data)) {
          return wx.showToast({ title: '审核结果保存失败，请稍后重试', icon: 'none' });
        }
        this.load(account);
        wx.showToast({
          title: action === 'confirm' ? '已核实并计入榜单' : '已退回记录',
          icon: 'none'
        });
      }
    });
  },

  logout() {
    if (!clearSession()) {
      return wx.showToast({ title: '退出失败，请稍后重试', icon: 'none' });
    }
    wx.reLaunch({ url: '/pages/login/login' });
  }
});
