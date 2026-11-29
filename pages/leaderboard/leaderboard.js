const {
  getData,
  getCurrentAccount,
  clearSession,
  moneyFromCents
} = require('../../utils/store');

function dateStr(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function periodRange(type) {
  const now = new Date();
  let start = new Date(now);
  if (type === 'week') {
    const weekday = now.getDay() || 7;
    start.setDate(now.getDate() - weekday + 1);
  } else if (type === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (type === 'year') {
    start = new Date(now.getFullYear(), 0, 1);
  }
  return { startDate: dateStr(start), endDate: dateStr(now) };
}

Page({
  data: {
    periodType: 'month',
    startDate: '',
    endDate: '',
    rankings: [],
    podium: [],
    totalText: '0.00',
    count: 0,
    accountName: '',
    roleText: ''
  },

  onLoad() {
    if (!this.requireAccount()) return;
    this.applyPeriod('month');
  },

  onShow() {
    if (!this.requireAccount()) return;
    if (this.data.startDate) this.refresh();
  },

  requireAccount() {
    const account = getCurrentAccount();
    if (!account) {
      wx.reLaunch({ url: '/pages/login/login' });
      return null;
    }
    this.setData({
      accountName: account.displayName,
      roleText: account.role === 'admin' ? '管理员' : '成员'
    });
    return account;
  },

  choosePeriod(e) {
    const type = e.currentTarget.dataset.type;
    if (type === 'custom') {
      this.setData({ periodType: 'custom' });
      return;
    }
    this.applyPeriod(type);
  },

  applyPeriod(type) {
    this.setData({ periodType: type, ...periodRange(type) }, () => this.refresh());
  },

  onPullDownRefresh() {
    if (this.requireAccount()) this.refresh();
    wx.stopPullDownRefresh();
  },

  onStartChange(e) {
    const startDate = e.detail.value;
    if (startDate > this.data.endDate) {
      return wx.showToast({ title: '开始日期不能晚于结束日期', icon: 'none' });
    }
    this.setData({ startDate, periodType: 'custom' }, () => this.refresh());
  },

  onEndChange(e) {
    const endDate = e.detail.value;
    if (endDate < this.data.startDate) {
      return wx.showToast({ title: '结束日期不能早于开始日期', icon: 'none' });
    }
    this.setData({ endDate, periodType: 'custom' }, () => this.refresh());
  },

  refresh() {
    const { members, orders } = getData();
    const totals = {};
    orders
      .filter(order => (
        order.status === 'paid'
        && order.date >= this.data.startDate
        && order.date <= this.data.endDate
      ))
      .forEach(order => {
        totals[order.memberId] = (totals[order.memberId] || 0) + Number(order.amountCents || 0);
      });

    const rankings = members
      .map(member => ({ ...member, amountCents: totals[member.id] || 0 }))
      .sort((a, b) => b.amountCents - a.amountCents || a.name.localeCompare(b.name))
      .map((member, index) => ({
        ...member,
        rank: index + 1,
        amountText: moneyFromCents(member.amountCents)
      }));
    const podium = [rankings[1], rankings[0], rankings[2]]
      .filter(member => member && member.amountCents > 0)
      .map(member => ({
        ...member,
        podiumClass: member.rank === 1 ? 'first' : member.rank === 2 ? 'second' : 'third'
      }));
    const totalCents = rankings.reduce((sum, member) => sum + member.amountCents, 0);

    this.setData({
      rankings,
      podium,
      totalText: moneyFromCents(totalCents),
      count: rankings.length
    });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出当前账号吗？',
      success: result => {
        if (!result.confirm) return;
        if (!clearSession()) {
          return wx.showToast({ title: '退出失败，请稍后重试', icon: 'none' });
        }
        wx.reLaunch({ url: '/pages/login/login' });
      }
    });
  }
});
