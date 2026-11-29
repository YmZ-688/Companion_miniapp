const { getData, money } = require('../../utils/store');

function dateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

Page({
  data: { startDate: '', endDate: '', rankings: [], podium: [], total: 0 },
  onLoad() {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    this.setData({ startDate: dateStr(first), endDate: dateStr(now) });
    this.refresh();
  },
  onShow() { this.refresh(); },
  onPullDownRefresh() { this.refresh(); wx.stopPullDownRefresh(); },
  onStartChange(e) {
    const startDate = e.detail.value;
    if (startDate > this.data.endDate) return wx.showToast({ title: '开始日期不能晚于结束日期', icon: 'none' });
    this.setData({ startDate }, () => this.refresh());
  },
  onEndChange(e) {
    const endDate = e.detail.value;
    if (endDate < this.data.startDate) return wx.showToast({ title: '结束日期不能早于开始日期', icon: 'none' });
    this.setData({ endDate }, () => this.refresh());
  },
  refresh() {
    const { members, orders } = getData();
    const totals = {};
    orders.filter(o => o.status === 'paid' && o.date >= this.data.startDate && o.date <= this.data.endDate)
      .forEach(o => { totals[o.memberId] = (totals[o.memberId] || 0) + Number(o.amount || 0); });
    const rankings = members.map(m => ({ ...m, amount: totals[m.id] || 0 }))
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
      .map((m, i) => ({ ...m, rank: i + 1, amountText: money(m.amount) }));
    const podium = [rankings[1], rankings[0], rankings[2]].filter(Boolean).map(m => ({
      ...m, podiumClass: m.rank === 1 ? 'first' : m.rank === 2 ? 'second' : 'third'
    }));
    const total = rankings.reduce((sum, m) => sum + m.amount, 0);
    this.setData({ rankings, podium, totalText: money(total), count: rankings.length });
  }
});
