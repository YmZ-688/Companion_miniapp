const { callApi, showError, moneyFromCents, resolveCloudImages } = require('../../utils/cloud');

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
    this.setData(periodRange('month'));
  },

  async onShow() {
    const profile = await this.requireApprovedProfile();
    if (profile) await this.refresh();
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
        roleText: profile.role === 'admin' ? '管理员' : '成员'
      });
      return profile;
    } catch (error) {
      showError(error, '身份验证失败');
      return null;
    }
  },

  choosePeriod(e) {
    const type = e.currentTarget.dataset.type;
    if (type === 'custom') {
      this.setData({ periodType: 'custom' });
      return;
    }
    this.setData({ periodType: type, ...periodRange(type) }, () => this.refresh());
  },

  async onPullDownRefresh() {
    await this.refresh();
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

  async refresh() {
    try {
      const { rankings: source } = await callApi('getLeaderboard', {
        startDate: this.data.startDate,
        endDate: this.data.endDate
      });
      const resolvedSource = await resolveCloudImages(source);
      const rankings = resolvedSource.map((member, index) => ({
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
    } catch (error) {
      showError(error, '排行榜加载失败');
    }
  }
});
