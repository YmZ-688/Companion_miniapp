const { callApi, showError, moneyFromCents, resolveCloudImages } = require('../../utils/cloud');

const CHINA_TIME_OFFSET = 8 * 60 * 60 * 1000;

function dateStr(date) {
  return date.toISOString().slice(0, 10);
}

function periodRange(type) {
  const now = new Date(Date.now() + CHINA_TIME_OFFSET);
  let start = new Date(now);
  if (type === 'week') {
    const weekday = now.getUTCDay() || 7;
    start.setUTCDate(now.getUTCDate() - weekday + 1);
  } else if (type === 'month') {
    start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  } else if (type === 'year') {
    start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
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
    currentUserId: '',
    isMember: false,
    myRank: 0,
    myAmountText: '0.00'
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
        currentUserId: profile.id,
        isMember: profile.role === 'member'
      });
      return profile;
    } catch (error) {
      showError(error, '登录状态检查失败');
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

  onAvatarError(e) {
    const { id } = e.currentTarget.dataset;
    if (!id) return;
    this.setData({
      rankings: this.data.rankings.map(member => (
        member.id === id ? { ...member, avatarUrl: '' } : member
      )),
      podium: this.data.podium.map(member => (
        member.id === id ? { ...member, avatarUrl: '' } : member
      ))
    });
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
      const currentRanking = rankings.find(member => member.id === this.data.currentUserId);
      this.setData({
        rankings,
        podium,
        totalText: moneyFromCents(totalCents),
        count: rankings.length,
        myRank: currentRanking ? currentRanking.rank : 0,
        myAmountText: currentRanking ? currentRanking.amountText : '0.00'
      });
    } catch (error) {
      showError(error, '排行榜加载失败');
    }
  }
});
